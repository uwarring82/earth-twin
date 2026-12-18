"""Repack the reviewed NOAA ETOPO1 samples from the pinned oce data object.

Usage: python3 scripts/terrain-import.py /path/to/topoWorld.rda > terrain.json
This reads data fields in one known R XDR stream. No R code is executed.
"""
import base64
import bz2
from hashlib import sha256
import json
from pathlib import Path
import struct
import sys

REV = "927a1bbdbd9e13ddaf07c920cae6bc4a8452e5e1"
SHA = "0b0d6f88551194d32718cafdec1a2e491f46f6342fe741331cf673919c8f7f39"
GRID_SHA = "3b786a51ce6b863eaa410059fe4eb1d93a8f4bd2dfd7f20ddbd0924949e7b45e"
W, H = 720, 360


def verify(condition, detail):
    if not condition:
        raise ValueError(detail)


def extract(raw):
    verify(sha256(raw).hexdigest() == SHA, "Unreviewed source bytes")
    x = bz2.decompress(raw)
    verify(x.startswith(b"RDX2\nX\n") and x[35:44] == b"topoWorld", "Object header")
    # REALSXP vectors then INTSXP matrix with attributes in this specific file.
    verify(struct.unpack_from(">2I", x, 812) == (14, W), "Longitude length")
    verify(struct.unpack_from(">2I", x, 6580) == (14, H), "Latitude length")
    verify(struct.unpack_from(">2I", x, 9468) == (525, W*H), "Matrix size")
    verify(struct.unpack_from(">3s4I", x, 1046292) == (b"dim", 13, 2, W, H), "Dimensions")
    lon = struct.unpack_from(">720d", x, 820)
    lat = struct.unpack_from(">360d", x, 6588)
    verify(all(value == -179.75 + i/2 for i, value in enumerate(lon)), "Longitude registration")
    verify(all(value == -89.75 + j/2 for j, value in enumerate(lat)), "Latitude registration")
    # R matrix [longitude, latitude] is column major with south row first.
    z = struct.unpack_from(">259200i", x, 9476)
    verify((min(z), max(z)) == (-10471, 6147), "Elevation range")
    grid = b"".join(struct.pack("<720h", *z[j*W:(j+1)*W]) for j in reversed(range(H)))
    verify(sha256(grid).hexdigest() == GRID_SHA, "Unexpected grid")
    return {
        "id": "etopo1-oce-30m",
        "title": "Global relief, NOAA ETOPO1 via oce topoWorld, 30 arc minutes",
        "provider": "NOAA NCEI, Amante and Eakins (2009)",
        "source": "https://doi.org/10.7289/V5C8276M",
        "technical_report": "https://www.ngdc.noaa.gov/mgg/global/relief/ETOPO1/docs/ETOPO1.pdf",
        "rights": "Public domain NOAA ETOPO1 elevations. Credit NOAA NCEI.",
        "rights_url": "https://www.ngdc.noaa.gov/mgg/global/dem_faq.html",
        "source_status": "Superseded by ETOPO 2022",
        "evidence_class": "compiled relief model",
        "source_inputs": "Includes SRTM radar, survey soundings and satellite altimetry. Individual cell contributions unavailable.",
        "observation_time": None,
        "retrieved_utc_date": "2026-12-18",
        "mirror": f"https://raw.githubusercontent.com/dankelley/oce/{REV}/data/topoWorld.rda",
        "mirror_sha256": SHA,
        "mirror_git_blob_sha1": "627ba68e457e293e336473b6e87259951b9ac392",
        "mirror_method": f"https://github.com/dankelley/oce/blob/{REV}/create_data/topoWorld/create_topoWorld.R",
        "mirror_processing_year": 2019,
        "transformation": "scripts/terrain-import.py extracts signed integer heights from the pinned object, reverses latitude rows and packs int16. No height rescaling.",
        "width": W, "height": H,
        "horizontal": "WGS 84 geographic, cell centres, north and east positive",
        "vertical": "Nominal sea level, positive up. Original vertical datums vary.",
        "units": "m",
        "west_centre_deg": -179.75, "north_centre_deg": 89.75,
        "step_deg": 0.5,
        "min_m": min(z), "max_m": max(z),
        "limitations": "Coarse static grid. Upstream resampling, polar variant and cell uncertainties unresolved. Unsuitable for point surveys, shoreline classification, flood prediction or navigation.",
        "encoding": "base64 int16 little-endian, row-major from northwest",
        "grid_sha256": GRID_SHA,
        "values": base64.b64encode(grid).decode("ascii")
    }


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    print(json.dumps(extract(Path(sys.argv[1]).read_bytes()), indent=2))
