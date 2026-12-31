# The telescope module

Earth Twin publishes its live surface as one ES module,
[`scope/earth-twin-scope.mjs`](https://uwarring82.github.io/earth-twin/scope/earth-twin-scope.mjs).
Another page can show the same globe from a fixed observer, with the
picture rolled and a window magnified inside the disc. The first host is
[Earth Phases](https://uwarring82.github.io/earth-phases/live.html), which
looks at Earth from the Apollo 11 landing site.

The [entrance](entrance.md) turns the globe under a north-up camera. A
telescope cannot do that. Its observer stays where it is, so a place near
the limb stays foreshortened and the far side stays out of reach.

## Use

```js
const scope=await import('https://uwarring82.github.io/earth-twin/scope/earth-twin-scope.mjs');
if(scope.api!==1)throw Error('Unexpected Earth Twin interface');
const eye=await scope.create(document.querySelector('#disc'),{label:'Earth',onchange:show});
eye.set({observer:{lat:1.2,lon:-23.5,roll:18},sun:{lat:-23.1,lon:95.4},clouds:null});
```

`create(host,options)` resolves once the maps are decoded. It appends two
canvases that fill `host`, one for the surface and one for contours. Give
the host a size, and clip it yourself, for example to a circle.

| Option | Meaning |
|---|---|
| `radius` | Function returning the disc radius at 1× in CSS pixels. Defaults to half the shorter side of the host. |
| `onchange` | Called with the state below whenever it changes. |
| `onTap` | Called after a single tap or click on the surface. |
| `label` | Accessible name of the surface canvas. |
| `contours` | `false` hides elevation and depth contours. They appear from 64×. |
| `language` | Locale for contour labels, `en` by default. |
| `software` | `true` forces the Canvas renderer. |

| Method | Effect |
|---|---|
| `set({observer,sun,clouds,contours,language})` | Replaces any of these and redraws. Nothing is drawn before both `observer` and `sun` are set. |
| `look({zoom,x,y})` | Moves the window. |
| `zoom(factor)` | Magnifies about the centre of the window. |
| `reset()` | Returns to the whole disc. |
| `view()` | The current `{zoom,x,y}`. |
| `state()` | The last reported state. |
| `destroy()` | Stops drawing, cancels requests and removes both canvases. |

`observer` holds the latitude and east longitude of the sub-observer
point in degrees and a `roll` in degrees. A positive roll turns the
picture anticlockwise, so north at the disc centre points to
(−sin roll, cos roll) on the screen. `sun` is the subsolar point in
degrees. `clouds` is `null` or `{data,width,height}` with one opacity byte
per cell, running east and south from 90° N, 180° W. The host owns the
clock, the ephemeris and the cloud feed. The module has none of them.

The window centre `x`, `y` is measured in globe radii from the disc
centre, right and up on the screen. `zoom` runs from 1 to 3,072. The
projection is orthographic. The observer's finite distance, parallax and
refraction are not modelled.

## State

| Field | Meaning |
|---|---|
| `zoom`, `x`, `y` | The window, after the limit below. |
| `centre` | Latitude and longitude under the window centre. |
| `obliquity` | Cosine of the angle between the line of sight and the local vertical at the centre. 1 is straight down. |
| `relief` | `null` on the global map, or `{source,level,spacing,height}` for the terrain cell under the centre. `spacing` is the delivered grid in metres. |
| `sources` | Identifiers of everything on screen. Look them up in `scope.credits`. |
| `contours` | `null`, or the intervals for land and sea in metres. |
| `clouds` | Opacity applied to the cloud image, from 1 at 1.3× to 0 at 3×. |
| `loading` | `true` while finer relief is on its way. |

A host must show the credit of every identifier in `sources` while it is
on screen. `scope.credits` gives a label and a link for each.

## What the window shows

- **The eyepiece stays on the disc.** The inscribed circle of the host
  never leaves Earth. At 1× the whole disc fills it and the window cannot
  move. The corners of a square host can reach past the limb.
- **Detail follows the footprint.** The [tile plan](terrain-streaming.md)
  receives the Mercator footprint of the window, measured along its
  outline and along the limb where the limb crosses it. An oblique window
  covers more ground, so it gets a coarser level. Straight down, the level
  matches the entrance or is one coarser. Close to the limb the footprint
  outgrows every level and the global map remains.
- **Poles.** A window that holds a pole, or whose centre lies beyond
  85.05°, stays on the global map, as on the entrance.
- **Seafloor and contours** behave as on the entrance. See
  [ocean relief](ocean-relief.md). The contour labels stay upright.
- **Not included.** Geological names, the Ibiza inset, the cloud feed and
  the solar model stay with the entrance.

`obliquity` tells a reader how far to trust the detail. At 0.5 a ground
distance along the line of sight takes half as many pixels as one across
it. The stated grid spacing describes the tiles, never the picture.

## Gestures

One finger or a mouse drag moves the window. Two fingers, a double tap or
a wheel magnify about the pointed place. Plus, minus and the arrow keys
work on the focused surface. Home, 0 or Escape return to the whole disc.

At 1× the surface leaves vertical swipes and the unmodified wheel to the
page, so a host can sit in a scrolling document. Ctrl or ⌘ with the wheel
always magnifies. Once magnified, the surface takes every gesture.

## Files and requests

The module loads five files from its own folder. Each request carries the
SHA-256 that the build recorded, so a changed file stops `create` before
anything is drawn.

| File | Content |
|---|---|
| `map-day.webp`, `map-night.webp` | [Day and night maps](map.md) |
| `map-relief.webp` | [ETOPO 2022 shading](entrance.md) |
| `terrain-coverage.json` | [Mapterhorn coverage index](terrain-streaming.md) |
| `terrain.json` | [ETOPO1 half-degree grid](terrain.md), fetched at the first view of 4× or more. It only schedules the depth requests. |

From 4× the layers request terrain from Mapterhorn and Mapzen Terrain
Tiles on AWS, depths from NOAA NCEI or EMODnet Bathymetry and, near sea
level, land outlines from jsDelivr. These requests disclose the viewed
region to those hosts. They omit credentials and referrers. A host page
should say so before its visitors magnify.

## Versions

`scope.version` names the Earth Twin release that built the module.
`scope.api` is 1. It changes when a host has to change. The address above
always serves the current release, so a host should check `api`, keep its
own picture ready and fall back to it when the import fails.

## Precision

At 3,072× one pixel spans about ten metres. Absolute single-precision
coordinates would round that away, so the shader works with differences
from the window centre, which the page computes in double precision.
Longitude uses the difference of two arctangents and latitude the addition
formula of the inverse hyperbolic tangent. With no roll and no offset the
entrance keeps its original arithmetic.

## Verification

`node --test tests/live-scope.test.cjs` checks the camera, the limit, the
footprint of about 3,900 random windows against the tile plan and the
Canvas renderer under offset and roll.

After `python3 scripts/build.py --hosted`, run
`node scripts/check-scope.cjs` with Playwright and Chromium, and again
with `SOFTWARE=1`. The check loads the built module from a second page,
compares WebGL with Canvas on the whole disc and at 512× straight down and
obliquely, follows the requested tiles and exercises wheel, keys, drag,
double click and pinch. On a synthetic ridge field the two renderers
differed by less than 0.1 of 255 levels on average. A damaged file must
stop the module. Physical touch feel on a phone still needs review.
