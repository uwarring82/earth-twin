'use strict';
// Descriptive closure for a single frozen day. Keep the nominal selection
// fixed for sensitivity calculations, including the two edge minutes.
const Solar = require('../src/solar.js');
const Closure = require('../src/closure.js');
const observations = require('../data/observations.json');

function stats(values) {
  const mean = f => values.reduce((total, x) => total + f(x), 0) / values.length;
  return {
    mean: mean(x => x),
    mae: mean(Math.abs),
    rms: Math.sqrt(mean(x => x * x)),
    min: Math.min(...values),
    max: Math.max(...values),
  };
}
function benchmark(data = observations) {
  const { lat, lon } = data.station;
  const midnight = Date.parse(data.date + 'T00:00:00Z');
  const altitude = t => Solar.local(Solar.at(t), lat, lon).alt;
  const records = [];
  const rejected = {};
  for (const row of data.rows) {
    const [minute, ghi, dni, dhi, , , , zenith] = row;
    const end = midnight + minute * 60000;
    const alt = altitude(Closure.midpoint(end));
    const { eligible, residual, reason } = Closure.sample(row, alt);
    if (!eligible) {
      rejected[reason] = (rejected[reason] || 0) + 1;
      continue;
    }
    const atAngle = deg => ghi - (dhi + dni * Math.sin(deg * Math.PI / 180));
    records.push({
      end: new Date(end).toISOString(),
      residual,
      zenithDiff: 90 - alt - zenith,
      atStart: atAngle(altitude(end - 60000)),
      atEnd: atAngle(altitude(end)),
      atSourceZenith: atAngle(90 - zenith),
    });
  }
  if (!records.length) throw new Error('No eligible observations');
  const summary = name => stats(records.map(r => r[name]));
  return {
    id: data.id,
    timeReference: 'end of 60 s mean, geometry at midpoint',
    minAltitudeDeg: Closure.minAltitude,
    total: data.rows.length, eligible: records.length, rejected,
    firstEndUTC: records[0].end, lastEndUTC: records.at(-1).end,
    residualWm2: summary('residual'),
    modelMinusSourceZenithDeg: summary('zenithDiff'),
    sensitivityWm2: {
      geometryAtStart: summary('atStart'), geometryAtEnd: summary('atEnd'),
      usingSourceZenith: summary('atSourceZenith'),
    },
  };
}
if (require.main === module) console.log(JSON.stringify(benchmark(), null, 2));
module.exports = { benchmark };
