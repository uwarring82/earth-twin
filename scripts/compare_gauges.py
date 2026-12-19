"""Compare complete station responses and derived records, apart from acquisition time."""
import json
import sys
from pathlib import Path


def normalized(path):
    payload = json.loads(Path(path).read_bytes())
    for item in payload['stations'] + payload['excluded'] + [payload['comparison']]:
        item.pop('retrieved')
    return payload


if __name__ == '__main__':
    if normalized(sys.argv[1]) != normalized(sys.argv[2]):
        raise SystemExit('NOAA content differs from frozen record. Inspect changes separately.')
    print('All NOAA responses and derived observations match, excluding acquisition time.')
