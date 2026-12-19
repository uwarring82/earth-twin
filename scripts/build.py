"""Produce a single offline HTML instrument from the reviewable sources."""
from pathlib import Path
import base64, json, re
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

def render():
    maps={k:'data:image/webp;base64,'+base64.b64encode((root/f'data/map-{k}.webp').read_bytes()).decode() for k in ['day','night']}
    evidence={k:data(k) for k in ['observations','solar-benchmarks','maps','terrain','water','clouds','coast','sky','gauges','forecast','dem']}
    evidence['catalogue']=data('catalogue')
    evidence['motion']=motion()
    evidence['spatial']=spatial()
    source=read('src/index.html').replace('<!--EVIDENCE-->',read('src/evidence.html'))
    source=source.replace('<!--LAYERPANEL-->',read('src/layer-panel.html'))
    source=source.replace('<!--FIELDS-->',read('src/fields.html')).replace('<!--VALLEY-->',read('src/valley.html'))
    source=source.replace('<!--MOTION-->',read('src/motion-view.html'))
    source=source.replace('<!--SPATIAL-->',read('src/spatial-view.html'))
    source=re.sub(r'\{\{([a-z-]+)\}\}',r'<svg class="icon" aria-hidden="true"><use href="#\1"/></svg>',source)
    script='const ASSETS='+json.dumps(maps)+', EVIDENCE='+json.dumps(evidence,ensure_ascii=False).replace('<','\\u003c')+';\n'
    script+='\n'.join(read('src/'+s+'.js') for s in ['solar','closure','model','terrain','water','clouds','environment','projection','globe','charts','atlas','bay','valley','motion-view','spatial-view','fields','app'])
    assert '</script' not in script.lower()
    return source.replace('/*STYLES*/', '\n'.join(read('src/'+s+'.css') for s in ['look','fields','valley','motion-view','spatial-view'])).replace('/*BUNDLE*/',script)
if __name__ == '__main__':
    (root/'dist').mkdir(exist_ok=True)
    (root/'dist/index.html').write_bytes(render().encode())
