"""Audit the local globe maps or compare with a pinned Earth Phases checkout."""
from hashlib import sha256
import argparse
import json
from pathlib import Path
import struct
import subprocess

ROOT = Path(__file__).resolve().parents[1]
META = json.loads((ROOT / "data/maps.json").read_text(encoding="utf-8"))


def audit(item, checkout):
    path = ROOT / item["path"]
    raw = path.read_bytes()
    if len(raw) != item["bytes"] or sha256(raw).hexdigest() != item["sha256"]:
        raise ValueError(f"{path.name} differs from the frozen source")
    if raw[:4] != b"RIFF" or raw[8:16] != b"WEBPVP8 " or raw[23:26] != b"\x9d\x01\x2a":
        raise ValueError("Expected a lossy WebP with a VP8 key frame")
    width, height = struct.unpack_from("<HH", raw, 26)
    if [width & 16383, height & 16383] != META["size_px"]:
        raise ValueError("Unexpected map dimensions")
    if checkout:
        ref = META["commit"] + ":" + item["source_path"]
        upstream = subprocess.check_output(["git", "-C", str(checkout), "show", ref])
        if upstream != raw:
            raise ValueError(f"{path.name} differs from upstream commit")
    print(f'{item["sha256"]}  {item["path"]}')


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--earth-phases", type=Path, help="Local copy of the source Git repository")
    args = parser.parse_args()
    relief = json.loads((ROOT / "data/live-relief.json").read_text(encoding="utf-8"))
    assert relief["size_px"] == META["size_px"]
    audit(relief, None)
    for entry in META["files"]:
        audit(entry, args.earth_phases)
