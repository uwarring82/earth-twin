"""Adversarial fixtures for the release checks, using small synthetic ZIPs."""
from hashlib import sha256
from pathlib import Path
import sys
import tempfile
import unittest
from zipfile import ZipFile, ZIP_DEFLATED

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from check_release import check_archive, check_identity, check_distribution
from release import manifest


class ReleaseIdentity(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name)
        self.path = self.folder / 'Earth-Twin-1.0.0.zip'
        self.payload = {'index.html': b'example' * 100}
        self.sums = manifest(self.payload)
        self.write(self.payload)
        self.register = {'1.0.0': {'manifest_sha256': sha256(self.sums).hexdigest(),
                                   'zip_sha256': sha256(self.path.read_bytes()).hexdigest()}}

    def write(self, payload, compression=0):
        with ZipFile(self.path, 'w', compression=compression) as z:
            for name, content in {**payload, 'SHA256SUMS': self.sums}.items():
                z.writestr('Earth-Twin-1.0.0/' + name, content)

    def test_published_version_cannot_change(self):
        check_distribution(self.folder, self.register, '1.0.0')
        with self.assertRaisesRegex(ValueError, 'Bump'):
            check_identity('1.0.0', manifest({'index.html': b'different'}), self.register)
        check_identity('1.1.0', b'new draft', self.register)
        with self.assertRaisesRegex(ValueError, 'Register'):
            check_distribution(self.folder, self.register, '1.1.0')

    def test_unlisted_and_modified_members(self):
        for changed in [{'index.html': b'different'}, {**self.payload, 'extra': b'unlisted'}]:
            self.write(changed)
            with self.assertRaisesRegex(ValueError, 'Files differ'):
                check_archive(self.path, '1.0.0', self.register)

    def test_recompression_preserves_contents_only(self):
        self.write(self.payload, ZIP_DEFLATED)
        with self.assertRaisesRegex(ValueError, 'contents match but ZIP bytes differ'):
            check_archive(self.path, '1.0.0', self.register)


if __name__ == '__main__':
    unittest.main()
