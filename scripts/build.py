"""Build the single-file instrument or the Pages version with on-demand records."""
from pathlib import Path
import base64, json, re
from hashlib import sha256
root = Path(__file__).resolve().parents[1]
def read(path):
    return (root / path).read_text(encoding="utf-8")
def data(name):
    return json.loads(read(f'data/{name}.json'))
def motion():
    # Keep masked input and observation planes. The UI recovers both
    # predictions from the sealed displacement, checked against all maps.
    inputs, targets, scores = (data('motion-'+k) for k in ('inputs','targets','scores'))
    index = {x['date']: x for x in inputs['days']}
    actual = {x['date']: x for x in targets['days']}
    for day in scores['days']:
        src, truth = index[day['date']], actual[day['date']]
        assert src['date'] == truth['date'] == day['date']
        day['previous'], day['origin'] = src['frames']
        for target, lead in zip(truth['frames'], day['leads'], strict=True):
            lead['target'] = target
    return scores

def spatial():
    # Keep the committed planes for all three predictors. Join by date,
    # including only the common sample in the interactive comparison.
    def by_date(part):
        return {r['date']: r for r in data('spatial-'+part)['days']}
    inputs, predictions, targets = map(by_date, ['inputs','predictions','targets'])
    scores = data('spatial-scores')
    for day in scores['days']:
        date = day['date']
        day['previous'], day['origin'] = inputs[date]['frames']
        pred = predictions[date]
        assert pred['originStart'] == day['origin']['start']
        day.update({k: pred[k] for k in ('fit', 'nodes', 'persistence')})
        for lead, forecast, target in zip(day['leads'], pred['leads'], targets[date]['frames'], strict=True):
            assert lead['minutes'] == forecast['minutes']
            assert target['nominal'] == {30:'16:30', 60:'17:00'}[lead['minutes']]
            lead.update(mask=forecast['mask'], spatial=forecast['spatial'], target=target)
    return scores

def replication():
    # ET-CM-4, ET-CM-5 and ET-CM-6 stopped. Only the 2023 replication
    # supplies scores to the explorer. Full masks stay in the research ZIP.
    scores = data('balanced/scores')
    assert scores['id'] == 'et-cm7-scores'
    assert scores['primaryMinutes'] == 60 and scores['primaryComparator'] == 'rigid'
    assert [o['hour'] for o in scores['hourly']] == [4, 10, 16, 22]
    assert len(scores['days']) >= 36
    dates = [d['date'] for d in scores['days'] + scores['exclusions']]
    assert sorted(dates) == [f'2023-{m:02}-{d:02}' for m in range(1,13) for d in (3,10,17,24)]
    return scores

def three():
    # r170 is a single module. Wrap its exports in a lazy closure so file://
    # works without a CDN, eval, import maps, module fetching or a build tool.
    module=read('src/vendor/three.module.min.js')
    body,exports=module.rsplit('export{',1)
    names=[entry.split(' as ') for entry in exports.split('}',1)[0].split(',')]
    assert len(names)>300 and all(re.fullmatch(r'[A-Za-z_$][\w$]*',v) for pair in names for v in pair)
    props=','.join(pair[-1]+':'+pair[0] for pair in names)
    return '/*'+read('src/vendor/three-license.md')+'*/\nfunction nemoThree(){\n'+body+';return {'+props+'};}\n'

def nemo_records():
    media=data('places/point-nemo-media')
    for item in media:
        raw=(root/'data/places'/item['path']).read_bytes()
        assert sha256(raw).hexdigest()==item['sha256']
        item['bytes64']=base64.b64encode(raw).decode('ascii')
    return dict(license=read('src/vendor/three-license.md'),media=media,argo=data('places/point-nemo-argo'),grid=data('places/point-nemo-relief'))

def split_records(evidence, folder):
    """JSON with content-specific URLs so an old index cannot silently load newer records."""
    folder.mkdir(exist_ok=True)
    groups = {
        'fields': ['coast', 'sky', 'gauges', 'forecast', 'dem'],
        'motion': ['motion'], 'spatial': ['spatial'], 'replication': ['replication'],
        'nemoRecords': ['nemoRecords'],
    }
    manifest = {}
    for group, keys in groups.items():
        raw = json.dumps({key: evidence[key] for key in keys}, ensure_ascii=False,
                         allow_nan=False, separators=(',', ':')).encode('utf-8')
        digest = sha256(raw)
        name = f'{group}-{digest.hexdigest()[:16]}.json'
        (folder / name).write_bytes(raw)
        manifest[group] = {'url': f'records/{name}',
                           'integrity': 'sha256-' + base64.b64encode(digest.digest()).decode()}
        # Keep the original key order for a complete Evidence JSON download.
        for key in keys:
            evidence[key] = None
    return manifest


def ibiza(hosted):
    """Pin each compressed tile in the HTML, inline it only in the field copy."""
    folder = root/'data/ibiza'
    hashes, inline = {}, {}
    info = data('ibiza/manifest')
    for name, hexdigest in sorted(info['tiles'].items()):
        raw = (folder/name).read_bytes()
        digest = sha256(raw)
        if digest.hexdigest() != hexdigest:
            raise ValueError(f'Ibiza grid differs from manifest: {name}')
        hashes[name] = 'sha256-' + base64.b64encode(digest.digest()).decode()
        if not hosted:
            inline[name] = base64.b64encode(raw).decode()
    if len(hashes) != 16:
        raise ValueError('Incomplete Ibiza grid')
    comparison = sha256((folder/'comparison.json').read_bytes())
    if comparison.hexdigest() != info['comparisonSHA256']:
        raise ValueError('Ibiza comparison differs from manifest')
    hashes['comparison.json'] = 'sha256-' + base64.b64encode(comparison.digest()).decode()
    return 'const ibizaPack=' + json.dumps(dict(hashes=hashes,inline=inline or None)) + ';\n' + read('src/live-ibiza.js') + '\n'


def publish_ibiza():
    target = root/'dist/ibiza'
    target.mkdir(exist_ok=True)
    (target/'index.html').write_bytes((root/'src/ibiza.html').read_bytes())
    (target/'live-ibiza.js').write_bytes(ibiza(True).encode())
    for name in [*data('ibiza/manifest')['tiles'], 'comparison.json', 'manifest.json', 'sources.json']:
        (target/name).write_bytes((root/'data/ibiza'/name).read_bytes())


SCOPE_LAYERS = ['projection','terrain','live-tiles','live-noaa','live-emodnet','live-ocean','live-terrain','live-contours','live-earth','live-scope']
SCOPE_NAMES = ['Projection','Terrain','LiveTiles','LiveNoaa','LiveEmodnet','LiveOcean','LiveTerrain','LiveContours','LiveEarth','LiveScope','LiveIbiza']
SCOPE_FILES = ['map-day.webp','map-night.webp','map-relief.webp','terrain-coverage.json','terrain.json']


def scope_module(files):
    """One ES module for a host page. The layers bind to module names, never to the host's globals."""
    body = '\n'.join(read('src/'+name+'.js') for name in SCOPE_LAYERS)
    body = re.sub(r'\bglobalThis\.(' + '|'.join(SCOPE_NAMES) + r')\b', r'\1', body)
    if re.search(r'globalThis\.(Live[A-Z]\w*|Projection|Terrain|Solar|Model|Environment)\b', body):
        raise ValueError('A telescope layer still reaches for a page global')
    version = data('catalogue')['version']
    entry = read('src/scope-entry.mjs')
    assert entry.count('__FILES__') == 1 and entry.count('__VERSION__') == 1
    entry = entry.replace('__FILES__', json.dumps(files, indent=1)).replace('__VERSION__', json.dumps(version))
    head = (f'// Earth Twin {version} · telescope module. Built from src/ by scripts/build.py.\n'
            '// See docs/scope.md for the interface, the sources and their credits.\n'
            'let ' + ','.join(SCOPE_NAMES) + ';\n')
    return head + body + '\n' + entry


def publish_scope():
    """The module and the files it pins, for hosts such as Earth Phases."""
    target = root/'dist/scope'
    target.mkdir(exist_ok=True)
    files = {}
    for name in SCOPE_FILES:
        raw = (root/'data'/name).read_bytes()
        (target/name).write_bytes(raw)
        files[name] = 'sha256-' + base64.b64encode(sha256(raw).digest()).decode()
    (target/'earth-twin-scope.mjs').write_bytes(scope_module(files).encode())


def render(records_dir=None):
    maps={k:'data:image/webp;base64,'+base64.b64encode((root/f'data/map-{k}.webp').read_bytes()).decode() for k in ['day','night','relief']}
    evidence={k:data(k) for k in ['observations','solar-benchmarks','maps','terrain','water','clouds','coast','sky','gauges','forecast','dem']}
    evidence['catalogue']=data('catalogue')
    evidence['pointNemo']=data('places/point-nemo')
    evidence['twinLayers']=data('twin-layers')
    evidence['nemoRecords']=nemo_records()
    evidence['liveStrings']=data('live-strings')
    evidence['liveNames']=[{k:v for k,v in entry.items() if k!='source'} for entry in data('live-names')]
    evidence['motion']=motion()
    evidence['spatial']=spatial()
    evidence['replication']=replication()
    source=read('src/index.html').replace('<!--EVIDENCE-->',read('src/evidence.html'))
    source=source.replace('<!--ENTRANCE-->',read('src/entrance.html'))
    source=source.replace('<!--NEMO-->',read('src/nemo.html'))
    source=source.replace('<!--LAYERPANEL-->',read('src/layer-panel.html'))
    source=source.replace('<!--FIELDS-->',read('src/fields.html')).replace('<!--VALLEY-->',read('src/valley.html'))
    source=source.replace('<!--MOTION-->',read('src/motion-view.html'))
    source=source.replace('<!--SPATIAL-->',read('src/spatial-view.html'))
    source=source.replace('<!--REPLICATION-->',read('src/replication-view.html'))
    source=re.sub(r'\{\{([a-z-]+)\}\}',r'<svg class="icon" aria-hidden="true"><use href="#\1"/></svg>',source)
    manifest=split_records(evidence, records_dir) if records_dir is not None else {}
    script='const ASSETS='+json.dumps(maps)+', EVIDENCE='+json.dumps(evidence,ensure_ascii=False).replace('<','\\u003c')+';\n'
    script+='const recordFiles='+json.dumps(manifest)+';\n'+read('src/records.js')+'\n'
    script+=three()
    script+=ibiza(records_dir is not None)
    script+='const terrainIndex='+json.dumps(data('terrain-coverage'),separators=(',',':'))+';\n'
    if records_dir is None:
        source=source.replace('href="ibiza/"', 'href="https://uwarring82.github.io/earth-twin/ibiza/"')
    # Bundle the pinned modules without fetching code or data at runtime.
    scale=read("src/display-scale.mjs").split("const glsl=")[0].replace("export ", "")
    layers=read("src/twin-layers.mjs").replace("import {displayScale} from './display-scale.mjs';","").replace("export function ","function ")
    script+='const {twinLayers,twinReview}=(()=>{\n'+scale+layers+'\nreturn {twinLayers,twinReview};})();\n'

    script+='\n'.join(read('src/'+s+'.js') for s in ['solar','closure','model','terrain','water','clouds','environment','projection','globe','charts','atlas','bay','valley','motion-view','spatial-view','replication-view','fields','point-nemo','nemo-data','nemo-hardware','nemo-relief','nemo-profile','nemo-ocean','nemo-scene','nemo','links','app',
        'live-weather','live-gestures','live-tiles','live-noaa','live-emodnet','live-ocean','live-terrain','live-contours','live-earth','live-language','live-labels','entrance'])
    assert '</script' not in script.lower()
    return source.replace('/*STYLES*/', '\n'.join(read('src/'+s+'.css') for s in ['look','fields','valley','motion-view','spatial-view','replication-view','entrance','nemo','nemo-profile'])).replace('/*BUNDLE*/',script)
if __name__ == '__main__':
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--point-nemo',action='store_true',help='Also build a field copy opening directly at Point Nemo')
    parser.add_argument('--paired',action='store_true',help='Link the field copy to a sibling Moon-Twin-Mission-Gallery.html')
    parser.add_argument('--hosted',action='store_true',help='Write the Pages index and separate study and Point Nemo JSON files')
    args=parser.parse_args()
    (root/'dist').mkdir(exist_ok=True)
    hosted=root/'dist/records' if args.hosted else None
    html=render(hosted)
    (root/'dist/index.html').write_bytes(html.encode())
    if args.hosted:
        publish_ibiza()
        publish_scope()
    if args.point_nemo or args.paired:
        if args.hosted:
            html=render()  # The field copy must still work entirely offline.
        # Keep explicit fragments and all normal Earth Twin navigation.
        start="if(!location.hash)history.replaceState(null,'','#place/point-nemo/horizon');"
        field=html.replace('<script>', '<script>'+start+'\n', 1)
        if args.paired:
            field=field.replace("https://uwarring82.github.io/moon-twin/surface.html?site='+moon.site",
                                "Moon-Twin-Mission-Gallery.html?site='+moon.site")
        (root/'dist/Earth-Twin-Point-Nemo.html').write_bytes(field.encode())
