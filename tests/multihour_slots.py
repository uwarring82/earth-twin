"""ET-CM-6 acquisition checks. All scenes and listings are synthetic."""
from contextlib import redirect_stderr, redirect_stdout
from datetime import datetime, timezone
from hashlib import sha256
from io import StringIO
import json
from pathlib import Path
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import motion_acquire
import multihour_acquire as reader


class RepeatSlots(unittest.TestCase):
    def setUp(self):
        work = tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.root = Path(work.name)
        anchor = b'{"product":"mock","doi":"mock","width":1,"sourceProjection":{},"sourceFlags":{},"codes":{}}'
        (self.root / 'sky.json').write_bytes(anchor)
        self.folder = self.root / 'multihour'
        self.folder.mkdir()
        self.manifest = self.folder / 'manifest.json'
        self.manifest.write_bytes(b'{"synthetic":true}\n')
        self.digest = sha256(self.manifest.read_bytes()).hexdigest()
        self.seal = ['--sealed', '--manifest-sha256', self.digest]
        self.slots = []

        def observe(slot, ref, abi):
            self.slots.append(slot)
            return {'nominal': slot.strftime('%H:%M'), 'mask': '0' * 22528}

        self.observe = observe
        fake = SimpleNamespace(GRID={'width': 1})
        for mock in (patch.object(reader, 'DATA', self.root),
                     patch.object(reader, 'ANCHOR', sha256(anchor).hexdigest()),
                     patch.dict(sys.modules, {'acquire_clouds': fake}),
                     patch.object(reader, 'acquire', observe)):
            mock.start()
            self.addCleanup(mock.stop)

    def call(self, args):
        with redirect_stderr(StringIO()), redirect_stdout(StringIO()):
            reader.main(args)
        return [json.loads((self.folder / f'{args[0]}-{args[1]}-{half}.json').read_bytes())
                for half in (1, 2)]

    def test_calendar_and_disjoint_listing_prefixes(self):
        dates = [f'2024-{month:02}-{day:02}' for month in range(1, 13) for day in (3, 10, 17, 24)]
        prefixes = set()
        for hour in ('04', '10', '16', '22'):
            early = [f'{int(hour)-1:02}:30', hour + ':00']
            late = [hour + ':30', f'{int(hour)+1:02}:00']
            for args, hours in [(['inputs', hour], early), (['targets', hour] + self.seal, late)]:
                self.slots.clear()
                for half, obj in enumerate(self.call(args), 1):
                    self.assertEqual((obj['id'], obj['hour'], obj['half']),
                                     ('et-cm6-' + args[0], int(hour), half))
                    self.assertEqual(obj['exclusions'], [])
                    self.assertEqual([d['date'] for d in obj['days']], dates[24*half-24:24*half])
                self.assertEqual(self.slots, [datetime.fromisoformat(d + 'T' + h).replace(tzinfo=timezone.utc)
                                              for d in dates for h in hours])
                for s in self.slots:
                    prefix = f'ABI-L2-ACMC/{s:%Y/%j/%H}/OR_ABI-L2-ACMC-M6_G16_s{s:%Y%j%H}{s.minute//10}'
                    self.assertNotIn(prefix, prefixes)
                    prefixes.add(prefix)
                    first = prefix + '0000_e20240010000000_c20240010000000.nc'

                    def listing(url):
                        self.assertTrue(url.endswith('prefix=' + prefix))
                        keys = [first.replace('0000_e', n + '_e') for n in ('5000', '4599', '0000')]
                        return '<List><IsTruncated>false</IsTruncated>' + ''.join(
                            '<Key>' + k + '</Key>' for k in keys) + '</List>'
                    self.assertEqual(motion_acquire.select_key(s, listing, '/'), first)
                with self.assertRaises(SystemExit):
                    self.call(args)
                self.assertEqual(len(self.slots), 96)
        self.assertEqual(len(prefixes), 768)

    def test_seal_hour_and_digest_checked_before_archive_access(self):
        targets = ['targets', '04']
        for args in (targets, targets + self.seal[:1], targets + self.seal[1:],
                     ['inputs', '04', '--sealed'], ['inputs', '04'] + self.seal[1:],
                     targets + self.seal[:-1] + ['bad'], ['inputs', '4'], ['inputs', '23']):
            with self.assertRaises(SystemExit):
                self.call(args)
        self.manifest.write_bytes(self.manifest.read_bytes().strip())
        with self.assertRaisesRegex(ValueError, 'digest'):
            self.call(targets + self.seal)
        self.manifest.unlink()
        with self.assertRaises(FileNotFoundError):
            self.call(targets + self.seal)
        self.assertEqual(self.slots, [])

    def test_input_phase_needs_no_manifest_and_checks_both_files_first(self):
        self.manifest.unlink()
        second = self.folder / 'inputs-16-2.json'
        second.write_bytes(b'preserved')
        with self.assertRaises(SystemExit):
            self.call(['inputs', '16'])
        self.assertEqual(self.slots, [])
        self.assertEqual(second.read_bytes(), b'preserved')
        second.unlink()
        self.folder.rmdir()
        self.call(['inputs', '16'])
        self.assertEqual(len(self.slots), 96)

    def test_first_absent_slot_only_excludes_its_own_pair(self):
        def gap(slot, ref, abi):
            frame = self.observe(slot, ref, abi)
            if slot.month == 1 and (slot.day == 3 or (slot.day == 10 and slot.hour == 23)):
                raise ValueError(f'Missing GOES-16 CONUS Mode 6 scan for {slot}')
            return frame
        with patch.object(reader, 'acquire', gap):
            first, second = self.call(['targets', '22'] + self.seal)
        self.assertEqual([e['date'] for e in first['exclusions']], ['2024-01-03', '2024-01-10'])
        self.assertEqual(len(self.slots), 95)
        self.assertEqual(len(first['days']), 22)
        self.assertEqual(len(second['days']), 24)
        self.assertTrue(all(len(d['frames']) == 2 for d in first['days'] + second['days']))

    def test_empty_frame_preserved_but_one_valid_cell_retained(self):
        for args, hours in [(['inputs', '16'], ('15:30', '16:00')),
                            (['targets', '16'] + self.seal, ('16:30', '17:00'))]:
            self.slots.clear()
            empty = []

            def gap(slot, ref, abi):
                frame = self.observe(slot, ref, abi)
                if slot.month == 2:
                    if slot.day == 3 or (slot.day == 10 and frame['nominal'] == hours[1]):
                        frame.update(mask='9' * 22528, missing=22528, cloudy=0,
                                     dqfCounts={'1': 22528}, url='synthetic')
                        empty.append((slot, frame))
                    elif slot.day == 17:
                        frame.update(mask='9' * 22527 + '1', missing=22527, cloudy=1)
                return frame

            with patch.object(reader, 'acquire', gap):
                first, second = self.call(args)
            self.assertEqual(len(self.slots), 95)
            self.assertEqual([frame['nominal'] for _, frame in empty], list(hours))
            self.assertEqual(first['exclusions'], [
                dict(date=slot.date().isoformat(),
                     reason=f'Empty GOES-16 CONUS Mode 6 scan for {slot}', frame=frame)
                for slot, frame in empty])
            self.assertEqual(len(first['days']), 22)
            self.assertEqual(len(second['days']), 24)
            partial = next(d for d in first['days'] if d['date'] == '2024-02-17')
            self.assertEqual([f['missing'] for f in partial['frames']], [22527, 22527])

    def test_second_half_failure_does_not_emit_either_file(self):
        for exc in (ValueError('Incomplete listing'), OSError('Transport'), ValueError('Projection')):
            def fail(slot, ref, abi):
                if slot.month == 7:
                    raise exc
                return self.observe(slot, ref, abi)
            with patch.object(reader, 'acquire', fail), self.assertRaises(type(exc)):
                self.call(['inputs', '10'])
            self.assertEqual(list(self.folder.glob('inputs-*')), [])
        (self.root / 'sky.json').write_bytes(b'changed')
        self.slots.clear()
        with self.assertRaisesRegex(ValueError, 'anchor'):
            self.call(['inputs', '10'])
        self.assertEqual(self.slots, [])


if __name__ == '__main__':
    unittest.main()
