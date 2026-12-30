"""Rebuild the four-island Earth Twin inset with Python 3, GDAL/OGR and NumPy.

Offline by default. Supply --ign, --skyline (the insel/daten directory)
and --world-atlas. Alternatively, --download --ign /tmp/ibiza-inputs
fetches missing inputs, checking all content against the pinned digests.
"""
import argparse
from hashlib import sha256
import json
import lzma
from pathlib import Path
from urllib.request import urlopen
import zlib

import numpy as np
from osgeo import gdal, ogr, osr

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'data' / 'ibiza'
TILES_SHA = '22671027cfc106abe1cdb97ab20b9f574eed1fb2c29e3d549c3862c3fce610ca'
REV = '2e28aeb967c5eed8ea95ee5ba8654bae76360a0b'
SKY = f'https://raw.githubusercontent.com/open-brick-atlas/ibiza-skyline/{REV}/insel/daten/'
PINNED = {
    'osm.json': 'bc1cee21dfb9f8dc6f9ec1657d1e6bbaafedd7b0a90477fd1b95ee200b0af135',
    'dsm.json': 'cbaaf5f825801a26418998800cbdb0762d0a0ca9ed580652bc50640945fd1ab1',
    'gipfel.json': 'e205a0435c009e2f176ffc0a88819b3f24c265acd5644ac5229634a3b460b120',
    'eivissa-261228.wkb.xz': '9d3f0b4beded457825873778d8b24edbad2af657f13a034e5bfbd44aac74082f',
}
WORLD = 'https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/land-10m.json'
WORLD_SHA = '9b9f584709c119d63fbadf484ce425260497697b7166be7a2fe360e8c0b171a8'
WEST, NORTH, W, H = 340450, 4332500, 4480, 3520
STEP, STUD = 10, 400
N = STUD // STEP
COLS, ROWS = W // N, H // N
SW, SN = 857997.5, 4350997.5  # source outer edges, ETRS89 / extended UTM 30N


def require(ok, message):
    if not ok:
        raise ValueError(message)


def checked(path, expected, url=None, download=False):
    if path.exists():
        data = path.read_bytes()
    elif download and url:
        with urlopen(url, timeout=120) as response:
            data = response.read()
    else:
        raise FileNotFoundError(f'{path} missing. Supply locally or use --download.')
    require(sha256(data).hexdigest() == expected, f'SHA-256 mismatch for {path}')
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
    return path


def crs(epsg):
    ref = osr.SpatialReference()
    ref.ImportFromEPSG(epsg)
    ref.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
    return ref


def raster(w, h, x, y, step, epsg, dtype):
    grid = gdal.GetDriverByName('MEM').Create('', w, h, 1, dtype)
    grid.SetSpatialRef(crs(epsg))
    grid.SetGeoTransform((x, step, 0, y, 0, -step))
    return grid


def ground_raster(args):
    # Reproject the continuous mosaic once. Keep zero elevations, including
    # near tidal flats. The coastline is assigned separately on the output grid.
    src = raster(10000, 10000, SW, SN, 5, 25830, gdal.GDT_Int16)
    tiles = json.loads(checked(OUT/'sources.json', TILES_SHA).read_bytes())
    seen = set()
    for item in tiles:
        path = checked(args.ign/item['path'], item['sha256'], item['url'], args.download)
        tile = gdal.Open(str(path))
        left, bottom, right, top = item['bounds']
        col, row = int((left-SW)/5), int((SN-top)/5)
        require((tile.RasterXSize, tile.RasterYSize) == (2000, 2000)
                and tile.GetSpatialRef().IsSame(src.GetSpatialRef())
                and tile.GetGeoTransform() == (left, 5, 0, top, 0, -5)
                and (right-left, top-bottom) == (10000, 10000)
                and tile.GetRasterBand(1).DataType == gdal.GDT_Int16, f'Grid changed: {path}')
        src.GetRasterBand(1).WriteArray(tile.ReadAsArray(), col, row)
        seen.add((row, col))
    require(len(tiles) == 25 and seen == {(2000*r, 2000*c) for r in range(5) for c in range(5)},
            'Missing or overlapping source tiles')
    dem = gdal.Warp('', src, format='MEM', dstSRS='EPSG:32631',
                    outputBounds=(WEST, NORTH-H*STEP, WEST+W*STEP, NORTH),
                    width=W, height=H, outputType=gdal.GDT_Float32, dstNodata=-9999,
                    resampleAlg='average', errorThreshold=0, warpMemoryLimit=256)
    a = dem.ReadAsArray()
    require(a.shape == (H, W) and a.min() >= -2.001 and a.max() <= 476.001, 'Invalid elevation')
    return a


def polygons(archive, world, meta):
    with lzma.open(archive, 'rb') as f:
        name, size = f.readline().split()
        require(name == b'kueste', 'Missing OSM coast geometries')
        shapes = ogr.CreateGeometryFromWkb(f.read(int(size)))
    islands = [p.Clone() for p in shapes]
    require(len(islands) == 4 and [round(p.GetArea()) for p in islands] == meta['flaechen_m2'],
            'Unexpected OSM geometry or island order')
    # Read the original TopoJSON including its coordinate quantization.
    dataset = ogr.Open(str(world))
    feature = dataset.GetLayer(0).GetNextFeature()
    previous = []
    for polygon in feature.GetGeometryRef():
        left, right, bottom, top = polygon.GetEnvelope()
        if 1 < left < 1.4 < right < 2 and 38 < bottom < 39 < top < 40:
            previous.append(polygon.Clone())
    require(len(previous) == 1, 'Expected one Natural Earth Ibiza polygon')
    previous[0].Transform(osr.CoordinateTransformation(crs(4326), crs(32631)))
    require(all(p.IsValid() and p.GetGeometryCount() == 1 for p in islands + previous),
            'Invalid polygon or unexpected hole')
    return islands, previous


def rings(shapes):
    return [[[round((x-WEST)/STUD, 6), round((NORTH-y)/STUD, 6)]
             for x, y, *_ in shape.GetGeometryRef(0).GetPoints()] for shape in shapes]


def land_grid(shapes, step=STEP):
    ds = ogr.GetDriverByName('Memory').CreateDataSource('')
    layer = ds.CreateLayer('coast', crs(32631), ogr.wkbPolygon)
    layer.CreateField(ogr.FieldDefn('island', ogr.OFTInteger))
    for i, island in enumerate(shapes, 1):
        feature = ogr.Feature(layer.GetLayerDefn())
        feature.SetField('island', i)
        feature.SetGeometry(island)
        layer.CreateFeature(feature)
    grid = raster((W*STEP+step-1)//step, (H*STEP+step-1)//step, WEST, NORTH, step, 32631, gdal.GDT_Byte)
    gdal.RasterizeLayer(grid, [1], layer, options=['ATTRIBUTE=island', 'ALL_TOUCHED=FALSE'])
    return grid.ReadAsArray()


def footprint(ids, step):
    # Polygonize occupied pixel squares, including holes and detached strokes.
    h, w = ids.shape
    grid = raster(w, h, WEST, NORTH, step, 32631, gdal.GDT_Byte)
    band = grid.GetRasterBand(1)
    band.WriteArray((ids == 1).astype(np.uint8))
    ds = ogr.GetDriverByName('Memory').CreateDataSource('')
    layer = ds.CreateLayer('main', crs(32631), ogr.wkbPolygon)
    gdal.Polygonize(band, band, layer, -1, [])
    parts = ogr.Geometry(ogr.wkbMultiPolygon)
    for feature in layer:
        parts.AddGeometry(feature.GetGeometryRef())
    merged = parts.UnionCascaded()
    require(abs(merged.GetArea() - (ids == 1).sum()*step**2) < 0.01, 'Polygonization area mismatch')
    return merged


def coast_stats(main, ids, land, previous):
    record = {'areaOsmKm2': round(main.GetArea()/1e6, 6)}
    for key, shape in [('10', footprint(ids, STEP)), ('30', footprint(land_grid([main], 30), 30)),
                       ('400', footprint(land, STUD)),
                       ('Previous', previous)]:
        area = shape.GetArea()
        inter = main.Intersection(shape).GetArea()
        record['area'+key+'Km2'] = round(area/1e6, 6)
        record['iou'+key] = round(inter/(area + main.GetArea() - inter), 8)
    return record


def compare(dem, ids, osm, dsm, peaks, islands, previous):
    land = np.asarray(osm['land'])
    matched = land != 0
    dm = np.asarray(dsm['mittel_dm'])
    require(land.shape == dm.shape == (ROWS, COLS), 'Skyline dimensions changed')
    model = np.maximum(0, dm)
    for place in peaks:
        x, y = place['zelle']
        require(matched[y,x] and osm['meta']['inseln'][land[y,x]-1] == place['insel'], 'Peak outside island')
        model[y, x] = 10 * place['meter']

    def blocks(a):
        return a.reshape(ROWS, N, COLS, N)

    count = blocks(ids != 0).sum(axis=(1,3))
    total = blocks(np.where(ids != 0, dem, 0)).sum(axis=(1,3), dtype=np.float64)
    require(np.all(count[matched] > 0), 'Missing DTM support in a Skyline land cell')
    ground = np.round(total / count.clip(min=1), 1)
    skyline = dm/10
    # Compute statistics from the published decimetre grids, each matched
    # stud weighted once, before the independent half-metre tile quantization.
    diff = (skyline-ground)[matched]
    stats = coast_stats(islands[0], ids, land, previous[0])
    require(round(stats['iou400'], 6) == osm['meta']['iou'], 'Coastline reference changed')
    stats.update(count=int(matched.sum()), countMain=int((land == 1).sum()),
                 count10=int((ids != 0).sum()), mean=round(float(diff.mean()), 4),
                 mae=round(float(np.abs(diff).mean()), 4),
                 rmse=round(float(np.sqrt(np.mean(diff**2))), 4),
                 p95=round(float(np.percentile(np.abs(diff), 95)), 4),
                 roundingMae={}, peaks=[])
    for factor, step in [('1', 160), ('2.5', 64), ('5', 32)]:
        metres = (model + step*5)//(step*10)*step
        stats['roundingMae'][factor] = round(float(np.abs(metres-ground)[matched].mean()), 4)
    for place in peaks:
        x, y = place['zelle']
        part = blocks(dem)[y, :, x, :]
        peak = part[blocks(ids)[y, :, x, :] != 0].max()
        stats['peaks'].append(dict(name=place['name'], x=x, y=y, ground=ground[y,x],
                                   skyline=skyline[y,x], model=model[y,x]/10,
                                   max10=round(float(peak), 1)))
    lattice = lambda field, mask: np.where(mask, field, None).tolist()
    return dict(land=land.tolist(), ground=lattice(ground, count > 0),
                skyline=lattice(skyline, matched), model=lattice(model/10, matched),
                outline=rings(islands), previous=rings(previous), stats=stats)


def encode(tile):
    delta = tile.copy()
    delta[:, 1:] -= tile[:, :-1]
    planes = delta.astype('u1').tobytes() + (delta >> 8).astype('u1').tobytes()
    data = zlib.compress(planes, 9)
    # Independent reconstruction in a wider integer type, reducing modulo 2^16.
    a, b = np.frombuffer(zlib.decompress(data), dtype='u1').reshape(2, *tile.shape)
    restored = np.cumsum(a + 256*b.astype(np.uint32), axis=1).astype(np.uint16)
    require(np.array_equal(restored, tile), 'Bad terrain round trip')
    return data


def write_tiles(dem, ids):
    codes = np.where(ids == 0, 0, np.rint(2*dem)+200).astype(np.uint16)
    require(np.array_equal(codes > 0, ids != 0), 'Coastline lost')
    result = {}
    for r in range(4):
        for c in range(4):
            path = OUT/f'r{r}c{c}.bin'
            buf = encode(codes[r*880:(r+1)*880, c*1120:(c+1)*1120])
            path.write_bytes(buf)
            result[path.name] = sha256(buf).hexdigest()
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--ign', type=Path, default=ROOT.parent/'ibiza-ign')
    parser.add_argument('--skyline', type=Path, help='Directory containing the four Skyline source files')
    parser.add_argument('--world-atlas', type=Path, help='World Atlas land-10m.json file')
    parser.add_argument('--download', action='store_true', help='Fetch missing pinned inputs')
    args = parser.parse_args()
    args.skyline = args.skyline or (args.ign if args.download else ROOT.parent/'ibiza'/'insel'/'daten')
    world = args.world_atlas or (args.ign/'ne.json' if args.download else ROOT.parent/'inputs'/'ne.json')
    gdal.UseExceptions()
    ogr.UseExceptions()
    src = {key: checked(args.skyline/key, digest, SKY+key, args.download)
           for key, digest in PINNED.items()}
    osm, dsm, peaks = (json.loads(src[k+'.json'].read_bytes()) for k in ('osm', 'dsm', 'gipfel'))
    meta = osm['meta']
    require((meta['west'], meta['nord'], meta['meter'], meta['crs']) == (WEST, NORTH, STUD, 'EPSG:32631'),
            'Unexpected model origin')
    islands, old = polygons(src['eivissa-261228.wkb.xz'],
                            checked(world, WORLD_SHA, WORLD, args.download), meta)
    ids = land_grid(islands)
    dem = ground_raster(args)
    comparison = compare(dem, ids, osm, dsm, peaks, islands, old)
    print(json.dumps(comparison['stats'], ensure_ascii=False, indent=2), flush=True)
    data = (json.dumps(comparison, separators=(',', ':'), ensure_ascii=False, allow_nan=False)
            + '\n').encode()
    manifest = {
        'tiles': write_tiles(dem, ids),
        'comparisonSHA256': sha256(data).hexdigest(),
        'grid': dict(crs='EPSG:32631', west=WEST, north=NORTH, step=STEP, width=W, height=H,
                     tileWidth=1120, tileHeight=880, units='m', pixelOrigin='upper left edge'),
        'encoding': ('zlib stream. Row-major uint16 horizontal differences modulo 65536, '
                     'first value of each row literal. All low bytes then all high bytes. '
                     'Code 0 outside four islands, otherwise elevation in metres = (code - 200)/2.'),
        'ground': {
            'credit': 'Obra derivada de MDT05-cob1 2008-2015 CC-BY 4.0 scne.es',
            'license': 'https://creativecommons.org/licenses/by/4.0/',
            'product': 'https://www.idee.es/csw-codsi-idee/srv/api/records/spaignMDT05',
            'service': 'https://www.idee.es/csw-codsi-idee/srv/api/records/spaignwcs_mdt',
            'coverage': 'Elevacion25830_5', 'accessed': '2026-12-30',
            'sources': 'sources.json', 'sourcesSHA256': TILES_SHA,
            'method': ('IGN WCS 2.0.1. Orthometric heights in whole metres from the PNOA-LiDAR '
                       '5 m DTM, EPSG:25830. GDAL average to 10 m in EPSG:32631 before applying '
                       'the OSM centre mask. Water and shoreline heights are unreliable.')
        },
        'skyline': {
            'credit': 'Eivissa · Open Brick Atlas / uwarring82 · CC BY 4.0 for model contributions',
            'repository': 'https://github.com/open-brick-atlas/ibiza-skyline/tree/'+REV,
            'inputs': {key: dict(url=SKY+key, sha256=value) for key,value in PINNED.items()},
            'coast': ('© OpenStreetMap contributors via Geofabrik 2026-12-28. '
                      'Derived coastline data under ODbL 1.0, https://www.openstreetmap.org/copyright'),
            'surface': ('produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus '
                        'Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European '
                        'Union and ESA; all rights reserved.'),
            'peaks': peaks,
        },
        'previous': dict(url=WORLD, sha256=WORLD_SHA,
                         credit='Natural Earth, public domain via World Atlas 2.0.2',
                         license='https://github.com/topojson/world-atlas/blob/master/LICENSE'),
        'method': ('Coast areas and intersection over union use main-island polygon geometry. '
                   'This checks rasterization against the same OSM geometry, not independent '
                   'survey accuracy. Elevation statistics use equal-weight matched 400 m cells '
                   'across four islands. Difference is Skyline DSM minus DTM, both in metres '
                   'rounded to 0.1 m. Model plate MAE includes peak overrides and half-up rounding.')
    }
    (OUT/'comparison.json').write_bytes(data)
    (OUT/'manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2)+'\n',
                                     encoding='utf-8')


if __name__ == '__main__':
    main()
