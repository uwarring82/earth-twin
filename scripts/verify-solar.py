"""Recompute the optional independent solar comparison. See docs/solar.md."""
import argparse
import hashlib
import json
import os
import subprocess
from datetime import datetime, timezone
from pathlib import Path
from types import ModuleType

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data/solar-benchmarks.json"
SPA_URL = "https://github.com/pvlib/pvlib-python/blob/v0.13.1/pvlib/spa.py"
SHA256 = "ad7762ccca5fd9611ef9e2a9b1e37f95fe4c5b31628616b2ad3e84ea1e5f9202"
DELTA_T = 69.0  # s. Fixed convention, not a reconstruction of TT−UT1.
SITES = [
    # These are calculation points, not instrument position claims.
    ("Antimeridian", "2000-01-01T00:00:00Z", 35, 180),
    ("SPA example site", "2003-10-17T19:30:30Z", 39.742476, -105.1786),
    ("Southern midlatitudes", "2012-02-29T22:15:00Z", -34, 151),
    ("Alamosa", "2016-01-01T14:00:00Z", 37.70, -105.92),
    ("Alamosa", "2016-01-01T15:00:00Z", 37.70, -105.92),
    ("Alamosa", "2016-01-01T18:59:30Z", 37.70, -105.92),
    ("Alamosa", "2016-01-01T19:00:00Z", 37.70, -105.92),
    ("Alamosa", "2016-01-01T23:00:00Z", 37.70, -105.92),
    ("Alamosa", "2016-01-02T00:00:00Z", 37.70, -105.92),
    ("USNO example site", "2021-08-30T16:11:00Z", 36.8508, -75.2859),
    ("Arctic", "2024-06-21T00:00:00Z", 80, 20),
    ("Arctic", "2024-12-21T12:00:00Z", 80, 20),
    ("Equator", "2025-03-20T06:07:00Z", 0, 0),
    ("Sweep maximum", "2026-04-10T06:00:00Z", 30, -30),
    ("Freiburg", "2026-06-21T11:30:00Z", 48, 7.85),
    ("Freiburg", "2026-12-18T11:30:00Z", 48, 7.85),
    ("Antarctic", "2027-12-21T00:00:00Z", -80, -70),
    ("West of dateline", "2030-12-31T23:59:59Z", -55, 179.99),
]


def read_spa(path):
    # Load only the pinned single-file implementation. No network or installation.
    code = path.read_bytes()
    if hashlib.sha256(code).hexdigest() != SHA256:
        raise ValueError(f"Unexpected SPA bytes. Need {SHA256} from {SPA_URL}")
    os.environ["PVLIB_USE_NUMBA"] = "0"
    spa = ModuleType("spa")
    exec(compile(code, str(path), "exec"), spa.__dict__)
    return spa


def stamp(iso):
    return datetime.fromisoformat(iso.replace("Z", "+00:00")).timestamp()


def iso8601(epoch):
    return datetime.fromtimestamp(float(epoch), timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def wrap(angle):
    return (angle + 180) % 360 - 180


def reference(spa, times, lat, lon):
    sidereal, ra, dec = spa.solar_position(times, 0., 0., 0., 0., 0., DELTA_T, 0., sst=True)
    # Pass uncorrected geocentric arguments into SPA's horizon transformation.
    hour = spa.local_hour_angle(sidereal, lon, ra)
    alt = spa.topocentric_elevation_angle_without_atmosphere(lat, dec, hour)
    az = spa.topocentric_azimuth_angle(spa.topocentric_astronomers_azimuth(hour, dec, lat))
    return np.column_stack((dec, wrap(ra - sidereal), alt, az))


def model(times, lat, lon):
    # Evaluate production JS, including its boundary handling.
    js = """
        const solar = require('./src/solar.js');
        const rows = JSON.parse(require('node:fs').readFileSync(0, 'utf8'));
        const result = rows.map(([seconds, lat, lon]) => {
          const s = solar.at(seconds * 1000), a = solar.local(s, lat, lon);
          return [s.lat, s.lon, a.alt, a.az];
        });
        process.stdout.write(JSON.stringify(result));
    """
    args = np.column_stack((times, lat, lon)).tolist()
    proc = subprocess.run(["node", "-e", js], cwd=ROOT, input=json.dumps(args), text=True,
                          stdout=subprocess.PIPE, check=True)
    values = np.asarray(json.loads(proc.stdout), dtype=float)
    if not np.isfinite(values).all():
        raise ValueError("Invalid prediction")
    return values


def rounded(v):
    return round(float(v), 8)


def record(row):
    return dict(zip(("dec", "lon", "alt", "az"), map(rounded, row)))


def build(spa):
    start, stop = "2000-01-01T00:00:00Z", "2031-01-01T00:00:00Z"
    grid = np.arange(stamp(start), stamp(stop), 5 * 3600)
    # Include the grid in one vectorized pass. Ignore its local components.
    times = np.r_[[stamp(t) for _, t, _, _ in SITES], grid]
    lat = np.r_[[a for _, _, a, _ in SITES], np.zeros_like(grid)]
    lon = np.r_[[b for _, _, _, b in SITES], np.zeros_like(grid)]
    ref = reference(spa, times, lat, lon)
    pred = model(times, lat, lon)
    delta = pred - ref
    delta[:, [1, 3]] = wrap(delta[:, [1, 3]])
    points = [{"site": label, "utc": t, "lat": a, "lon": b,
               "reference": record(ref[i]), "residual": record(delta[i])}
              for i, (label, t, a, b) in enumerate(SITES)]

    # Great-circle separation of solar directions using the haversine.
    g = slice(len(SITES), None)
    dd, dl = np.radians(delta[g, :2]).T
    c = np.cos(np.radians(ref[g, 0])) * np.cos(np.radians(pred[g, 0]))
    hav = np.sin(dd / 2)**2 + c * np.sin(dl / 2)**2
    sep = np.degrees(2 * np.arcsin(np.sqrt(hav)))
    return {
        "id": "solar-spa-1",
        "source": SPA_URL, "source_sha256": SHA256,
        "method": "NREL SPA via pvlib 0.13.1, geocentric solar centre, parallel rays, no refraction",
        "retrieved": "2026-12-18", "clock": "UT1 approximated by UTC", "delta_t_s": DELTA_T,
        "angles": "degrees, north/east positive, azimuth clockwise from north",
        "residual": "Earth Twin minus SPA, longitude and azimuth wrapped to [-180,180)",
        "reproduce": "scripts/verify-solar.py", "points": points,
        "sweep": {
            "quantity": "angular separation of subsolar directions in degrees",
            "start": start, "stop_exclusive": stop, "step_hours": 5, "samples": len(grid),
            "rms": rounded(np.sqrt(np.mean(sep**2))), "max": rounded(np.max(sep)),
            "max_at": iso8601(grid[np.argmax(sep)])
        }
    }


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("spa", type=Path, help="Local copy of pvlib 0.13.1 spa.py")
    cli.add_argument("--write", action="store_true", help="Replace the reference JSON intentionally")
    opt = cli.parse_args()
    result = build(read_spa(opt.spa))
    print(json.dumps(result["sweep"], indent=2))
    if opt.write:
        OUT.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    elif json.loads(OUT.read_text(encoding="utf-8")) != result:
        raise SystemExit("Results differ from data/solar-benchmarks.json")
