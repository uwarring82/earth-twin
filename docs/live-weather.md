# The entrance cloud layer

Earth Twin uses the same [EUMETSAT Geostationary Ring 10.8 µm infrared composite](https://view.eumetsat.int/productviewer/productDetails/mumi%3Aworldcloudmap_ir108)
as [Earth Phases](https://github.com/uwarring82/earth-phases/blob/7f38f25037d149b95012e8ecac6f89cb37383838/docs/live-clouds.mjs).
The entrance shows the nominal UTC of the composite. Individual scans can have
different observation times. Sunlight follows the current device UTC independently.
The [March 2026 MODIS product](clouds.md) is a separate monthly field.
Neither source supplies a cloud height for the zoom transition.

## Selection and refresh

1. While the entrance is visible and satellite clouds are enabled, check the
   [layer catalogue](https://view.eumetsat.int/geoserver/mumi/worldcloudmap_ir108/ows?service=WMS&request=GetCapabilities&version=1.3.0)
   on entry, on return and every 15 minutes. Requests omit credentials and referrers.
2. Use the named layer's explicit UTC default. Refuse future times, images older
   than six hours and regressions behind a usable image. Reuse an unchanged map.
   The service advertises three-hour intervals. No interpolation or prediction
   fills the time between images.
3. Request that UTC by WMS 1.3.0 GetMap. The transparent PNG spans the world in
   EPSG:4326, with latitude first in the bounding box (-90, -180, 90, 180).
   Its 2048 × 1024 display samples run east and south from the northwest.
   The sampling interval does not establish sensor resolution.
4. Discard empty, undecodable or incorrectly sized responses. A refresh has a
   40-second deadline. Leaving the view aborts the request. Late results cannot
   replace a newer image. Recheck age on completion and each clock tick. On
   failure, the last image remains eligible only within its original six hours.
   With no eligible image, the live feed returns no pixels.

## Reading the image

The [display conversion](../src/live-weather.js) follows Earth Phases. For
latitude φ the lower brightness threshold is 78 + 73 sin² φ. Normalize the
rendered red channel from that threshold to 225 and clamp to [0, 1] to get
*t*. Multiply the source alpha by *t*² (3 − 2*t*) and round to one byte.
This suppresses some cold terrain at high latitudes. Other cold surfaces can
still look cloudy, and warm low clouds can disappear. A transparent polar gap
provides no evidence of clear skies. The resulting opacity has no calibration
as temperature, cloud fraction, optical depth or altitude.

A view using this layer contains modified EUMETSAT data for the year of the
composite. The browser requests the imagery directly. The repository and build
contain no EUMETSAT composites. The Earth Phases software credit and MIT notice
appear in [the entrance details](../src/entrance.html).

## Verification

Run `node --test tests/live-weather.test.cjs` offline to check the request,
display conversion, time limits, failed refreshes, suspension, deadline and
stale response handling. A live smoke check on 19 December 2026 retrieved the
09:00 UTC default and decoded a 2048 × 1024 infrared PNG. Availability and the
default time can change independently of the build.
