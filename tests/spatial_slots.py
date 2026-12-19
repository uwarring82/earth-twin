"""ET-CM-3 calendar, gap and seal checks using synthetic objects only."""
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
import spatial_acquire as reader


class SpatialSlots(unittest.TestCase):
    def setUp(self):
        work = tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.root = Path(work.name)
        anchor = b'{"product":"mock","doi":"mock","width":1,"sourceProjection":{},"sourceFlags":{},"codes":{}}'
        (self.root / 'sky.json').write_bytes(anchor)
        self.forecast = self.root / 'spatial-predictions.json'
        self.forecast.write_bytes(b'{"synthetic":true}\n')
        self.digest = sha256(self.forecast.read_bytes()).hexdigest()
        self.targets = ['targets', '--sealed', '--predictions-sha256', self.digest]
        self.slots = []

        def observe(slot, ref, abi):
            self.slots.append(slot)
            return {'nominal': slot.strftime('%H:%M')}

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
        return json.loads((self.root / f'spatial-{args[0]}.json').read_bytes())

    def test_calendar_and_disjoint_listing_prefixes(self):
        dates = [f'2023-{month:02}-{day}' for month in range(1, 13) for day in ('05', '20')]
        prefixes = set()
        for args, hours in [(['inputs'], ['15:30', '16:00']), (self.targets, ['16:30', '17:00'])]:
            self.slots.clear()
            result = self.call(args)
            self.assertEqual(result['id'], 'et-cm3-' + args[0])
            self.assertEqual(result['exclusions'], [])
            self.assertEqual([d['date'] for d in result['days']], dates)
            self.assertEqual(self.slots, [datetime.fromisoformat(d + 'T' + h).replace(tzinfo=timezone.utc)
                                          for d in dates for h in hours])
            for s in self.slots:
                prefix = f'ABI-L2-ACMC/{s:%Y/%j/%H}/OR_ABI-L2-ACMC-M6_G16_s{s:%Y%j%H}{s.minute//10}'
                self.assertNotIn(prefix, prefixes)
                prefixes.add(prefix)
                first = prefix + '0000_e20230010000000_c20230010000000.nc'

                def listing(url):
                    self.assertTrue(url.endswith('prefix=' + prefix))
                    keys = [first.replace('0000_e', n + '_e') for n in ('5000', '4599', '0000')]
                    return '<List><IsTruncated>false</IsTruncated>' + ''.join(
                        '<Key>' + k + '</Key>' for k in keys) + '</List>'
                self.assertEqual(motion_acquire.select_key(s, listing, '/'), first)
            with self.assertRaises(SystemExit):
                self.call(args)
            self.assertEqual(len(self.slots), 48)
        self.assertEqual(len(prefixes), 96)

    def test_seal_and_digest_are_both_required_before_archive_access(self):
        for args in (['targets'], ['targets', '--sealed'], ['targets', '--predictions-sha256', self.digest],
                     ['inputs', '--sealed'], ['inputs', '--predictions-sha256', self.digest],
                     self.targets[:-1] + ['bad']):
            with self.assertRaises(SystemExit):
                self.call(args)
        self.forecast.write_bytes(self.forecast.read_bytes().strip())
        with self.assertRaisesRegex(ValueError, 'digest'):
            self.call(self.targets)
        self.forecast.unlink()
        with self.assertRaises(FileNotFoundError):
            self.call(self.targets)
        self.assertEqual(self.slots, [])

    def test_gaps_stop_at_first_missing_slot_and_never_retain_half_pairs(self):
        def gap(slot, ref, abi):
            frame = self.observe(slot, ref, abi)
            if slot.month == 1 and (slot.day == 5 or slot.hour == 17):
                raise ValueError(f'Missing GOES-16 CONUS Mode 6 scan for {slot}')
            return frame
        with patch.object(reader, 'acquire', gap):
            result = self.call(self.targets)
        self.assertEqual([e['date'] for e in result['exclusions']], ['2023-01-05', '2023-01-20'])
        self.assertEqual(len(self.slots), 47)
        self.assertEqual(len(result['days']), 22)
        self.assertTrue(all(d['date'][5:7] != '01' and len(d['frames']) == 2 for d in result['days']))

    def test_operational_errors_leave_no_partition(self):
        for exc in (ValueError('Incomplete listing'), OSError('Transport'), ValueError('Projection')):
            with patch.object(reader, 'acquire', side_effect=exc), self.assertRaises(type(exc)):
                self.call(['inputs'])
            self.assertFalse((self.root / 'spatial-inputs.json').exists())


if __name__ == '__main__':
    unittest.main()
