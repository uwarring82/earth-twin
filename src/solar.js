// Parallel-ray, unrefracted solar centre. Equations and error study in docs/solar.md.
(function () {
  'use strict';
  const RAD = Math.PI / 180;
  const DAY = 86400000;
  const START = Date.UTC(2000, 0, 1);
  const STOP = Date.UTC(2031, 0, 1);
  const mod360 = x => ((x % 360) + 360) % 360;

  function at(utcMs) {
    if (!Number.isFinite(utcMs) || utcMs < START || utcMs >= STOP) {
      throw new RangeError('Expected Unix milliseconds in 2000–2030 UTC');
    }
    const d = (utcMs - START) / DAY - 0.5; // Days from JD 2451545.0, UTC as UT1.

    // USNO low-order orbital solution, referred to the mean equinox of date.
    const anomaly = (357.529 + 0.98560028 * d) * RAD;
    const meanLon = 280.459 + 0.98564736 * d;
    const ecliptic = (meanLon + 1.915 * Math.sin(anomaly)
      + 0.020 * Math.sin(2 * anomaly)) * RAD;
    const tilt = (23.439 - 0.00000036 * d) * RAD;
    const ra = Math.atan2(Math.cos(tilt) * Math.sin(ecliptic), Math.cos(ecliptic)) / RAD;
    const dec = Math.asin(Math.sin(tilt) * Math.sin(ecliptic)) / RAD;

    // Mean Greenwich sidereal angle. One continuous expression avoids midnight seams.
    const gmst = 15 * (18.697375 + 24.065709824279 * d);
    return { lat: dec, lon: mod360(ra - gmst + 180) - 180 };
  }

  function checkPoint(lat, lon) {
    if (!Number.isFinite(lat) || Math.abs(lat) > 90 ||
        !Number.isFinite(lon) || Math.abs(lon) > 180) {
      throw new RangeError('Expected latitude within ±90° and longitude within ±180°');
    }
  }

  function local(sun, lat, lon) {
    checkPoint(sun?.lat, sun?.lon);
    checkPoint(lat, lon);
    const phi = lat * RAD;
    const dec = sun.lat * RAD;
    const hour = (lon - sun.lon) * RAD; // West-positive solar hour angle.
    const x = Math.cos(dec) * Math.cos(hour);
    const z = Math.sin(dec);
    const east = -Math.cos(dec) * Math.sin(hour);
    const north = z * Math.cos(phi) - x * Math.sin(phi);
    const up = z * Math.sin(phi) + x * Math.cos(phi);
    const horizontal = Math.hypot(east, north);
    const alt = Math.atan2(up, horizontal) / RAD;
    const az = horizontal < 1e-12 || Math.abs(lat) === 90
      ? null : mod360(Math.atan2(east, north) / RAD);
    return { alt, az };
  }

  const api = Object.freeze({ at, local });
  globalThis.Solar = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
