// Sombra Orbital · app
const H = 16;               // altura supuesta de pared de tanque (m)
const D_MIN = 20;           // diámetro mínimo para dibujarlo como tanque grande (m)
const TECHO = { flotante: 'Techo flotante abierto · se mide por sombra', domo: 'Domo geodésico · el nivel no se ve desde arriba', fijo: 'Techo fijo · el nivel no se ve desde arriba', chico: 'Tanque chico' };
const BBL = 6.2898;         // barriles por m³
const CENTER = [-57.9202, -34.8852];
const WB = id => `https://wayback.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/WMTS/1.0.0/default028mm/MapServer/tile/${id}/{z}/{y}/{x}`;

let TANKS = [], FECHAS = [], AUTO = {}, MANUAL = {}; // MANUAL[rel][osm] = [f,...]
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
      const x = t.big ? fillOf(t.id, rel) : null;
      return { type: 'Feature', id: t.id, properties: { id: t.id, d: t.d, big: t.big ? 1 : 0, fixed: t.techo === 'domo' || t.techo === 'fijo' ? 1 : 0, f: x ? x.f : -1, src: x ? x.src : '', lab: x ? Math.round(x.f * 100) + '%' : '' }, geometry: { type: 'Polygon', coordinates: circle(t.lon, t.lat, t.d / 2) } };
    })
  };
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
  center: [-60, -30], zoom: 1.5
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

const FILLCOL = ['interpolate', ['linear'], ['get', 'f'], -1, '#6b7590', 0, '#3b82f6', 0.35, '#22d3ee', 0.65, '#ffb547', 1, '#ff5a45'];

map.on('load', () => boot().catch(e => { console.error(e); $('#kpisub').textContent = 'Error: ' + e.message; }));
async function boot() {
  const [g, f, a] = await Promise.all([
    fetch('data/tanques.geojson?v=1848').then(r => r.json()),
    fetch('data/fechas.json?v=1848').then(r => r.json()),
    fetch('data/auto.json?v=1848').then(r => r.ok ? r.json() : {}).catch(() => ({}))
  ]);
  TANKS = g.features.map(x => ({ id: x.properties.osm_id, d: x.properties.d, lat: x.properties.lat, lon: x.properties.lon, big: x.properties.techo === 'flotante', techo: x.properties.techo }));
  FECHAS = f.filter(x => x.captura).sort((a, b) => a.captura.localeCompare(b.captura));
  AUTO = a; cur = FECHAS.length - 1;
  map.addSource('tk', { type: 'geojson', data: tankGeo() });
  map.addLayer({ id: 'tk-fill', type: 'fill', source: 'tk', filter: ['==', ['get', 'big'], 1], paint: { 'fill-color': FILLCOL, 'fill-opacity': ['case', ['boolean', ['feature-state', 'sel'], false], 0, 0.4] } });
  map.addLayer({ id: 'tk-fix', type: 'fill', source: 'tk', filter: ['==', ['get', 'fixed'], 1], paint: { 'fill-color': '#9aa5bd', 'fill-opacity': 0.12 } });
  map.addLayer({ id: 'tk-line', type: 'line', source: 'tk', paint: { 'line-color': ['case', ['==', ['get', 'big'], 1], FILLCOL, ['==', ['get', 'fixed'], 1], 'rgba(170,195,255,.85)', 'rgba(255,255,255,.3)'], 'line-width': ['case', ['boolean', ['feature-state', 'sel'], false], 1.5, ['==', ['get', 'big'], 1], 2.6, ['==', ['get', 'fixed'], 1], 1.4, 0.8] } });
  map.addLayer({ id: 'tk-glow', type: 'line', source: 'tk', filter: ['==', ['get', 'big'], 1], paint: { 'line-color': FILLCOL, 'line-width': 8, 'line-blur': 6, 'line-opacity': 0.6 } }, 'tk-line');
  (function pulse(t) { if (map.getLayer('tk-glow')) map.setPaintProperty('tk-glow', 'line-width', 6 + 6 * (0.5 + 0.5 * Math.sin(t / 380))); requestAnimationFrame(pulse); })(0);
  map.addLayer({ id: 'tk-lab', type: 'symbol', source: 'tk', minzoom: 15.6, filter: ['==', ['get', 'big'], 1], layout: { 'text-field': ['case', ['boolean', ['feature-state', 'sel'], false], '', ['get', 'lab']], 'text-font': ['Open Sans Semibold'], 'text-size': 13, 'text-allow-overlap': false }, paint: { 'text-color': '#fff', 'text-halo-color': '#000', 'text-halo-width': 1.6 } });
  map.on('click', 'tk-fill', e => openTank(e.features[0].properties.id));
  map.on('click', 'tk-fix', e => { const t = TANKS.find(x => x.id === e.features[0].properties.id); toast(`${TECHO[t.techo]} · Ø ${fmt(t.d, 0)} m`); });
  map.on('mouseenter', 'tk-fill', () => map.getCanvas().style.cursor = 'pointer');
  map.on('mouseleave', 'tk-fill', () => map.getCanvas().style.cursor = '');
  drawChart(); render();
  try { const q = qrcode(0, 'M'); q.addData(location.origin + location.pathname + '?medir=1'); q.make(); $('#qrimg').innerHTML = q.createImgTag(4, 0); } catch (e) {}
  if (new URLSearchParams(location.search).has('medir')) {
    const fl = TANKS.filter(t => t.big); cur = Math.floor(Math.random() * FECHAS.length);
    const t = fl[Math.floor(Math.random() * fl.length)];
    map.jumpTo({ center: [t.lon, t.lat], zoom: 18.4 }); render(); openTank(t.id); stopPlay(); initSupabase(); return;
  }
  const lo = TANKS.map(t => t.lon), la = TANKS.map(t => t.lat), mob = innerWidth < 720;
  const cam = map.cameraForBounds([[Math.min(...lo), Math.min(...la)], [Math.max(...lo), Math.max(...la)]], { padding: mob ? { top: 90, bottom: 300, left: 10, right: 10 } : { top: 60, bottom: 200, left: innerWidth > 1100 ? 340 : 20, right: innerWidth > 1100 ? 320 : 20 } });
  setTimeout(() => map.flyTo({ ...cam, zoom: Math.min(16.6, cam.zoom + (mob ? 0.2 : 0.5)), pitch: 30, bearing: 0, duration: 7000 }), 300);
  setTimeout(() => { cur = 0; render(); startPlay(); }, 4200);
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
  let h = `<defs><linearGradient id="ga" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb547" stop-opacity=".45"/><stop offset="1" stop-color="#ffb547" stop-opacity="0"/></linearGradient></defs>`;
  for (let k = 0; k <= 2; k++) { const v = vmax * k / 2; h += `<line x1="${pad.l}" x2="${W - pad.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="rgba(255,255,255,.08)"/><text x="${pad.l - 6}" y="${Y(v) + 4}" fill="#9aa5bd" font-size="10.5" text-anchor="end">${fmt(v, 1)}M</text>`; }
  for (let y = 2008; y <= 2026; y += 2) { const tx = X(new Date(y + '-01-01').getTime()); if (tx >= pad.l) h += `<text x="${tx}" y="${Hh - 4}" fill="#9aa5bd" font-size="10.5" text-anchor="middle">${y}</text>`; }
  h += `<path d="M${pts[0][0]},${Y(0)} L${pts.map(p => p.join(',')).join(' L')} L${pts[pts.length - 1][0]},${Y(0)} Z" fill="url(#ga)"/>`;
  h += `<polyline points="${pts.map(p => p.join(',')).join(' ')}" fill="none" stroke="#ffb547" stroke-width="2.4" stroke-linejoin="round"/>`;
  S.forEach((s, i) => {
    const m = s.nM > 0, on = i === cur;
    h += `<g data-i="${i}" style="cursor:pointer"><circle cx="${pts[i][0]}" cy="${pts[i][1]}" r="14" fill="transparent"/>` +
      (on ? `<line x1="${pts[i][0]}" x2="${pts[i][0]}" y1="${pad.t}" y2="${Hh - pad.b}" stroke="#fff" stroke-opacity=".35" stroke-dasharray="3 3"/>` : '') +
      `<circle cx="${pts[i][0]}" cy="${pts[i][1]}" r="${on ? 7 : 4.5}" fill="${m ? '#5ee0a0' : '#ffb547'}" stroke="#05070d" stroke-width="2"/></g>`;
  });
  svg.setAttribute('viewBox', `0 0 ${W} ${Hh}`); svg.innerHTML = h;
  svg.querySelectorAll('g[data-i]').forEach(g => g.onclick = () => { stopPlay(); cur = +g.dataset.i; render(); });
}

function render() {
  const x = FECHAS[cur]; if (!x) return;
  const T = totals(x.release_id);
  $('#bbl').textContent = fmt(T.total / 1e6, 2);
  $('#kdate').textContent = new Date(x.captura + 'T12:00').toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' }) + ` · ${x.sensor} ${x.res_m} m`;
  $('#kpisub').innerHTML = `${TANKS.filter(t => t.big).length} techos flotantes de ${TANKS.length} tanques · <span class="pill m">${T.nM} medidos a mano</span> <span class="pill e">${T.nA} por sombra auto</span>`;
  if (cur > 0) {
    const p = totals(FECHAS[cur - 1].release_id), d = (T.total - p.total) / p.total * 100;
    $('#kdelta').innerHTML = `<span style="color:${d >= 0 ? '#5ee0a0' : '#ff7a6b'}">${d >= 0 ? '▲' : '▼'} ${fmt(Math.abs(d), 1)}%</span> <span class="f">vs foto anterior</span>`;
  } else $('#kdelta').textContent = '';
  if (map.getSource('tk')) map.getSource('tk').setData(tankGeo());
  if (map.getLayer('tk-fill')) showImagery(x.release_id);
  drawChart();
  if (sel) openTank(sel, true);
}

function startPlay() { playing = true; $('#play').textContent = '❚❚'; clearInterval(timer); timer = setInterval(() => { cur = (cur + 1) % FECHAS.length; render(); }, 2300); }
function stopPlay() { playing = false; $('#play').textContent = '▶'; clearInterval(timer); }
$('#play').onclick = () => playing ? stopPlay() : startPlay();
addEventListener('resize', drawChart);

// ---------- panel de tanque / medición manual ----------
function openTank(id, keep) {
  const t = TANKS.find(x => x.id === id); if (!t) return;
  if (sel && sel !== id) map.setFeatureState({ source: 'tk', id: sel }, { sel: false });
  sel = id; map.setFeatureState({ source: 'tk', id }, { sel: true });
  const F = FECHAS[cur], x = fillOf(id, F.release_id);
  const side = $('#side'); side.style.display = 'block'; document.body.classList.add('open');
  if (!keep) { stopPlay(); map.flyTo({ center: [t.lon, t.lat], zoom: 18.6, pitch: 0, bearing: 0, duration: 1600, padding: innerWidth < 720 ? { bottom: innerHeight * 0.5 } : { right: 340 } }); }
  const prevOut = side.querySelector('#wout')?.value, prevIn = side.querySelector('#win')?.value;
  side.innerHTML = `<button class="x" onclick="closeTank()">×</button>
   <h3>Tanque OSM ${id}</h3>
   <div class="f">Ø ${fmt(t.d, 0)} m · capacidad ≈ ${fmt(cap(t.d) / 1000, 0)} mil bbl (pared ${H} m supuesta)<br>Foto: ${F.captura} · ${F.sensor}</div>
   <div class="gauge"><div class="tank"><div class="oil" id="g-oil"></div><div class="roof" id="g-roof"></div></div>
   <div><div class="pct" id="g-pct">—</div><div class="f" id="g-src"></div></div></div>
   <div class="f"><b style="color:#eef1f8">Medilo vos:</b> mirá la foto. Ajustá el ancho de la medialuna oscura <b>afuera</b> del tanque y el de la que cae <b>sobre el techo</b>.</div>
   <label>Sombra afuera · W<sub>out</sub> = <b id="vo"></b> m</label><input type="range" id="wout" min="1" max="25" step="0.5" value="${prevOut || 8}">
   <label>Sombra sobre el techo · W<sub>in</sub> = <b id="vi"></b> m</label><input type="range" id="win" min="0" max="25" step="0.5" value="${prevIn || 3}">
   <div class="f" style="margin-top:8px">f = 1 − W<sub>in</sub>/W<sub>out</sub> = <b id="vf"></b> → <b id="vb"></b> bbl</div>
   <button class="btn" id="save">Guardar mi medición</button><button class="btn sec" id="otro">Otro tanque al azar</button>
   <div class="f" style="margin-top:8px">Se guarda en Supabase y aparece en vivo en la pantalla grande.</div>`;
  const upd = () => {
    const o = +$('#wout').value, i = Math.min(+$('#win').value, o), f = 1 - i / o;
    $('#vo').textContent = o; $('#vi').textContent = i; $('#vf').textContent = fmt(f * 100, 0) + '%';
    $('#vb').textContent = fmt(cap(t.d) * f / 1000, 0) + ' mil'; return { o, i, f };
  };
  $('#wout').oninput = $('#win').oninput = upd; upd();
  const g = x ? x.f : null;
  $('#g-pct').textContent = g == null ? 's/d' : Math.round(g * 100) + '%';
  $('#g-src').innerHTML = !x ? 'sin medición para esta foto' : x.src === 'm' ? `<span class="pill m">medido a mano · ${x.n}</span>` : '<span class="pill e">sombra automática (proxy)</span>';
  $('#g-oil').style.height = (g ?? 0) * 100 + '%'; $('#g-roof').style.bottom = (g ?? 0) * 100 + '%';
  $('#save').onclick = () => save(t, upd());
  $('#otro').onclick = () => { const fl = TANKS.filter(t => t.big); cur = Math.floor(Math.random() * FECHAS.length); render(); openTank(fl[Math.floor(Math.random() * fl.length)].id); };
}
function closeTank() { if (sel) map.setFeatureState({ source: 'tk', id: sel }, { sel: false }); sel = null; $('#side').style.display = 'none'; document.body.classList.remove('open'); }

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
  toast(error ? 'Error: ' + error.message : '✅ Medición guardada. ¡Gracias, analista orbital!');
}
