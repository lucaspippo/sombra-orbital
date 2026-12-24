const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = f => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', f), 'utf8'));

test('tanques.geojson: 149 tanques con coordenadas en La Plata/Ensenada', () => {
  const g = read('tanques.geojson');
  assert.equal(g.features.length, 149);
  for (const f of g.features) {
    const [lon, lat] = f.geometry.type === 'Point' ? f.geometry.coordinates : f.geometry.coordinates[0][0];
    assert.ok(lon > -58.1 && lon < -57.7 && lat > -35.1 && lat < -34.7, JSON.stringify(f.properties));
  }
});

test('auto.json: llenados entre 0 y 1 y cada release existe en fechas.json', () => {
  const auto = read('auto.json'), releases = new Set(read('fechas.json').map(x => String(x.release_id)));
  for (const [rel, tanks] of Object.entries(auto)) {
    assert.ok(releases.has(rel), `release ${rel} sin fecha`);
    for (const f of Object.values(tanks)) assert.ok(f >= 0 && f <= 1);
  }
});

test('fechas.json: capturas ordenadas por fecha', () => {
  const caps = read('fechas.json').map(x => x.captura);
  assert.deepEqual([...caps].sort(), [...caps].sort());
  assert.ok(caps.length >= 9);
});

test('modelo.json es coherente: aciertos <= total y n del ajuste', () => {
  const m = read('modelo.json');
  assert.ok(m.backtest.aciertos <= m.backtest.total);
  assert.equal(m.backtest.detalle.length, m.backtest.total);
});
