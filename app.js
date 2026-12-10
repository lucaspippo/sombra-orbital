// Sombra Orbital · app
const H = 16;               // altura supuesta de pared de tanque (m)
const D_MIN = 20;           // diámetro mínimo para dibujarlo como tanque grande (m)
const TECHO = { flotante: 'Techo flotante abierto · se mide por sombra', domo: 'Domo geodésico · el nivel no se ve desde arriba', fijo: 'Techo fijo · el nivel no se ve desde arriba', chico: 'Tanque chico' };
const BBL = 6.2898;         // barriles por m³
const CENTER = [-57.9202, -34.8852];
const VOTE = 'https://supabase.com/builderday/city/rosario/p/sombra-orbital';
const WB = id => `https://wayback.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/WMTS/1.0.0/default028mm/MapServer/tile/${id}/{z}/{y}/{x}`;

let EXT = null, TANKS = [], FECHAS = [], AUTO = {}, MANUAL = {}; // MANUAL[rel][osm] = [f,...]
let cur = 0, playing = true, timer = null, sel = null, sb = null;
const $ = s => document.querySelector(s);
const fmt = (n, d = 1) => n.toLocaleString('es-AR', { minimumFractionDigits: d, maximumFractionDigits: d });
const cap = d => Math.PI * (d / 2) ** 2 * H * BBL;

function toast(msg) { const t = $('#toast'); t.textContent = msg; t.style.display = 'block'; clearTimeout(t._h); t._h = setTimeout(() => t.style.display = 'none', 3500); }

function fillOf(osm, rel) {
  const m = MANUAL[rel]?.[osm];
  if (m && m.length) return { f: m.reduce((a, b) => a + b, 0) / m.length, src: 'm', n: m.length };
  const a = AUTO[rel]?.[osm];
  if (a != null) return { f: a, src: 'a' };
  return null;
}

function totals(rel) {
  let known = 0, sumF = 0, nK = 0, unknownCap = 0, nM = 0, nA = 0;
  for (const t of TANKS) {
    if (!t.big) continue;
    const x = fillOf(t.id, rel);
    if (x) { known += cap(t.d) * x.f; sumF += x.f; nK++; x.src === 'm' ? nM++ : nA++; }
    else unknownCap += cap(t.d);
  }
  const meanF = nK ? sumF / nK : 0.55;
  return { total: known + unknownCap * meanF, nM, nA, nK, meanF };
}

function circle(lon, lat, r, n = 48) {
  const c = [], kx = 1 / (111320 * Math.cos(lat * Math.PI / 180)), ky = 1 / 110540;
  for (let i = 0; i <= n; i++) { const a = 2 * Math.PI * i / n; c.push([lon + r * Math.cos(a) * kx, lat + r * Math.sin(a) * ky]); }
  return [c];
}

function tankGeo() {
  const rel = FECHAS[cur]?.release_id;
  return {
    type: 'FeatureCollection', features: TANKS.map(t => {
      const x = t.big ? fillOf(t.id, rel) : null, pr = t.big && cur > 0 ? fillOf(t.id, FECHAS[cur - 1].release_id) : null, dd = x && pr ? x.f - pr.f : 0;
      return { type: 'Feature', id: t.id, properties: { id: t.id, d: t.d, big: t.big ? 1 : 0, fixed: t.techo === 'domo' || t.techo === 'fijo' ? 1 : 0, f: x ? x.f : -1, src: x ? x.src : '', lab: x ? Math.round(x.f * 100) + '%' : '', pc: x ? Math.round(x.f * 100) + '%' : '', ar: dd > 0.005 ? '▲ ' + Math.round(dd * 100) + ' pp' : dd < -0.005 ? '▼ ' + Math.round(-dd * 100) + ' pp' : '· 0 pp', dir: dd > 0.005 ? 1 : dd < -0.005 ? -1 : 0 }, geometry: { type: 'Polygon', coordinates: circle(t.lon, t.lat, t.d / 2) } };
    })
  };
}

function discGeo() {
  const rel = FECHAS[cur]?.release_id;
  return { type: 'FeatureCollection', features: TANKS.filter(t => t.big && t.id !== sel).map(t => { const x = fillOf(t.id, rel); return x ? { type: 'Feature', properties: { f: x.f }, geometry: { type: 'Polygon', coordinates: circle(t.lon, t.lat, t.d / 2 * Math.sqrt(Math.max(.02, x.f)) * 0.92) } } : null; }).filter(Boolean) };
}

// ---------- mapa ----------
const map = new maplibregl.Map({
  container: 'map', attributionControl: { compact: true },
  style: {
    version: 8, projection: { type: 'globe' },
    glyphs: 'https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf',
    sources: {
      s: { type: 'raster', tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, maxzoom: 19, attribution: 'Imágenes © Esri, Maxar, Vantor, GeoEye · Tanques © OpenStreetMap' },
    },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': '#05070d' } },
      { id: 's', type: 'raster', source: 's' },
    ],
    sky: { 'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 5, 1, 7, 0] }
  },
  center: CENTER, zoom: 12.6
});
let front = null;

function showImagery(relId) {
  const id = 'wb' + relId;
  if (!map.getSource(id)) {
    map.addSource(id, { type: 'raster', tiles: [WB(relId)], tileSize: 256, maxzoom: 19 });
    map.addLayer({ id, type: 'raster', source: id, minzoom: 12, paint: { 'raster-opacity': 0, 'raster-opacity-transition': { duration: 700 } } }, 'tk-fill');
  }
  if (front === id) return;
  map.setLayoutProperty(id, 'visibility', 'visible');
  map.moveLayer(id, 'tk-fill');
  requestAnimationFrame(() => map.setPaintProperty(id, 'raster-opacity', 1));
  const old = front; front = id;
  if (old && map.getLayer(old)) setTimeout(() => { if (front !== old) { map.setPaintProperty(old, 'raster-opacity', 0); map.setLayoutProperty(old, 'visibility', 'none'); } }, 900);
}

const FILLCOL = ['interpolate', ['linear'], ['get', 'f'], -1, '#6b7590', 0, '#1f5663', 0.5, '#2b7a8c', 1, '#8fe3f2'];

map.on('load', () => boot().catch(e => { console.error(e); $('#kpisub').textContent = 'Error: ' + e.message; }));
async function boot() {
  const [g, f, a] = await Promise.all([
    fetch('data/tanques.geojson?v=1900').then(r => r.json()),
    fetch('data/fechas.json?v=1900').then(r => r.json()),
    fetch('data/auto.json?v=1900').then(r => r.ok ? r.json() : {}).catch(() => ({}))
  ]);
  TANKS = g.features.map(x => ({ id: x.properties.osm_id, d: x.properties.d, lat: x.properties.lat, lon: x.properties.lon, big: x.properties.techo === 'flotante', techo: x.properties.techo }));
  TANKS.filter(t => t.big).sort((a, b) => b.d - a.d).forEach((t, i) => t.name = 'Tanque ' + String(i + 1).padStart(2, '0'));
  TANKS.forEach(t => t.name ??= 'OSM ' + t.id);
  FECHAS = f.filter(x => x.captura).sort((a, b) => a.captura.localeCompare(b.captura));
  AUTO = a; cur = FECHAS.length - 1;
  Promise.all([fetch('data/modelo.json?v=1912').then(r => r.json()), fetch('data/ypf_semanal.json?v=1912').then(r => r.json())]).then(([m, y]) => prediction(m, y)).catch(e => console.warn(e));
  fetch('data/externos.json?v=1905').then(r => r.json()).then(j => { EXT = j; render(); }).catch(() => {});
  map.addSource('tk', { type: 'geojson', data: tankGeo() });
  map.addSource('tkd', { type: 'geojson', data: discGeo() });
  map.addLayer({ id: 'tk-fill', type: 'fill', source: 'tk', filter: ['==', ['get', 'big'], 1], paint: { 'fill-color': FILLCOL, 'fill-opacity': ['case', ['boolean', ['feature-state', 'sel'], false], 0, 0.18] } });
  map.addLayer({ id: 'tk-fix', type: 'fill', source: 'tk', filter: ['==', ['get', 'fixed'], 1], paint: { 'fill-color': '#9aa5bd', 'fill-opacity': 0.12 } });
  map.addLayer({ id: 'tk-line', type: 'line', source: 'tk', paint: { 'line-color': ['case', ['==', ['get', 'big'], 1], '#5cc8db', ['==', ['get', 'fixed'], 1], 'rgba(170,195,255,.5)', 'rgba(255,255,255,.25)'], 'line-width': ['case', ['boolean', ['feature-state', 'sel'], false], 4.5, ['==', ['get', 'big'], 1], 1.8, ['==', ['get', 'fixed'], 1], 1, 0.6] } });
  map.addLayer({ id: 'tk-glow', type: 'line', source: 'tk', filter: ['==', ['get', 'big'], 1], paint: { 'line-color': '#7d9bff', 'line-width': 8, 'line-blur': 7, 'line-opacity': 0.55 } }, 'tk-line');
  (function pulse(t) { if (map.getLayer('tk-glow')) map.setPaintProperty('tk-glow', 'line-width', 6 + 6 * (0.5 + 0.5 * Math.sin(t / 380))); requestAnimationFrame(pulse); })(0);
  map.addLayer({ id: 'tk-disc', type: 'fill', source: 'tkd', paint: { 'fill-color': FILLCOL, 'fill-opacity': 0.35 } }, 'tk-line');
  { const cv = document.createElement('canvas'); cv.width = cv.height = 40; const c = cv.getContext('2d'); c.fillStyle = 'rgba(8,12,20,.92)'; c.strokeStyle = '#5cc8db'; c.lineWidth = 2; c.beginPath(); c.roundRect(2, 2, 36, 36, 7); c.fill(); c.stroke(); map.addImage('chip', c.getImageData(0, 0, 40, 40), { pixelRatio: 2, stretchX: [[10, 30]], stretchY: [[10, 30]], content: [8, 6, 32, 34] }); }
  map.addLayer({ id: 'tk-lab', type: 'symbol', source: 'tk', minzoom: 14.8, filter: ['==', ['get', 'big'], 1], layout: { 'text-field': ['format', ['get', 'pc'], { 'text-color': '#ffffff' }, '\n', {}, ['get', 'ar'], { 'text-color': ['match', ['get', 'dir'], 1, '#5fd39f', -1, '#ff7a6e', '#97a1b3'], 'font-scale': 0.8 }], 'text-font': ['Open Sans Semibold'], 'text-size': ['interpolate', ['linear'], ['zoom'], 15, 10, 18, 14], 'text-line-height': 1.1, 'icon-image': 'chip', 'icon-text-fit': 'both', 'icon-text-fit-padding': [3, 5, 3, 5], 'text-anchor': 'bottom-left', 'icon-anchor': 'bottom-left', 'text-offset': ['interpolate', ['linear'], ['zoom'], 15, ['literal', [0.5, -0.4]], 17, ['literal', [1.6, -1.4]], 19, ['literal', [5, -4.5]]], 'icon-offset': [0, 0], 'text-allow-overlap': false, 'icon-allow-overlap': false, 'symbol-sort-key': ['-', 0, ['get', 'd']] }, paint: { 'text-opacity': ['case', ['boolean', ['feature-state', 'sel'], false], 0, 1], 'icon-opacity': ['case', ['boolean', ['feature-state', 'sel'], false], 0, 1] } });
  map.on('click', 'tk-fill', e => openTank(e.features[0].properties.id));
  map.on('click', 'tk-fix', e => { const t = TANKS.find(x => x.id === e.features[0].properties.id); toast(`${TECHO[t.techo]} · Ø ${fmt(t.d, 0)} m`); });
  map.on('mouseenter', 'tk-fill', () => map.getCanvas().style.cursor = 'pointer');
  map.on('mouseleave', 'tk-fill', () => map.getCanvas().style.cursor = '');
  drawChart(); render();
  try { const q = qrcode(0, 'M'); q.addData(location.origin + location.pathname + '?medir=1'); q.make(); $('#qrimg').innerHTML = q.createImgTag(4, 0); } catch (e) {}
  try { const q = qrcode(0, 'M'); q.addData(VOTE); q.make(); $('#qrvote').innerHTML = q.createImgTag(4, 0); } catch (e) {}
  if (new URLSearchParams(location.search).has('medir')) {
    const fl = TANKS.filter(t => t.big); cur = Math.floor(Math.random() * FECHAS.length);
    const t = fl[Math.floor(Math.random() * fl.length)];
    map.jumpTo({ center: [t.lon, t.lat], zoom: 18.4 }); render(); openTank(t.id); stopPlay(); initSupabase(); return;
  }
  const FL = TANKS.filter(t => t.big), lo = FL.map(t => t.lon), la = FL.map(t => t.lat), mob = innerWidth < 720;
  const PAD = mob ? { top: 120, bottom: 300, left: 10, right: 10 } : { top: 170, bottom: innerHeight > 860 ? 290 : 170, left: 20, right: innerWidth < 1180 ? 350 : 400 };
  const near = (a, b) => Math.hypot((a.lon - b.lon) * 91300, (a.lat - b.lat) * 110540) < 450;
  const hub = FL.reduce((best, t) => { const n = TANKS.filter(u => near(t, u)).length; return n > best.n ? { t, n } : best; }, { n: -1 }).t;
  const grp = TANKS.filter(u => near(hub, u)), mid = [grp.reduce((a, u) => a + u.lon, 0) / grp.length, grp.reduce((a, u) => a + u.lat, 0) / grp.length];
  const cam = { zoom: 16.1 };
  const Z = mob ? 15.6 : cam.zoom, mpp = 156543.03 * Math.cos(mid[1] * Math.PI / 180) / 2 ** Z / 2;
  const dx = (PAD.right - PAD.left) / 2 * mpp, dy = (PAD.bottom - PAD.top) / 2 * mpp;
  const ctr = [mid[0] + dx / (111320 * Math.cos(mid[1] * Math.PI / 180)), mid[1] - dy / 110540];
  map.flyTo({ center: ctr, zoom: Z, pitch: 0, bearing: 0, duration: 2200 });
  setTimeout(() => { cur = 0; render(); startPlay(); }, 2600);
  initSupabase();
}

// ---------- línea de tiempo ----------
function series() { return FECHAS.map(x => ({ ...totals(x.release_id), t: new Date(x.captura).getTime(), x })); }

function drawChart() {
  const svg = $('#chart'), W = svg.clientWidth || 800, Hh = svg.clientHeight || 120, pad = { l: 46, r: 14, t: 10, b: 20 };
  const S = series(); if (!S.length) return;
  const t0 = S[0].t, t1 = S[S.length - 1].t;
  const vals = S.map(s => s.total / 1e6), vmax = Math.max(...vals) * 1.12, vmin = 0;
  const X = t => pad.l + (W - pad.l - pad.r) * (t - t0) / (t1 - t0), Y = v => pad.t + (Hh - pad.t - pad.b) * (1 - (v - vmin) / (vmax - vmin));
  const pts = S.map(s => [X(s.t), Y(s.total / 1e6)]);
  let h = `<defs><linearGradient id="ga" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b7a8c" stop-opacity=".55"/><stop offset="1" stop-color="#2b7a8c" stop-opacity="0"/></linearGradient></defs>`;
  for (let k = 0; k <= 2; k++) { const v = vmax * k / 2; h += `<line x1="${pad.l}" x2="${W - pad.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="rgba(255,255,255,.08)"/><text x="${pad.l - 6}" y="${Y(v) + 4}" fill="#97a1b3" font-family="DM Mono" font-size="10.5" text-anchor="end">${fmt(v, 1)}M</text>`; }
  for (let y = 2008; y <= 2026; y += 2) { const tx = X(new Date(y + '-01-01').getTime()); if (tx >= pad.l) h += `<text x="${tx}" y="${Hh - 4}" fill="#9aa5bd" font-size="10.5" text-anchor="middle">${y}</text>`; }
  h += `<path d="M${pts[0][0]},${Y(0)} L${pts.map(p => p.join(',')).join(' L')} L${pts[pts.length - 1][0]},${Y(0)} Z" fill="url(#ga)"/>`;
  if (EXT) {
    const rr = EXT.refino_laplata_m3.map(r => ({ t: new Date(r.mes + '-15').getTime(), v: r.m3 })).filter(r => r.t >= t0 - 2e9 && r.t <= t1 + 2e9);
    const mn = Math.min(...rr.map(r => r.v)), mx = Math.max(...rr.map(r => r.v)), Y2 = v => pad.t + (Hh - pad.t - pad.b) * (0.95 - 0.75 * (v - mn) / (mx - mn));
    h += `<polyline points="${rr.map(r => X(r.t).toFixed(1) + ',' + Y2(r.v).toFixed(1)).join(' ')}" fill="none" stroke="#f3a654" stroke-opacity=".75" stroke-width="1.3"/>`;
    h += `<text x="${W - pad.r}" y="${pad.t + 9}" fill="#f3a654" font-family="DM Mono" font-size="10" text-anchor="end">— crudo procesado en YPF La Plata, m³/mes (Sec. de Energía) · ${fmt(mn / 1e6, 2)}–${fmt(mx / 1e6, 2)} M m³</text>`;
  }
  h += `<polyline points="${pts.map(p => p.join(',')).join(' ')}" fill="none" stroke="#6fd0e4" stroke-width="2.4" stroke-linejoin="round"/>`;
  S.forEach((s, i) => {
    const m = s.nM > 0, on = i === cur;
    h += `<g data-i="${i}" style="cursor:pointer"><circle cx="${pts[i][0]}" cy="${pts[i][1]}" r="14" fill="transparent"/>` +
      (on ? `<line x1="${pts[i][0]}" x2="${pts[i][0]}" y1="${pad.t}" y2="${Hh - pad.b}" stroke="#fff" stroke-opacity=".35" stroke-dasharray="3 3"/>` : '') +
      `<circle cx="${pts[i][0]}" cy="${pts[i][1]}" r="${on ? 7 : 4.5}" fill="${m ? '#5fd39f' : '#7d9cf5'}" stroke="#070a10" stroke-width="2"/></g>`;
  });
  svg.setAttribute('viewBox', `0 0 ${W} ${Hh}`); svg.innerHTML = h;
  svg.querySelectorAll('g[data-i]').forEach(g => g.onclick = () => { stopPlay(); cur = +g.dataset.i; render(); });
}

function render() {
  const x = FECHAS[cur]; if (!x) return;
  const T = totals(x.release_id);
  countTo(T.total / 1e6);
  $('#kdate').textContent = new Date(x.captura + 'T12:00').toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' }) + ` · ${x.sensor} ${x.res_m} m` + (EXT?.brent_foto?.[x.captura] ? ` · Brent US$ ${fmt(EXT.brent_foto[x.captura].usd, 2)}` : '');
  $('#kpisub').innerHTML = `${TANKS.filter(t => t.big).length} techos flotantes de ${TANKS.length} tanques · <span class="pill m">${T.nM} medidos a mano</span> <span class="pill e">${T.nA} proxy automático</span>`;
  drawList();
  if (cur > 0) {
    const p = totals(FECHAS[cur - 1].release_id), d = (T.total - p.total) / p.total * 100;
    $('#kdelta').innerHTML = `<span style="color:${d >= 0 ? 'var(--up-l)' : 'var(--down-l)'}">${d >= 0 ? '▲' : '▼'} ${fmt(Math.abs(d), 1)}% · ${d >= 0 ? '+' : '−'}${fmt(Math.abs(T.total - p.total) / 1000, 0)} mil bbl</span> <span class="f">Δ vs. foto anterior</span>`;
  } else $('#kdelta').textContent = '';
  if (map.getSource('tk')) { map.getSource('tk').setData(tankGeo()); map.getSource('tkd').setData(discGeo()); }
  if (map.getLayer('tk-fill')) showImagery(x.release_id);
  drawChart(); drawSpark();
  if (sel) openTank(sel, true);
}

let shown = 0, raf = 0;
function countTo(v) {
  cancelAnimationFrame(raf); const a = shown, t0 = performance.now();
  const step = t => { const k = Math.min(1, (t - t0) / 900), e = 1 - Math.pow(1 - k, 3); shown = a + (v - a) * e; $('#bbl').textContent = fmt(shown, 2); if (k < 1) raf = requestAnimationFrame(step); };
  raf = requestAnimationFrame(step);
}
function drawList() {
  const rel = FECHAS[cur].release_id, prev = cur > 0 ? FECHAS[cur - 1].release_id : null;
  const rows = TANKS.filter(t => t.big).map(t => { const x = fillOf(t.id, rel), p = prev ? fillOf(t.id, prev) : null; return { t, f: x?.f, src: x?.src, d: x && p ? x.f - p.f : 0 }; });
  rows.sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
  $('#list').innerHTML = rows.map(r => `<div class="row" data-id="${r.t.id}"><div><div class="n">${r.t.name}</div><div class="s">Ø ${fmt(r.t.d, 0)} m · ${r.src === 'm' ? '<span style="color:var(--up-l)">medido</span>' : r.src ? '<span style="color:var(--ia-l)">proxy</span>' : 's/d'}</div></div><div><div class="bar"><i style="width:${(r.f ?? 0) * 100}%"></i></div><div class="s" style="margin-top:3px">${r.f == null ? '—' : Math.round(r.f * 100) + '% lleno'}</div></div><div class="d" style="color:${r.d > 0.005 ? 'var(--up-l)' : r.d < -0.005 ? 'var(--down-l)' : 'var(--mut)'}">${r.d > 0.005 ? '▲' : r.d < -0.005 ? '▼' : '·'} ${fmt(Math.abs(r.d) * 100, 0)} pp</div></div>`).join('');
  $('#list').querySelectorAll('.row').forEach(el => el.onclick = () => openTank(+el.dataset.id));
}
function drawSpark() {
  const svg = $('#spark'), W = svg.clientWidth || 330, Hh = 54, S = series(); if (S.length < 2) return;
  const v = S.map(s => s.total), mn = Math.min(...v) * 0.97, mx = Math.max(...v) * 1.02;
  const X = i => 4 + (W - 8) * i / (S.length - 1), Y = x => 6 + (Hh - 12) * (1 - (x - mn) / (mx - mn));
  const pts = v.map((x, i) => X(i) + ',' + Y(x)).join(' ');
  svg.setAttribute('viewBox', `0 0 ${W} ${Hh}`);
  svg.innerHTML = `<polyline points="${pts}" fill="none" stroke="#6fd0e4" stroke-width="2"/>` + S.map((s, i) => `<circle cx="${X(i)}" cy="${Y(s.total)}" r="${i === cur ? 5 : 2.5}" fill="${s.nM ? '#5fd39f' : i === cur ? '#eef1f6' : '#6fd0e4'}"/>`).join('') + `<text x="${W - 4}" y="12" fill="#97a1b3" font-size="10" font-family="DM Mono" text-anchor="end">curva por fecha (escala ajustada)</text>`;
}
function startPlay() { playing = true; $('#play').textContent = '❚❚'; clearInterval(timer); timer = setInterval(() => { cur = (cur + 1) % FECHAS.length; render(); }, 2300); }
function stopPlay() { playing = false; $('#play').textContent = '▶'; clearInterval(timer); }
$('#play').onclick = () => playing ? stopPlay() : startPlay();
addEventListener('resize', drawChart);

// ---------- sol ----------
// Hora de captura supuesta: 10:30 hora solar local (típica de los satélites ópticos de órbita heliosincrónica).
function sunPos(dateStr, lat, lon) {
  const d = new Date(dateStr + 'T00:00:00Z'), doy = Math.floor((d - Date.UTC(d.getUTCFullYear(), 0, 0)) / 864e5);
  const g = 2 * Math.PI / 365 * (doy - 1);
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const ha = (10.5 - 12) * 15 * Math.PI / 180, la = lat * Math.PI / 180;
  const el = Math.asin(Math.sin(la) * Math.sin(decl) + Math.cos(la) * Math.cos(decl) * Math.cos(ha));
  let az = Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(la) - Math.tan(decl) * Math.cos(la)) + Math.PI; // desde el norte, horario
  return { el: el * 180 / Math.PI, az: (az * 180 / Math.PI) % 360 };
}
function offs(lon, lat, m, azDeg) { const a = azDeg * Math.PI / 180; return [lon + m * Math.sin(a) / (111320 * Math.cos(lat * Math.PI / 180)), lat + m * Math.cos(a) / 110540]; }
function drawSun(t, o, i) {
  const F = FECHAS[cur], s = sunPos(F.captura, t.lat, t.lon), sh = (s.az + 180) % 360, r = t.d / 2;
  const near = offs(t.lon, t.lat, r, s.az), far = offs(t.lon, t.lat, r, sh);
  const feats = [
    { type: 'Feature', properties: { k: 'sun' }, geometry: { type: 'LineString', coordinates: [offs(t.lon, t.lat, r + 14, s.az), offs(t.lon, t.lat, r + o + 6, sh)] } },
    { type: 'Feature', properties: { k: 'out' }, geometry: { type: 'LineString', coordinates: [far, offs(far[0], far[1], o, sh)] } },
    { type: 'Feature', properties: { k: 'in' }, geometry: { type: 'LineString', coordinates: [near, offs(near[0], near[1], i, sh)] } },
    { type: 'Feature', properties: { k: 'lab', t: 'W out ' + o + ' m' }, geometry: { type: 'Point', coordinates: offs(far[0], far[1], o / 2, sh) } },
    { type: 'Feature', properties: { k: 'lab', t: 'W in ' + i + ' m' }, geometry: { type: 'Point', coordinates: offs(near[0], near[1], i / 2, sh) } },
    { type: 'Feature', properties: { k: 'lab', t: '☀ sol' }, geometry: { type: 'Point', coordinates: offs(t.lon, t.lat, r + 14, s.az) } }
  ];
  const fc = { type: 'FeatureCollection', features: feats };
  if (map.getSource('sun')) map.getSource('sun').setData(fc);
  else {
    map.addSource('sun', { type: 'geojson', data: fc });
    map.addLayer({ id: 'sun-l', type: 'line', source: 'sun', filter: ['==', ['get', 'k'], 'sun'], paint: { 'line-color': '#ffd166', 'line-width': 2.2, 'line-dasharray': [3, 2] } });
    map.addLayer({ id: 'sun-w', type: 'line', source: 'sun', filter: ['in', ['get', 'k'], ['literal', ['in', 'out']]], paint: { 'line-color': ['match', ['get', 'k'], 'out', '#f3a654', '#7d9cf5'], 'line-width': 5, 'line-opacity': .95 } });
    map.addLayer({ id: 'sun-t', type: 'symbol', source: 'sun', filter: ['==', ['get', 'k'], 'lab'], layout: { 'text-field': ['get', 't'], 'text-font': ['Open Sans Semibold'], 'text-size': 13, 'text-offset': [0, -1.1], 'text-allow-overlap': true }, paint: { 'text-color': '#fff', 'text-halo-color': '#000', 'text-halo-width': 2 } });
  }
  return s;
}
function clearSun() { if (map.getSource('sun')) map.getSource('sun').setData({ type: 'FeatureCollection', features: [] }); }

// ---------- panel de tanque / medición manual ----------
function openTank(id, keep) {
  const t = TANKS.find(x => x.id === id); if (!t) return;
  if (sel && sel !== id) map.setFeatureState({ source: 'tk', id: sel }, { sel: false });
  sel = id; map.setFeatureState({ source: 'tk', id }, { sel: true });
  if (map.getSource('tkd')) map.getSource('tkd').setData(discGeo());
  const F = FECHAS[cur], x = fillOf(id, F.release_id);
  const side = $('#side'); side.style.display = 'block'; document.body.classList.add('open');
  if (!keep) { stopPlay(); map.flyTo({ center: [t.lon, t.lat], zoom: 18.6, pitch: 0, bearing: 0, duration: 1600, padding: innerWidth < 720 ? { bottom: innerHeight * 0.5 } : { right: 340 } }); }
  const prevOut = side.querySelector('#wout')?.value, prevIn = side.querySelector('#win')?.value;
  side.innerHTML = `<button class="x" onclick="closeTank()">×</button>
   <h3>${t.name} <span class="f mono">OSM ${id}</span></h3>
   <div class="f">Ø ${fmt(t.d, 0)} m · capacidad ≈ ${fmt(cap(t.d) / 1000, 0)} mil bbl (pared ${H} m supuesta)<br>Foto: ${F.captura} · ${F.sensor}</div>
   <div class="gauge"><div class="tank"><div class="oil" id="g-oil"></div><div class="roof" id="g-roof"></div></div>
   <div><div class="pct" id="g-pct">—</div><div class="f" id="g-src"></div></div></div>
   <div class="f"><b style="color:#eef1f8">Medilo vos:</b> mirá la foto. Ajustá el ancho de la medialuna oscura <b>afuera</b> del tanque y el de la que cae <b>sobre el techo</b>.</div>
   <label>Sombra afuera · W<sub>out</sub> = <b id="vo"></b> m</label><input type="range" id="wout" min="1" max="25" step="0.5" value="${prevOut || Math.round(2 * H / Math.tan(sunPos(F.captura, t.lat, t.lon).el * Math.PI / 180)) / 2}">
   <label>Sombra sobre el techo · W<sub>in</sub> = <b id="vi"></b> m</label><input type="range" id="win" min="0" max="25" step="0.5" value="${prevIn || 3}">
   <div class="f" style="margin-top:8px">f = 1 − W<sub>in</sub>/W<sub>out</sub> = <b id="vf"></b> → <b id="vb"></b> bbl</div>
   <div class="f" id="sunf" style="margin-top:6px"></div>
   <button class="btn" id="save">Guardar mi medición</button><button class="btn sec" id="otro">Otro tanque al azar</button>
   <div class="f" style="margin-top:8px">Se guarda en Supabase y aparece en vivo en la pantalla grande.</div>`;
  const upd = () => {
    const o = +$('#wout').value, i = Math.min(+$('#win').value, o), f = 1 - i / o;
    $('#vo').textContent = o; $('#vi').textContent = i; $('#vf').textContent = fmt(f * 100, 0) + '%';
    $('#vb').textContent = fmt(cap(t.d) * f / 1000, 0) + ' mil';
    const s = drawSun(t, o, i);
    $('#sunf').innerHTML = `☀ Sol el ${F.captura} (≈10:30 hora solar, supuesta): azimut ${fmt(s.az, 0)}°, elevación ${fmt(s.el, 0)}°. Con pared de ${H} m, W<sub>out</sub> esperado ≈ <b>${fmt(H / Math.tan(s.el * Math.PI / 180), 1)} m</b>. Línea punteada = dirección del sol; naranja = W<sub>out</sub>, violeta = W<sub>in</sub>.`;
    return { o, i, f };
  };
  $('#wout').oninput = $('#win').oninput = upd; upd();
  const g = x ? x.f : null;
  $('#g-pct').textContent = g == null ? 's/d' : Math.round(g * 100) + '%';
  $('#g-src').innerHTML = !x ? 'sin medición para esta foto' : x.src === 'm' ? `<span class="pill m">medido a mano · ${x.n}</span>` : '<span class="pill e">sombra automática (proxy)</span>';
  $('#g-oil').style.height = (g ?? 0) * 100 + '%'; $('#g-roof').style.bottom = (g ?? 0) * 100 + '%';
  $('#save').onclick = () => save(t, upd());
  $('#otro').onclick = () => { const fl = TANKS.filter(t => t.big); cur = Math.floor(Math.random() * FECHAS.length); render(); openTank(fl[Math.floor(Math.random() * fl.length)].id); };
}
function closeTank() { clearSun(); setTimeout(() => map.getSource('tkd') && map.getSource('tkd').setData(discGeo()), 0); if (sel) map.setFeatureState({ source: 'tk', id: sel }, { sel: false }); sel = null; $('#side').style.display = 'none'; document.body.classList.remove('open'); }

// ---------- Supabase ----------
let NMED = 0;
function addManual(r) { NMED++; const c = document.getElementById('nmed'); if (c) c.textContent = NMED; (MANUAL[r.release_id] ??= {}); (MANUAL[r.release_id][r.tanque_osm_id] ??= []).push(+r.f); }

async function initSupabase() {
  const URL_ = window.SUPABASE_URL, KEY = window.SUPABASE_ANON_KEY;
  if (sb || !URL_ || !KEY || !window.supabase) { if (!URL_) console.warn('Supabase sin configurar (config.js)'); return; }
  sb = window.supabase.createClient(URL_, KEY, { auth: { persistSession: false } });
  const { data, error } = await sb.from('mediciones').select('tanque_osm_id,release_id,f').limit(5000);
  if (error) { console.warn(error); return; }
  data.forEach(addManual); render();
  sb.channel('mediciones').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'mediciones' }, p => {
    addManual(p.new);
    const fe = FECHAS.findIndex(x => x.release_id === p.new.release_id);
    if (!sel && fe >= 0) { stopPlay(); cur = fe; }
    render();
    const id = p.new.tanque_osm_id; map.setFeatureState({ source: 'tk', id }, { sel: true }); setTimeout(() => sel !== id && map.setFeatureState({ source: 'tk', id }, { sel: false }), 4000);
    toast(`📡 Nueva medición en vivo: tanque ${p.new.tanque_osm_id} → ${Math.round(p.new.f * 100)}%`);
  }).subscribe();
}

async function save(t, m) {
  if (!sb) return toast('Supabase todavía no está conectado');
  const F = FECHAS[cur];
  const { error } = await sb.from('mediciones').insert({ tanque_osm_id: t.id, release_id: F.release_id, captura: F.captura, w_out: m.o, w_in: m.i, f: +m.f.toFixed(4), barriles: Math.round(cap(t.d) * m.f), fuente: 'manual' });
  if (error) return toast('Error: ' + error.message);
  toast('✅ Medición guardada. ¡Gracias, analista orbital!');
  const box = document.createElement('div'); box.className = 'thanks';
  box.innerHTML = `<b>¡Gracias! Tu medición ya está en la pantalla grande.</b><div class="f" style="margin:4px 0 0">Si te gustó, votanos en la Supabase Builder Day Rosario.</div><a class="btn" href="${VOTE}" target="_blank" rel="noopener">Votá Sombra Orbital</a>`;
  $('#save').replaceWith(box);
}

// ---------- animación "cómo se mide" ----------
(function how(t) {
  const hin = document.getElementById('hin'); if (!hin) return;
  const f = 0.5 + 0.42 * Math.sin(t / 1100);
  hin.setAttribute('cx', 64 + (1 - f) * 14); hin.setAttribute('cy', 54 + (1 - f) * 12);
  document.getElementById('hpct').textContent = 'llenado ' + Math.round(f * 100) + '%';
  requestAnimationFrame(how);
})(0);


// ---------- próxima lectura: modelo simple y transparente ----------
const pct = (v, d = 1) => (v >= 0 ? '+' : '−') + fmt(Math.abs(v) * 100, d) + '%';
function prediction(M, Y) {
  const P = M.provisorio, U = M.ultimo, B = M.backtest, n = FECHAS.length;
  const Tn = totals(FECHAS[n - 1].release_id), Tp = totals(FECHAS[n - 2].release_id), ds = Tn.total / Tp.total - 1;
  $('#px').textContent = 'US$ ' + fmt(M.precio_actual.usd, 2);
  $('#pxd').textContent = 'cierre semanal ' + M.precio_actual.fecha;
  const up = P.pred >= 0;
  $('#pcall').innerHTML = `<span style="color:${up ? 'var(--up-l)' : 'var(--down-l)'}">${up ? '▲' : '▼'} ${pct(P.pred)} el próximo trimestre</span> <span class="mono f">→ US$ ${fmt(P.precio_implicito, 2)}</span>`;
  $('#ptxt').innerHTML = `Los tanques de La Plata ${ds >= 0 ? 'subieron' : 'bajaron'} <b style="color:${ds >= 0 ? 'var(--up-l)' : 'var(--down-l)'}">${pct(ds)}</b> desde la foto anterior (satélite) y el crudo procesado en octubre va <b style="color:${P.dref >= 0 ? 'var(--up-l)' : 'var(--down-l)'}">${pct(P.dref)}</b> vs. el 3T (Secretaría de Energía) → el modelo anticipa <b>${pct(P.pred)}</b> para YPF hasta fin de marzo, cuando se conoce el balance del 4T.`;
  $('#pbt').innerHTML = `Modelo: retorno del trimestre siguiente = <span class="mono">${pct(M.a)} + ${fmt(M.b, 2)} × Δ refinación</span> (${M.n} trimestres, correlación ${fmt(M.corr, 2)}). Backtest fuera de muestra: acertó la dirección en <b>${B.aciertos} de ${B.total}</b> (${fmt(B.aciertos / B.total * 100, 0)}%); decir siempre «sube» acertaba ${B.base_siempre_sube}. Lectura anterior (3T): esperaba ${pct(U.pred)}, la acción va ${pct(U.real_hasta_hoy)} desde el ${U.fecha_inicio}.`;
  if (!window.LightweightCharts) return;
  const el = $('#candles'), ch = LightweightCharts.createChart(el, { height: 180, width: el.clientWidth, layout: { background: { color: 'transparent' }, textColor: '#97a1b3', fontFamily: 'DM Mono', fontSize: 10 }, grid: { vertLines: { visible: false }, horzLines: { color: 'rgba(255,255,255,.06)' } }, rightPriceScale: { borderVisible: false }, timeScale: { borderVisible: false }, crosshair: { mode: 0 } });
  const v = Y.velas.filter(c => c.time >= '2023-06-01');
  const cs = ch.addCandlestickSeries({ upColor: '#2f7d5b', downColor: '#d2372b', borderUpColor: '#5fd39f', borderDownColor: '#ff7a6e', wickUpColor: '#5fd39f', wickDownColor: '#ff7a6e' });
  cs.setData(v);
  const snap = d => { const p = v.filter(c => c.time <= d); return p.length ? p[p.length - 1].time : null; };
  const mk = FECHAS.map(f => snap(f.captura)).filter(t => t && t > v[0].time).map(t => ({ time: t, position: 'belowBar', color: '#6fd0e4', shape: 'arrowUp', text: '📷' }));
  cs.setMarkers(mk);
  const ps = ch.addLineSeries({ color: '#f3a654', lineWidth: 2, lineStyle: 2, lastValueVisible: true, priceLineVisible: false });
  ps.setData([{ time: v[v.length - 1].time, value: v[v.length - 1].close }, { time: '2027-03-31', value: P.precio_implicito }]);
  ps.setMarkers([{ time: '2027-03-31', position: 'inBar', color: '#f3a654', shape: 'circle', text: '◆ ' + pct(P.pred) }]);
  ch.timeScale().fitContent();
  addEventListener('resize', () => ch.applyOptions({ width: el.clientWidth }));
}
