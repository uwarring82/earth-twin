// Fixed NASA NEO Terra MODIS monthly composite. Grid registration and
// source constraints are documented in docs/clouds.md.
(function () {
  'use strict';
  function create(dataset) {
    const w = 360, h = 180, gap = 255;
    if (dataset?.id !== 'neo-modis-cloud-2026-03' || dataset.period !== '2026-03' ||
        dataset.width !== w || dataset.height !== h || dataset.missing !== gap ||
        dataset.west_centre_deg !== -179.5 || dataset.north_centre_deg !== 89.5 ||
        dataset.step_deg !== 1 || dataset.units !== '1' ||
        dataset.encoding !== 'base64 uint8 indexing levels, row-major from northwest' ||
        !Array.isArray(dataset.levels) || dataset.levels.length !== gap ||
        dataset.levels[0] !== 0 || dataset.levels[gap-1] !== 1 ||
        typeof dataset.values !== 'string' || dataset.values.length !== w * h * 4 / 3) {
      throw new RangeError('Unexpected monthly cloud grid');
    }
    const levels = dataset.levels;
    for (let j = 0; j < gap; j++) {
      if (!Number.isFinite(levels[j]) || (j && levels[j-1] >= levels[j]))
        throw new RangeError('Invalid cloud fraction table');
    }
    const raw = atob(dataset.values);
    if (raw.length !== w * h) throw new RangeError('Truncated cloud grid');
    const values = new Float64Array(raw.length);
    let count = 0;
    for (let i = 0; i < raw.length; i++) {
      const code = raw.charCodeAt(i);
      if (code === gap) count++;
      values[i] = code === gap ? NaN : levels[code];
    }
    if (count !== 721 || dataset.missing_cells !== count || dataset.valid_cells !== raw.length - count)
      throw new RangeError('Cloud coverage mismatch');

    function valid(lat, lon) {
      return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) < 90 && Math.abs(lon) <= 180;
    }
    function address(lat, lon) {
      const row = Math.min(h-1, Math.floor(90 - lat));
      const col = lon === 180 ? 0 : Math.min(w-1, Math.floor(lon + 180));
      return row * w + col;
    }
    function sample(lat, lon) {
      if (!valid(lat, lon)) return null;
      const v = values[address(lat,lon)];
      return Number.isFinite(v) ? v : null;
    }
    function cell(lat, lon) {
      if (!valid(lat, lon)) return null;
      const i = address(lat,lon);
      return { lat: 89.5 - Math.floor(i / w), lon: -179.5 + i % w, fraction: sample(lat,lon) };
    }
    // Rendering only. Preserve the mask and never interpolate through a gap.
    function smooth(lat, lon) {
      if (!valid(lat, lon)) return null;
      const x = lon + 179.5, y = Math.max(0, Math.min(h-1, 89.5 - lat));
      const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
      const left = i < 0 ? w-1 : i, right = (left+1) % w;
      const a = j*w, b = Math.min(j+1,h-1)*w;
      const f = (1-fy)*((1-fx)*values[a+left] + fx*values[a+right])
                    + fy*((1-fx)*values[b+left] + fx*values[b+right]);
      return Number.isFinite(f) ? f : sample(lat,lon);
    }
    return Object.freeze({ sample, cell, smooth });
  }
  globalThis.Clouds = Object.freeze({ create });
  if (typeof module !== 'undefined') module.exports = globalThis.Clouds;
})();
