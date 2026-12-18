// SURFRAD shortwave closure. Call sample with the geometric altitude at the
// midpoint of the reported minute. This intentionally ignores tabulated zenith.
(function () {
  'use strict';
  const minAltitude = 10;
  function midpoint(endMs) {
    if (!Number.isFinite(endMs)) throw new TypeError('Expected UTC end in milliseconds');
    return endMs - 30000;
  }
  function skip(reason) {
    return { eligible: false, residual: null, sum: null, reason };
  }
  function sample(row, alt) {
    if (!Array.isArray(row)) return skip('No station record');
    const [, ghi, dni, dhi, qg, qn, qd] = row;
    if ([ghi, dni, dhi].some(value => !Number.isFinite(value) || value === -9999.9)) {
      return skip('Missing measurement');
    }
    if (qg !== 0 || qn !== 0 || qd !== 0) return skip('Check quality flags');
    if (!Number.isFinite(alt) || Math.abs(alt) > 90) return skip('Invalid solar altitude');
    if (alt < minAltitude) return skip('Sun below 10°');
    const sum = dhi + dni * Math.sin(alt * Math.PI / 180);
    return { eligible: true, residual: ghi - sum, sum, reason: '' };
  }
  const api = Object.freeze({ minAltitude, midpoint, sample });
  globalThis.Closure = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
