"""Build a portable archive from an explicit allowlist. No hosting identity."""
from datetime import date
from hashlib import sha256
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
from build import render, root, data

def manifest(content):
    return ''.join(f'{sha256(content[p]).hexdigest()}  {p}\n' for p in sorted(content)).encode()


def package_inputs(html):
    """Use the self-contained field copy even if dist/ holds the hosted site."""
    files = ['.gitattributes','README.md','metadata.jsonld','.gitignore','.github/workflows/check.yml','.github/workflows/twin-drift.yml','.github/workflows/acquire.yml']
    for folder in ['src','docs','scripts','tests','data']:
        for path in (root/folder).rglob('*'):
            if path.is_file() and path.suffix in {'.js','.mjs','.cjs','.css','.html','.py','.md','.dat','.json','.webp','.bin','.nc','.jpg','.png'}:
                files.append(path.relative_to(root).as_posix())
    content = {p:(root/p).read_bytes() for p in files}
    content['dist/index.html'] = html
    return dict(sorted(content.items()))


def release():
    out = root/'dist'
    out.mkdir(exist_ok=True)
    content = package_inputs(render().encode())
    (out/'index.html').write_bytes(content['dist/index.html'])
    catalogue = data('catalogue')
    version = catalogue['version']
    stamp = date.fromisoformat(catalogue['date']).timetuple()[:3] + (0, 0, 0)
    name = f'Earth-Twin-{version}'
    content['SHA256SUMS'] = manifest(content)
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
