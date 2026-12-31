# Earth Twin release history

## 0.13.0 · Telescope view from a fixed observer · 31 December 2026

[Earth-Twin-0.13.0.zip](https://uwarring82.github.io/earth-twin/Earth-Twin-0.13.0.zip)
adds the [telescope module](scope.md). Another page can load the live
surface, hold the observer fixed, roll the picture and magnify a window
inside the disc. Earth Phases is the first host. The entrance, the
research inputs and the studies remain as in the
[0.12.0 snapshot](https://github.com/uwarring82/earth-twin/tree/60841ae4c53a0e2650bb437535d9be0c5ec8713f).

## 0.12.0 · Seafloor relief and labelled depth contours · 31 December 2026

[Earth-Twin-0.12.0.zip](https://uwarring82.github.io/earth-twin/Earth-Twin-0.12.0.zip)
adds [seafloor shading and signed isobaths](ocean-relief.md) to the live globe.
Depth grids load on demand from NOAA NCEI and EMODnet Bathymetry.
The archive includes the readers and offline tests. The live grids stay
with their providers. The research inputs and the Skyline comparison
remain as in the [0.11.1 snapshot](https://github.com/uwarring82/earth-twin/tree/5fba6ff2a24ae0c3aa6b1dda3c7d7add783a36ae).

## 0.11.1 · Terrain transfer measurements · 30 December 2026

[Earth-Twin-0.11.1.zip](https://uwarring82.github.io/earth-twin/Earth-Twin-0.11.1.zip)
corrects the [example transfer sizes](terrain-streaming.md). The first
Freiburg total in 0.11.0 counted only three of six response bodies
because some responses lacked a length header. The six WebPs total
590,660 bytes. The language layout check now starts a fresh control
visibility interval for each measurement. The globe, terrain index and
research data are unchanged. The workflow retains the original
[0.11.0 snapshot](https://github.com/uwarring82/earth-twin/tree/b5ee951719e5f9f144294abcb09d80da2f2fee68).

## 0.11.0 · Terrain on demand and labelled contours · 30 December 2026

[Earth-Twin-0.11.0.zip](https://uwarring82.github.io/earth-twin/Earth-Twin-0.11.0.zip)
includes the [terrain coverage index and contour renderer](terrain-streaming.md).
The remote elevation tiles require a connection. The workflow retains the
[0.10.0 Ibiza snapshot](https://github.com/uwarring82/earth-twin/tree/5da39c8355d34c81d53f88c69d1c4af492444727)
and all previous research packages.

## 0.10.0 · Ibiza at 10 m · 30 December 2026

[Earth-Twin-0.10.0.zip](https://uwarring82.github.io/earth-twin/Earth-Twin-0.10.0.zip)
includes four islands of Spanish terrain, the [comparison with Skyline](ibiza.md)
and an independent zoom fade for night lights. The globe reaches 3,072×.
The workflow rebuilds the [0.9.0 snapshot](https://github.com/uwarring82/earth-twin/tree/eeb56a54718774b84a90ff59e8fbf84bfa1f2bc4)
alongside all earlier public packages.

## 0.9.0 · Regional relief · 30 December 2026

[Earth-Twin-0.9.0.zip](https://uwarring82.github.io/earth-twin/Earth-Twin-0.9.0.zip)
adds local terrain shading, a centre scale and direct links to close-ups
on the [entrance globe](entrance.md). The optional online tiles and land
outlines are separate from the archived [research data](../data/catalogue.json).
The [publication workflow](../.github/workflows/check.yml) retains the
[0.8.0 snapshot](https://github.com/uwarring82/earth-twin/tree/158582e7c4e41b843ad7cf3d6fc298f0a24a03b7).

## 0.8.0 · Point Nemo · 23 December 2026

Use [Earth-Twin-0.8.0.zip](https://uwarring82.github.io/earth-twin/Earth-Twin-0.8.0.zip)
for the Point Nemo release. The [deployment revision](https://uwarring82.github.io/earth-twin/revision.txt)
identifies the source commit. The [published checksums](https://uwarring82.github.io/earth-twin/SHA256SUMS)
identify the exact files served with that revision. Keep both records with
the download. The [website and offline copies](hosted.md) use the same evidence.

## 0.7.0 · Live globe · 19 December 2026

The canonical [Earth-Twin-0.7.0.zip](https://uwarring82.github.io/earth-twin/Earth-Twin-0.7.0.zip)
comes from the first revision with the [19 December citation](https://github.com/uwarring82/earth-twin/blob/4163cecbb1636642b85232df7ceb96576dffe9a6/README.md)
and [matching catalogue](https://github.com/uwarring82/earth-twin/blob/4163cecbb1636642b85232df7ceb96576dffe9a6/data/catalogue.json).
The [publication workflow](../.github/workflows/check.yml) pins this revision
and checks its ZIP digest alongside the earlier releases.

Two later revisions reused the filename. The commit links identify the source
trees for all three builds. Only the first is distributed as 0.7.0.

| Source revision | Contents | Rebuilt ZIP bytes | Rebuilt ZIP SHA-256 |
| --- | --- | ---: | --- |
| [4163cec](https://github.com/uwarring82/earth-twin/tree/4163cecbb1636642b85232df7ceb96576dffe9a6) | Original 19 December snapshot | 9,036,711 | `62f078c6524e6b1f46c693120de8f8850e9c651a361ba348eaf7c377038b5943` |
| [8997e03](https://github.com/uwarring82/earth-twin/tree/8997e03684fbc1b63620e15188e59d453bae4833) | Main before the Point Nemo merge | 9,062,157 | `fd2e302f389ef53f7a544a462d4edf9c7077a7360267ce89046ea8476af560b9` |
| [886f99c](https://github.com/uwarring82/earth-twin/tree/886f99c31b6cf67a42c10875acda85ef9acd90b4) | Point Nemo merge under the old filename | 10,650,029 | `c2c0fe31d35ab623433e2a8dbd8f5fe751cef3d1d6c0e7fc73721991c313d9eb` |

The table reports local builds from 23 December 2026 using each revision’s
`python3 scripts/release.py`, Python 3.12.16 and zlib 1.4. The last ZIP digest
also matched the public download examined that day. The smaller archives
reported in [issue #5](https://github.com/uwarring82/earth-twin/issues/5#issuecomment-8007761160)
were independent local builds.

### How compression affects the checksum

For each revision, the two builds have identical inner `SHA256SUMS` digests.
Every listed file in the local archive matched its checksum and the source
build. The three distinct manifests confirm that three different sets of
files once shared the same version.

| Revision | Files listed | SHA-256 of the inner `SHA256SUMS` | zlib-ng ZIP bytes | ZIP SHA-256 prefix |
| --- | ---: | --- | ---: | --- |
| `4163cec` | 254 | `d9f7da7431a36b637ee2876fc55b4ef03f8f98a1d3b2008be9ece0df0ce2cdb4` | 8,995,435 | `a679c6dd` |
| `8997e03` | 263 | `799e05d180b55847d3fa1d61db0987f714652ab5b475eb65fc5f22343c57b61d` | 9,020,090 | `472979e7` |
| `886f99c` | 294 | `d242905153d2caea34cf3acefc22e141d4ead5a1e31cb3636a23a871f4d141bf` | 10,617,222 | `656527de` |

Changing only the DEFLATE implementation from zlib 1.4 to zlib-ng 2.3.3
reproduced all three sizes and hash prefixes from the review. The test
kept Python, ZIP metadata, member order, file contents and compression
level 9 fixed. This explains the different ZIP digests for a given revision.

To identify an older copy, record its full ZIP digest and compare the
extracted files against the archive’s own `SHA256SUMS`. Compare that manifest
with a clean rebuild from the corresponding commit to check for differences
in the contents. Cite the source commit alongside the version and ZIP digest.

## Release checks

The repository keeps `release-digests.json` outside the ZIP so the package
does not have to contain its own checksum. Each version records the SHA-256
of the inner `SHA256SUMS` and the SHA-256 of the entire ZIP. The first
identifies the uncompressed files. The second identifies the exact download.

Run `python3 scripts/check.py` before packaging. It computes the manifest
from the same inputs as the release builder, including a freshly rendered
standalone page. A changed file under a published version fails the check.
An extracted package verifies itself against its own `SHA256SUMS`.

For a new release, advance the version and citation date, retain the previous
package from its original commit and build the candidate with
`python3 scripts/release.py`. Add the two new digests to the register.
Leave existing entries unchanged. With all releases in `dist/`, run
`python3 scripts/check_release.py`. Before deployment CI checks the manifest,
every archived file and the ZIP digest of every version. If only compressed
bytes differ, reproduce the original compressor settings before publishing.
