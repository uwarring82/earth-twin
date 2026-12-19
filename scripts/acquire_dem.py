"""Reproduce the San Luis Valley SRTM sample. Requires only Python 3.10+.

With no argument download the published ESA STEP mirror. Pass a local .zip
to repeat extraction from disk. Refuse to replace an existing, different
snapshot. Date below identifies this snapshot, not the radar survey epoch.
"""
import base64
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import struct
import sys
import time
from urllib.request import urlopen
from zipfile import ZipFile

NAME = "N37W106"
URL = f"https://step.esa.int/auxdata/dem/SRTMGL1/{NAME}.SRTMGL1.hgt.zip"
ZIP_SIZE = 10684460  # ESA directory entry
DEST = Path(__file__).resolve().parents[1] / "data" / "dem.json"
EDGE = 3601
ROW, COL, STEP = 360, 72, 6
HEIGHT, WIDTH = 265, 397
VOID = -32768


def download():
    for attempt in range(3):
        try:
            with urlopen(URL, timeout=60) as response:
                return response.read(ZIP_SIZE + 1)
        except OSError:
            if attempt == 2:
                raise
            time.sleep(2**attempt)


def extract(raw):
    if len(raw) != ZIP_SIZE:
        raise ValueError("Unexpected N37W106 archive size")
    with ZipFile(BytesIO(raw)) as archive:
        members = [x for x in archive.infolist() if x.filename == NAME + ".hgt"]
        if len(members) != 1 or members[0].file_size != EDGE * EDGE * 2:
            raise ValueError("Expected a single 3601 by 3601 N37W106.hgt")
        data = archive.read(members[0])  # checks ZIP CRC
    # SRTM HGT rows start at the northern boundary and include both endpoints.
    sample = struct.Struct(">h").unpack_from
    z = [sample(data, 2 * ((ROW + y * STEP) * EDGE + COL + x * STEP))[0]
         for y in range(HEIGHT) for x in range(WIDTH)]
    valid = [v for v in z if v != VOID]
    if not valid or min(valid) < 1900 or max(valid) > 4500:
        raise ValueError("Check byte order or tile selection")
    grid = struct.pack(f"<{len(z)}h", *z)
    return {
        "id": "srtmgl1-n37w106-6s",
        "title": "San Luis Valley and Sangre de Cristo Range",
        "provider": "NASA SRTMGL1 via ESA STEP",
        "source": "https://doi.org/10.5067/MEaSUREs/SRTM/SRTMGL1.003",
        "mirror": URL,
        "mirror_sha256": sha256(raw).hexdigest(),
        "tile_sha256": sha256(data).hexdigest(),
        "snapshot_date": "2026-12-19",
        "mission_epoch": "2000-02",
        "limitations": "Radar surface with possible ancillary infill. No per-post source mask, survey uncertainty or exact dates in this copy. The mirror name identifies the product, not an independently verified release.",
        "horizontal": "WGS 84",
        "vertical": "EGM96",
        "units": "m",
        "width": WIDTH, "height": HEIGHT,
        "north": 38 - ROW / 3600, "west": -106 + COL / 3600,
        "stepArcsec": STEP,
        "nodata": VOID, "missing": len(z) - len(valid),
        "min": min(valid), "max": max(valid),
        "sampling": "Every sixth post in both axes from a one arcsecond grid. Origin is the northwest post.",
        "encoding": "base64 int16 little-endian, row-major from northwest",
        "grid_sha256": sha256(grid).hexdigest(),
        "values": base64.b64encode(grid).decode("ascii")
    }


if __name__ == "__main__":
    if len(sys.argv) > 2:
        raise SystemExit(__doc__)
    result = extract(Path(sys.argv[1]).read_bytes() if len(sys.argv) == 2 else download())
    encoded = (json.dumps(result, indent=2) + "\n").encode()
    if DEST.exists() and DEST.read_bytes() != encoded:
        raise SystemExit("Snapshot has changed. Inspect before accepting new data.")
    DEST.write_bytes(encoded)
    print(DEST.name, sha256(encoded).hexdigest(), result["min"], result["max"], result["missing"])
