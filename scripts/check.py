"""Offline cross-checks, in addition to the scientific unit tests."""
from hashlib import sha256
from pathlib import Path
import json
import re
import subprocess
import sys
import tempfile
from build import SCOPE_FILES, data, render, root, scope_module
from check_release import check_source

def run(*cmd, **opts):
    return subprocess.run(cmd, check=True, cwd=root, **opts)

def check():
    cat = data('catalogue')
    html = render()
    check_source(cat['version'], html.encode())
    run(sys.executable, 'tests/release_identity.py')
    run('node', '--test', *sorted(str(path) for path in (root/'tests').glob('*.test.cjs')))
    run(sys.executable, 'scripts/check_maps.py')
    run(sys.executable, 'tests/motion_slots.py')
    run('node','scripts/holdout.cjs','verify')
    run(sys.executable, 'tests/motion_reference.py')
    run(sys.executable, 'tests/spatial_slots.py')
    run('node','scripts/spatial.cjs','verify')
    run(sys.executable, 'tests/spatial_reference.py')
    run(sys.executable,'tests/replication_slots.py')
    run(sys.executable,'scripts/replication_support.py')
    run(sys.executable,'tests/repeat_slots.py')
    run(sys.executable,'tests/repeat_reference.py','--synthetic')
    run(sys.executable,'tests/multihour_slots.py')
    run(sys.executable,'tests/multihour_reference.py','--synthetic')
    run(sys.executable,'tests/balanced_slots.py')
    run('node','scripts/balanced.cjs','verify')
    run(sys.executable,'tests/balanced_reference.py')
    raw = root/'data/raw/slv16001.dat'
    assert sha256(raw.read_bytes()).hexdigest() == data('observations')['mirror_sha256']
    extracted = run('node', 'scripts/obs-import.cjs', str(raw), capture_output=True)
    assert extracted.stdout == (root/'data/observations.json').read_bytes()
    run(sys.executable,'scripts/freeze_tides.py','--verify')
    meta = json.loads((root/'metadata.jsonld').read_text(encoding='utf-8'))
    assert meta['version'] == cat['version']
    assert meta['datePublished'] == cat['date']
    ids = set()
    for item in cat['entities']:
        assert item['id'] not in ids and set(item['parents']) <= ids
        ids.add(item['id'])
        assert item['limits'] and item['kind'] and item['units']
        for path in item['files']:
            assert (root/path).is_file(), path
    for name in ['maps','observations','solar-benchmarks','terrain','water','clouds','coast','sky','gauges','forecast','dem','motion-inputs','motion-predictions','motion-targets','motion-scores',
                 'spatial-inputs','spatial-predictions','spatial-targets','spatial-scores','replication/manifest','replication/support','balanced/manifest','balanced/scores']:
        assert data(name)['id'] in ids
    for path in [root/'README.md', *(root/'docs').glob('*.md')]:
        for link in re.findall(r'\]\(([^)]+)\)', path.read_text(encoding='utf-8')):
            if not link.startswith(('https://','http://','#')) and link != 'dist/index.html':
                assert (path.parent/link).is_file(), (path,link)
    assert '<script src' not in html and '<link rel="stylesheet"' not in html
    assert html.count('data:image/webp;base64,') == 3 and '/*BUNDLE*/' not in html
    assert 'Earth-Twin-'+cat['version']+'.zip' in html
    assert 'LAYERPANEL' not in html and 'id="atlas"' in html
    script = html.split('<script>')[1].split('</script>')[0]
    run('node','--check',input=script.encode())
    names = re.findall(r'\bid="([^"]+)"',html.split('<script>')[0])
    assert len(set(names)) == len(names)
    assert not set(re.findall(r"\$\('([^']+)'\)", script)) - set(names)
    module = scope_module({name: 'sha256-' for name in SCOPE_FILES})
    assert module.count('\nexport ') == 3 and 'globalThis.Live' not in module
    assert '__FILES__' not in module and '__VERSION__' not in module
    with tempfile.TemporaryDirectory() as folder:
        path = Path(folder)/'earth-twin-scope.mjs'
        path.write_text(module, encoding='utf-8')
        run('node', '--check', str(path))
    print('Offline input, extraction, catalogue, local links and bundle checks passed.')

if __name__ == '__main__':
    check()
