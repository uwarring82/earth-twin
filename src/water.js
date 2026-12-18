// One local gauge. Times are UTC labels. Never infer a level at a new position.
(function () {
  'use strict';
  function valid(row) {
    if (!Array.isArray(row)) return false;
    const [minute, level, flags, sigma] = row;
    return Number.isInteger(minute) && minute >= 0 && minute < 1440 && minute % 60 === 0 &&
      Number.isFinite(level) && Number.isFinite(sigma) && sigma >= 0 &&
      Array.isArray(flags) && flags.length === 2 && flags[0] === 0 && flags[1] === 0;
  }
  function at(station, date, minute) {
    if (!station || date !== station.date || !Number.isInteger(minute) || minute < 0 ||
        minute >= 1440 || station.intervalMinutes !== 60 || !Array.isArray(station.rows)) return null;
    const label = minute - minute % station.intervalMinutes;
    const row = station.rows.find(r => r?.[0] === label);
    if (!valid(row)) return null;
    const [, level, flags, sigma] = row;
    return {minute: label, level, flags: flags.slice(), ageMinutes: minute - label, sigma};
  }
  function range(station) {
    const values = station?.rows?.filter(valid).map(row => row[1]);
    return values?.length ? {min: Math.min(...values), max: Math.max(...values)} : null;
  }
  const api = Object.freeze({at, range});
  globalThis.Water = api;
  if (typeof module !== 'undefined') module.exports = api;
})();
