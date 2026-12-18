"""Optional orientation check against the same archive's 720 x 360 preview."""
import argparse
import hashlib
from pathlib import Path
import subprocess

import numpy as np
from PIL import Image

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("preview", type=Path)
args = parser.parse_args()
digest = hashlib.sha256(args.preview.read_bytes()).hexdigest()
if digest != "5ff492247aa18bb3a55c96701a6ba4b328387b4b92fda318bfcc3f239a02f1f8":
    raise ValueError("Unexpected preview. See docs/clouds.md for the pinned reference.")
raw = subprocess.check_output(["node", "scripts/clouds-import.cjs", "--restore"], cwd=root)
fraction = np.loadtxt(raw.splitlines(), delimiter=",")
with Image.open(args.preview) as im:
    rgb = np.asarray(im.convert("RGB"), dtype=float)
# Comparison in the image's encoded colour space. No radiance interpretation.
lightness = rgb.reshape(180, 2, 360, 2, 3).mean(axis=(1, 3, 4))
for variant, values, reference in [
    ("north up", fraction, 0.978893),
    ("south up", fraction[::-1], 0.228959),
    ("east-west flip", fraction[:, ::-1], 0.354320),
    ("180 degree offset", np.roll(fraction, 180, axis=1), 0.326474)
]:
    use = values != 99999
    r = np.corrcoef(values[use], lightness[use])[0, 1]
    print(f"{variant}   r = {r:.6f}")
    if not abs(r - reference) < 1e-6:
        raise ValueError("Registration comparison changed")
