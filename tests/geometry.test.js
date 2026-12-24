const test = require('node:test');
const assert = require('node:assert/strict');
const G = require('../lib/geometry.js');

const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} no está a ${tol} de ${b}`);

test('fillFraction: tanque vacío, lleno y mitad', () => {
  assert.equal(G.fillFraction(10, 10), 0);
  assert.equal(G.fillFraction(10, 0), 1);
  assert.equal(G.fillFraction(10, 5), 0.5);
});

test('fillFraction: acota W_in al rango válido y rechaza W_out <= 0', () => {
  assert.equal(G.fillFraction(10, 25), 0);
  assert.equal(G.fillFraction(10, -3), 1);
  assert.throws(() => G.fillFraction(0, 1), RangeError);
});

test('fillFraction es independiente de la elevación del sol', () => {
  for (const el of [30, 45, 60]) {
    const H = G.WALL_H, h = 4; // el techo está 4 m por debajo del borde
    const wOut = H / Math.tan((el * Math.PI) / 180), wIn = (H - (H - h)) / Math.tan((el * Math.PI) / 180);
    near(G.fillFraction(wOut, wIn), 1 - h / H, 1e-9);
  }
});

test('capacityBbl: Ø 80 m, pared 16 m ≈ 506 mil bbl', () => {
  near(G.capacityBbl(80) / 1000, 505.9, 0.5);
  assert.equal(G.capacityBbl(0), 0);
});

test('expectedWOut = H / tan(el)', () => {
  near(G.expectedWOut(45), 16, 1e-9);
  near(G.expectedWOut(30, 10), 17.32, 0.01);
});

test('sunPos en La Plata: invierno austral baja, verano austral alto', () => {
  const lat = -34.885;
  const jun = G.sunPos('2024-06-21', lat), dec = G.sunPos('2024-12-21', lat);
  assert.ok(jun.el > 15 && jun.el < 35, `jun el=${jun.el}`);
  assert.ok(dec.el > 55 && dec.el < 75, `dec el=${dec.el}`);
  // hemisferio sur, mañana: el sol sale por el nordeste/este
  assert.ok(jun.az > 0 && jun.az < 90, `jun az=${jun.az}`);
});

test('sunPos: al mediodía solar en el ecuador en equinoccio el sol está casi cenital', () => {
  const s = G.sunPos('2024-03-20', 0, 12);
  near(s.el, 90, 1.5);
});

test('offset: 111 km al norte ≈ +1° de latitud; este aumenta la longitud', () => {
  const [lon, lat] = G.offset(-58, -35, 110540, 0);
  near(lat, -34, 1e-6); near(lon, -58, 1e-6);
  const [lon2] = G.offset(-58, -35, 100, 90);
  assert.ok(lon2 > -58);
});
