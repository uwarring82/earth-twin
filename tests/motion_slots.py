"""Offline checks for the archive split using constructed object names only."""
import datetime as dt
from pathlib import Path
import sys
import unittest
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from motion_acquire import SLOTS, select_key, validate_clock


class Slots(unittest.TestCase):
    def test_acquisition_windows(self):
        for month in range(1,13):
            prefixes = set()
            for phase in ('inputs','targets'):
                for hour,minute in SLOTS[phase]:
                    s=dt.datetime(2024,month,15,hour,minute,tzinfo=dt.timezone.utc)
                    prefix=f'ABI-L2-ACMC/{s:%Y/%j/%H}/OR_ABI-L2-ACMC-M6_G16_s{s:%Y%j%H}{minute//10}'
                    self.assertNotIn(prefix,prefixes)
                    prefixes.add(prefix)
                    valid=prefix+'1173_e'+s.strftime('%Y%j%H')+str(minute//10)+'3546_c20240010000000.nc'
                    def listing(url):
                        self.assertTrue(url.endswith('prefix='+prefix))
                        keys=[valid.replace('1173_e','5000_e'),valid.replace('1173_e','4599_e'),valid]
                        return '<List><IsTruncated>false</IsTruncated>'+''.join('<Key>'+k+'</Key>' for k in keys)+'</List>'
                    self.assertEqual(select_key(s,listing,'/'),valid)
                    start=(s+dt.timedelta(seconds=77.3)).strftime('%Y-%m-%dT%H:%M:%S.%fZ')
                    end=(s+dt.timedelta(seconds=234.6)).strftime('%Y-%m-%dT%H:%M:%S.%fZ')
                    validate_clock(s,valid,start,end)
                    with self.assertRaises(ValueError):
                        validate_clock(s,valid,start.replace('17.3','17.4'),end)
                    with self.assertRaises(ValueError):
                        select_key(s,lambda u:listing(u).replace('false','true'),'/')
                    with self.assertRaises(ValueError):
                        select_key(s,lambda u:'<List><IsTruncated>false</IsTruncated></List>','/')


if __name__=='__main__':
    unittest.main()
