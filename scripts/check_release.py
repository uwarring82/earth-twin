"""Check the identity of the source package independently of its compression."""
from hashlib import sha256
import json
from pathlib import Path
from zipfile import ZipFile

from build import data, root
from release import manifest, package_inputs

# Outside the ZIP by design. A manifest cannot include its own expected hash.
REGISTER = root / 'release-digests.json'


def check_identity(version, contents, register):
    if version in register and sha256(contents).hexdigest() != register[version]['manifest_sha256']:
        raise ValueError(f'Earth Twin {version} already identifies other contents. Bump the catalogue version.')


def check_source(version, html):
    contents = manifest(package_inputs(html))
    if REGISTER.is_file():
        check_identity(version, contents, json.loads(REGISTER.read_bytes()))
    elif (root / 'SHA256SUMS').is_file() and not (root / '.git').exists():
        # An extracted field copy carries its own manifest.
        if (root / 'SHA256SUMS').read_bytes() != contents:
            raise ValueError('Extracted files differ from SHA256SUMS')
    else:
        raise FileNotFoundError(REGISTER)


def check_archive(package, version, register):
    prefix = f'Earth-Twin-{version}/'
    with ZipFile(package) as archive:
        listed = archive.read(prefix + 'SHA256SUMS')
        check_identity(version, listed, register)
        entries = archive.namelist()
        if len(entries) != len(set(entries)) or any(not p.startswith(prefix) for p in entries):
            raise ValueError(f'Unexpected or duplicate entry in {package}')
        members = {p[len(prefix):]: archive.read(p) for p in entries if p != prefix + 'SHA256SUMS'}
        if listed != manifest(members):
            raise ValueError(f'Files differ from SHA256SUMS in {package}')
    print(f'{version} verified {len(members)} files and manifest {sha256(listed).hexdigest()}')
    if sha256(package.read_bytes()).hexdigest() != register[version]['zip_sha256']:
        raise ValueError(f'{version} contents match but ZIP bytes differ. Check the compressor before publishing.')


def check_distribution(folder, register, current):
    packages = {f'Earth-Twin-{v}.zip': v for v in register}
    if current not in register or set(packages) != {p.name for p in folder.glob('*.zip')}:
        raise ValueError('Register every release to be published and retain all previous ZIPs.')
    for name, version in packages.items():
        check_archive(folder / name, version, register)


if __name__ == '__main__':
    check_distribution(root / 'dist', json.loads(REGISTER.read_bytes()), data('catalogue')['version'])
