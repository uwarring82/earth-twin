# Earth Twin release history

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

These are measurements from local rebuilds on 23 December 2026 with each
revision’s own `python3 scripts/release.py`. The last digest also matched
the public download examined that day. [Issue #5](https://github.com/uwarring82/earth-twin/issues/5)
reports different ZIPs for `8997e03` (9,020,090 bytes, digest beginning
`472979e7`) and `886f99c` (10,617,222 bytes, `656527de`).
Different zlib versions can change the compressed bytes. The cause of these
particular differences is unresolved.

To identify an older copy, record its full ZIP digest and compare the
extracted files against the archive’s own `SHA256SUMS`. Compare that manifest
with a clean rebuild from the corresponding commit to check for differences
in the contents. Cite the source commit alongside the version and ZIP digest.
