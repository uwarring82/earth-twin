"""Build a portable archive from an explicit allowlist. No hosting identity."""
from datetime import date
from hashlib import sha256
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
from build import render, root, data

def release():
    out = root/'dist'
    out.mkdir(exist_ok=True)
    (out/'index.html').write_bytes(render().encode())
    catalogue = data('catalogue')
    version = catalogue['version']
    stamp = date.fromisoformat(catalogue['date']).timetuple()[:3] + (0, 0, 0)
    name = f'Earth-Twin-{version}'
    files = ['.gitattributes','README.md','metadata.jsonld','.gitignore','.github/workflows/check.yml','.github/workflows/twin-drift.yml','.github/workflows/acquire.yml','dist/index.html']
    for folder in ['src','docs','scripts','tests','data']:
        for path in (root/folder).rglob('*'):
            if path.is_file() and path.suffix in {'.js','.mjs','.cjs','.css','.html','.py','.md','.dat','.json','.webp','.nc','.jpg','.png'}:
                files.append(path.relative_to(root).as_posix())
    content = {p:(root/p).read_bytes() for p in sorted(files)}
    content['SHA256SUMS'] = ''.join(f'{sha256(b).hexdigest()}  {p}\n' for p,b in content.items()).encode()
    package = out/(name+'.zip')
    with ZipFile(package,'w') as archive:
        for path,b in content.items():
            info = ZipInfo(f'{name}/{path}',stamp)
            info.external_attr = 0o100644 << 16
            archive.writestr(info,b,compress_type=ZIP_DEFLATED,compresslevel=9)
    with ZipFile(package) as archive:
        assert archive.testzip() is None
        for path,b in content.items():
            assert archive.read(f'{name}/{path}') == b
    print(len(content),'files',sha256(package.read_bytes()).hexdigest(),package.name)

if __name__=='__main__':
    release()
