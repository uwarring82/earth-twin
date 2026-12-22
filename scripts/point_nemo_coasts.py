"""Longest-swim check for Point Nemo against every segment of the OSM coastline.

Usage: python3 -I nemo_global.py lines.shp
Stage 1 (sphere): keep all segments within CUT km of a reference point.
Stage 2 (WGS 84): geodesic distance to segments (not only vertices), then search
for the point that maximises the distance to the nearest segment.
"""
import math, struct, sys
import numpy as np

R = 6371.0088
a, f = 6378137.0, 1/298.257223563
REF = (-48.94, -123.39)
CUT = 2900.0

def unit(lat, lon):
    la, lo = np.radians(lat), np.radians(lon)
    return np.stack([np.cos(la)*np.cos(lo), np.cos(la)*np.sin(lo), np.sin(la)], axis=-1)

def segments(path):
    """Yield (lon,lat) arrays, one per polyline part, from a PolyLine shapefile."""
    with open(path, 'rb') as fh:
        fh.read(100)
        while True:
            head = fh.read(8)
            if len(head) < 8:
                return
            body = fh.read(struct.unpack('>i', head[4:])[0]*2)
            if struct.unpack('<i', body[:4])[0] != 3:
                continue
            nparts, npts = struct.unpack('<2i', body[36:44])
            starts = list(struct.unpack('<%di' % nparts, body[44:44+4*nparts])) + [npts]
            pts = np.frombuffer(body, '<f8', count=2*npts, offset=44+4*nparts).reshape(-1, 2)
            for s, e in zip(starts, starts[1:]):
                yield pts[s:e]

def sphere_seg_dist(p, A, B):
    """Great-circle distance (km) from unit vector p to each arc A-B."""
    n = np.cross(A, B)
    nn = np.linalg.norm(n, axis=1)
    ok = nn > 1e-12
    n[ok] /= nn[ok, None]
    d_ends = np.arccos(np.clip(np.maximum(A @ p, B @ p), -1, 1))
    foot = p - (n @ p)[:, None]*n
    foot /= np.linalg.norm(foot, axis=1)[:, None]
    inside = ok & (np.einsum('ij,ij->i', np.cross(A, foot), n) >= 0) & (np.einsum('ij,ij->i', np.cross(foot, B), n) >= 0)
    d = np.where(inside, np.arcsin(np.clip(np.abs(n @ p), 0, 1)), d_ends)
    return d*R, np.where(inside[:, None], foot, np.where((A @ p >= B @ p)[:, None], A, B))

def vincenty(lat1, lon1, lat2, lon2):
    U1, U2 = math.atan((1-f)*math.tan(math.radians(lat1))), math.atan((1-f)*math.tan(math.radians(lat2)))
    L = lam = math.radians(lon2-lon1)
    for _ in range(200):
        s = math.hypot(math.cos(U2)*math.sin(lam), math.cos(U1)*math.sin(U2)-math.sin(U1)*math.cos(U2)*math.cos(lam))
        c = math.sin(U1)*math.sin(U2)+math.cos(U1)*math.cos(U2)*math.cos(lam)
        if s == 0:
            return 0.0
        sig = math.atan2(s, c); sa = math.cos(U1)*math.cos(U2)*math.sin(lam)/s; c2a = 1-sa*sa
        c2m = c-2*math.sin(U1)*math.sin(U2)/c2a if c2a else 0
        C = f/16*c2a*(4+f*(4-3*c2a)); prev = lam
        lam = L+(1-C)*f*sa*(sig+C*s*(c2m+C*c*(-1+2*c2m*c2m)))
        if abs(lam-prev) < 1e-12:
            break
    b = a*(1-f); u2 = c2a*(a*a-b*b)/(b*b)
    A = 1+u2/16384*(4096+u2*(-768+u2*(320-175*u2))); B = u2/1024*(256+u2*(-128+u2*(74-47*u2)))
    ds = B*s*(c2m+B/4*(c*(-1+2*c2m**2)-B/6*c2m*(-3+4*s*s)*(-3+4*c2m**2)))
    return b*A*(sig-ds)/1000

def latlon(v):
    return math.degrees(math.asin(max(-1, min(1, v[2])))), math.degrees(math.atan2(v[1], v[0]))

ref = unit(*REF)
keepA, keepB, total, lines = [], [], 0, 0
for part in segments(sys.argv[1]):
    total += len(part); lines += 1
    u = unit(part[:, 1], part[:, 0])
    near = np.arccos(np.clip(u @ ref, -1, 1))*R < CUT
    m = near[:-1] | near[1:]
    if m.any():
        keepA.append(u[:-1][m]); keepB.append(u[1:][m])
A, B = np.concatenate(keepA), np.concatenate(keepB)
print(f'parts {lines} vertices {total} segments within {CUT:.0f} km of {REF}: {len(A)}')

def nearest(lat, lon, window=60.0):
    """WGS 84 distance to the closest coast segment, plus the closest foot points by cluster."""
    d, foot = sphere_seg_dist(unit(lat, lon), A, B)
    order = np.argsort(d)
    lim = d[order[0]] + window
    out = []
    for i in order:
        if d[i] > lim:
            break
        la, lo = latlon(foot[i])
        if any(vincenty(la, lo, c[1], c[2]) < 100 for c in out):
            continue
        # refine over the few segments around this cluster
        sel = np.where((np.abs(foot - foot[i]).max(axis=1) < 0.003) & (d < lim))[0]
        best = min((vincenty(lat, lon, *latlon(foot[j])), *latlon(foot[j])) for j in sel)
        out.append(best)
    return sorted(out)

def dm(d, m):
    return d + m/60

for name, p in {'usually quoted': (-dm(48, 52.6), -dm(123, 23.6)),
                'Lukatela DCW 2002': (-48.8754854, -123.3925193),
                'Lukatela OSM 2022': (-49.0025795, -123.3918598)}.items():
    hits = nearest(*p)
    print(name, p, ' | '.join(f'{d:.2f} km at {la:.4f},{lo:.4f}' for d, la, lo in hits[:5]))

# pattern search for the maximin point
p, step = [-49.0025795, -123.3918598], 0.4
best = nearest(*p)[0][0]
while step > 0.0005:
    for dla, dlo in [(1, 0), (-1, 0), (0, 1.5), (0, -1.5), (1, 1.5), (-1, -1.5), (1, -1.5), (-1, 1.5)]:
        q = [p[0]+dla*step, p[1]+dlo*step]
        v = nearest(*q)[0][0]
        if v > best + 1e-6:
            p, best = q, v
            break
    else:
        step /= 2
print('maximin', [round(x, 5) for x in p], ' | '.join(f'{d:.3f} km at {la:.5f},{lo:.5f}' for d, la, lo in nearest(*p)[:4]))
