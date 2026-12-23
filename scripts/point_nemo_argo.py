"""Reproduce the Point Nemo Argo exhibit. Requires scipy and geographiclib.

python scripts/point_nemo_argo.py D5903961_125.nc data/places/point-nemo.json > point-nemo-argo.json

The input NetCDF is pinned. If the GDAC reprocesses the float, review any
scientific changes before updating the checksum. Never merge primary and
near-surface sampling schemes, which have different parameter coverage.
"""
import argparse
from datetime import datetime, timedelta
from hashlib import sha256
import json
from math import radians, sin
from pathlib import Path

from geographiclib.geodesic import Geodesic
from scipy.io import netcdf_file

URL = "https://data-argo.ifremer.fr/dac/aoml/5903961/profiles/D5903961_125.nc"
SHA = "1125324a265d744541208e112ccfe1dddfcff8371d6991dfdf384795ce61823e"


def depth(p, lat):
    """Standard-ocean approximation, UNESCO 1983 Technical Papers 44, routine DEPTH."""
    x = sin(radians(lat)) ** 2
    g = 9.780318 * (1 + (5.2788e-3 + 2.36e-5 * x) * x) + 1.092e-6 * p
    return (((-1.82e-15 * p + 2.279e-10) * p - 2.2512e-5) * p + 9.72659) * p / g


def extract(path, place):
    if sha256(path.read_bytes()).hexdigest() != SHA:
        raise ValueError(f"Expected archived profile {URL} with SHA-256 {SHA}")
    if abs(depth(10000, 30) - 9712.653) > 0.001:
        raise ValueError("UNESCO DEPTH check value failed")
    with netcdf_file(path, "r", mmap=False) as ds:
        v = ds.variables

        def text(name):
            return v[name][0].tobytes().decode("ascii").strip()

        def timestamp(name):
            ref = datetime.strptime(v["REFERENCE_DATE_TIME"][:].tobytes().decode(), "%Y%m%d%H%M%S")
            return (ref + timedelta(seconds=round(86400 * v[name][0]))).isoformat() + "Z"

        if not text("VERTICAL_SAMPLING_SCHEME").startswith("Primary sampling:"):
            raise ValueError("Expected the first profile to contain the primary samples")
        flags = {k: text(k) for k in ("DATA_MODE", "DIRECTION", "JULD_QC", "POSITION_QC")}
        if list(flags.values()) != ["D", "A", "1", "1"]:
            raise ValueError("Expected a quality-controlled delayed-mode ascent")
        adjusted = []
        errors = {}
        for param, decimals in [("PRES", 1), ("TEMP", 3), ("PSAL", 3)]:
            k = param + "_ADJUSTED"
            if not (v[k + "_QC"][0] == b"1").all():
                raise ValueError(k + " contains samples other than QC 1")
            err = set(round(float(x), 5) for x in v[k + "_ERROR"][0])
            if len(err) != 1:
                raise ValueError(k + " does not have a single error estimate")
            errors[k + "_ERROR"] = err.pop()
            flags[k + "_QC"] = "1"
            adjusted.append([round(float(x), decimals) for x in v[k][0]])
        lat, lon = float(v["LATITUDE"][0]), float(v["LONGITUDE"][0])
        samples = [[p, t, s, round(depth(p, lat), 1)] for p, t, s in zip(*adjusted, strict=True)]
        distances = {
            pos["id"]: round(Geodesic.WGS84.Inverse(lat, lon, pos["lat"], pos["lon"])["s12"] / 1000, 2)
            for pos in json.loads(place.read_text(encoding="utf-8"))["positions"]
        }
        return {
            "wmo": int(text("PLATFORM_NUMBER")), "cycle": int(v["CYCLE_NUMBER"][0]),
            "platform": text("PLATFORM_TYPE"), "date_utc": timestamp("JULD"),
            "lat": lat, "lon": lon, "position_utc": timestamp("JULD_LOCATION"),
            "positioning": text("POSITIONING_SYSTEM"), "distance_km": distances,
            "distance_method": "WGS 84 geodesics from the float position to the two published points.",
            "scope": "A single ascending profile near Point Nemo. The position fix applies to the profile, not to every depth. The cast samples only the upper part of the water column.",
            "selection": "N_PROF index 0, primary sampling only. Excludes the separate unpumped near-surface record. All primary levels retained in order of increasing pressure. No interpolation.",
            "flags": flags, "adjusted_error": errors,
            "columns": ["pressure_dbar", "in_situ_temperature_ITS90_degC", "practical_salinity", "estimated_depth_m"],
            "precision": "Adjusted values rounded to the source file resolutions of 0.1 dbar, 0.001 °C and 0.001 practical salinity. Instrument and adjustment errors exceed the last digit.",
            "depth_method": "From pressure and latitude in a standard ocean (0 °C, salinity 35). Fofonoff and Millard (1983), UNESCO Technical Papers in Marine Science 44, DEPTH. Rounded to 0.1 m.",
            "depth_source": "https://www.jodc.go.jp/info/ioc_doc/UNESCO_tech/059832eb.pdf#page=32",
            "source": {
                "title": "Argo GDAC · US Argo float 5903961 · cycle 125",
                "url": URL, "sha256": SHA, "accessed_utc_date": "2026-12-23",
                "doi": "https://doi.org/10.17882/42182",
                "credit": "International Argo Program and contributing national programs · US Argo · Stephen Riser · NOAA AOML · Argo GDAC / Ifremer",
                "rights": "Argo data are freely available without restriction. Please credit the International Argo Program, a part of the Global Ocean Observing System, and the participating national programs.",
                "rights_url": "https://argo.ucsd.edu/data/acknowledging-argo/",
                "qc_url": "https://argo.ucsd.edu/data/how-to-use-argo-files/"
            },
            "samples": samples
        }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("profile", type=Path)
    parser.add_argument("place", type=Path)
    args = parser.parse_args()
    record = extract(args.profile, args.place)
    rows = record.pop("samples")
    print(json.dumps(record, ensure_ascii=False, indent=2)[:-2] + ',\n  "samples": [')
    print(",\n".join("    " + json.dumps(row) for row in rows))
    print("  ]\n}")
