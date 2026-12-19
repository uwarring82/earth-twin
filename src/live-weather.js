// Adapted from Earth Phases live-clouds.mjs. See docs/live-weather.md.
// The timestamp belongs to the infrared composite, never to the browser request.
(function () {
  'use strict';
  const base = 'https://view.eumetsat.int/geoserver/';
  const catalogue = base + 'mumi/worldcloudmap_ir108/ows?service=WMS&request=GetCapabilities&version=1.3.0';
  const width = 2048, height = 1024, interval = 15 * 60000;
  const usable = (time, now) => Number.isFinite(time) && time <= now && now - time <= 6 * 3600000;

  function mapURL(time) {
    // WMS 1.3.0 EPSG:4326 uses latitude, longitude axis order.
    return base + 'ows?service=WMS&request=GetMap&version=1.3.0&layers=mumi:worldcloudmap_ir108' +
      '&styles=&format=image/png&crs=EPSG:4326&bbox=-90,-180,90,180' +
      '&width=' + width + '&height=' + height + '&transparent=TRUE&time=' + new Date(time).toISOString();
  }

  function nominalTime(xml) {
    if (xml.querySelector('parsererror')) return NaN;
    for (const dim of xml.querySelectorAll('Layer > Dimension[name="time"]')) {
      const name = dim.parentNode.querySelector(':scope > Name')?.textContent.trim();
      if (name !== 'worldcloudmap_ir108' && name !== 'mumi:worldcloudmap_ir108') continue;
      const stamp = dim.getAttribute('default');
      if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(stamp)) return NaN;
      const time = Date.parse(stamp);
      // Date.parse may silently roll a non-existent day into the next month.
      return Number.isFinite(time) && new Date(time).toISOString().slice(0,19) === stamp.slice(0,19) ? time : NaN;
    }
    return NaN;
  }

  function opacities(rgba, w, h) {
    const data = new Uint8Array(w*h);
    let coverage = false;
    for (let j = 0; j < h; j++) {
      const lat = (.5 - (j+.5)/h) * Math.PI;
      const low = 78 + 73 * Math.sin(lat)**2;
      for (let k = j*w; k < (j+1)*w; k++) {
        const alpha = rgba[4*k+3];
        if (!alpha) continue;
        coverage = true;
        const t = Math.max(0, Math.min(1, (rgba[4*k]-low)/(225-low)));
        data[k] = Math.round(alpha*t*t*(3-2*t));
      }
    }
    if (!coverage) throw Error('Empty infrared image');
    return data;
  }

  async function decode(blob) {
    const url = URL.createObjectURL(blob);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      if (img.naturalWidth !== width || img.naturalHeight !== height) throw Error('Unexpected image size');
      const bitmap = document.createElement('canvas');
      bitmap.width = width;
      bitmap.height = height;
      const ctx = bitmap.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const rgba = ctx.getImageData(0, 0, width, height).data;
      bitmap.width = bitmap.height = 0;
      return opacities(rgba, width, height);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function latest(previous, signal, clock) {
    const options = {signal, credentials:'omit', referrerPolicy:'no-referrer'};
    const response = await fetch(catalogue, {...options, cache:'no-store'});
    if (!response.ok) throw Error('Cloud catalogue unavailable');
    const xml = new DOMParser().parseFromString(await response.text(), 'application/xml');
    const time = nominalTime(xml);
    if (!usable(time, clock()) || (previous && time < previous.time)) throw Error('No recent composite');
    if (previous?.time === time) return previous;
    const map = await fetch(mapURL(time), options);
    if (!map.ok || map.headers.get('content-type')?.split(';')[0] !== 'image/png')
      throw Error('Cloud image unavailable');
    const data = await decode(await map.blob());
    return {time, width, height, data};
  }

  function create(onChange, load = latest, clock = Date.now) {
    let field = null, checked = null, request = null, state = 'idle';

    function cancel() {
      if (!request) return;
      clearTimeout(request.timer);
      request.abort();
      request = null;
    }
    function pause() {
      cancel();
      checked = null;
      state = 'idle';
    }
    function refresh(now) {
      checked = now;
      const current = request = new AbortController();
      function finish(result) {
        // A late decode cannot replace a newer request, even after timeout.
        if (request !== current) return;
        clearTimeout(current.timer);
        request = null;
        const at = clock();
        if (field && !usable(field.time, at)) field = null;
        if (result && usable(result.time, at) && (!field || result.time >= field.time)) {
          field = result;
          state = 'ready';
        } else state = field ? 'retained' : 'unavailable';
        onChange();
      }
      current.timer = setTimeout(() => {
        current.abort();
        finish(null);
      }, 40000);
      state = 'checking';
      const done = load(field, current.signal, clock).then(finish, () => finish(null));
      onChange();
      return done;
    }
    function tick(now) {
      if (checked !== null && now < checked) pause();
      const expired = field && !usable(field.time, now);
      if (expired) field = null;
      if (!request && (checked === null || now - checked >= interval)) return refresh(now);
      if (expired) {
        if (!request) state = 'unavailable';
        onChange();
      }
    }
    // A resumed frame can be requested before the first timer callback.
    const get = () => field && usable(field.time, clock()) ? field : null;
    return Object.freeze({tick, pause, get, status:() => state});
  }

  globalThis.LiveWeather = Object.freeze({create, mapURL});
  if (typeof module !== 'undefined') module.exports = {create, mapURL, nominalTime, opacities, usable};
})();
