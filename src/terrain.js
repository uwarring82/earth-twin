// Fixed 0.5° NOAA ETOPO1 derivative. Elevations are nominal sea-level metres.
// Numerical queries use the supplied grid. Bilinear smoothing is display-only.
(function () {
  'use strict';
  function create(dataset) {
    const W = 720, H = 360;
    if (dataset?.id !== 'etopo1-oce-30m' || dataset.width !== W || dataset.height !== H ||
        dataset.west_centre_deg !== -179.75 || dataset.north_centre_deg !== 89.75 ||
        dataset.step_deg !== 0.5 || dataset.units !== 'm' ||
        dataset.encoding !== 'base64 int16 little-endian, row-major from northwest' ||
        typeof dataset.values !== 'string' || dataset.values.length !== W * H * 8 / 3) {
      throw new RangeError('Unexpected ETOPO1 grid description');
    }
    const bytes = atob(dataset.values);
    if (bytes.length !== W * H * 2) throw new RangeError('Truncated ETOPO1 grid');
    const z = new Int16Array(W * H);
    for (let k = 0; k < z.length; k++) {
      z[k] = bytes.charCodeAt(2 * k) | (bytes.charCodeAt(2 * k + 1) << 8);
      if (z[k] < -10471 || z[k] > 6147) throw new RangeError('Invalid ETOPO1 height');
    }

    // Exact poles have no unique longitude. The source provides no polar node.
    function valid(lat, lon) {
      return Number.isFinite(lat) && Number.isFinite(lon) &&
        Math.abs(lat) < 90 && Math.abs(lon) <= 180;
    }
    // Ties select the eastern and southern cell. Both seam labels select column 0.
    function address(lat, lon) {
      const row = Math.min(H - 1, Math.floor((90 - lat) * 2));
      const col = lon === 180 ? 0 : Math.min(W - 1, Math.floor((lon + 180) * 2));
      return row * W + col;
    }
    function sample(lat, lon) {
      return valid(lat, lon) ? z[address(lat, lon)] : null;
    }
    function cell(lat, lon) {
      if (!valid(lat, lon)) return null;
      const k = address(lat, lon);
      return { lat: 89.75 - Math.floor(k / W) / 2, lon: -179.75 + (k % W) / 2, height: z[k] };
    }
    function smooth(lat, lon) {
      if (!valid(lat, lon)) return null;
      const x = (lon + 179.75) * 2, y = Math.max(0, Math.min(H - 1, (89.75 - lat) * 2));
      const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
      const left = i < 0 ? W - 1 : i, right = left === W - 1 ? 0 : left + 1;
      const a = j * W, b = Math.min(j + 1, H - 1) * W;
      return (1 - fy) * ((1 - fx) * z[a + left] + fx * z[a + right]) +
        fy * ((1 - fx) * z[b + left] + fx * z[b + right]);
    }
    return Object.freeze({ sample, cell, smooth });
  }
  globalThis.Terrain = Object.freeze({ create });
  if (typeof module !== 'undefined') module.exports = globalThis.Terrain;
})();
