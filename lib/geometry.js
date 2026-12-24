// Geometría de sombras y volumen de tanques (funciones puras, sin DOM).
// Se carga en el navegador como `SombraGeo` y en Node con require().
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else /** @type {any} */ (root).SombraGeo = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const BBL_PER_M3 = 6.2898;
  const WALL_H = 16; // altura supuesta de pared (m)
  const SOLAR_HOUR = 10.5; // hora de captura supuesta (hora solar local)

  /**
   * Capacidad de un tanque cilíndrico en barriles.
   * @param {number} diameterM diámetro en metros
   * @param {number} [wallH] altura de pared en metros
   * @returns {number}
   */
  function capacityBbl(diameterM, wallH = WALL_H) {
    return Math.PI * (diameterM / 2) ** 2 * wallH * BBL_PER_M3;
  }

  /**
   * Llenado f = 1 − W_in / W_out. La elevación del sol se cancela al dividir las dos sombras.
   * @param {number} wOut ancho de la sombra exterior (m), > 0
   * @param {number} wIn ancho de la sombra sobre el techo flotante (m), >= 0
   * @returns {number} fracción entre 0 y 1
   */
  function fillFraction(wOut, wIn) {
    if (!(wOut > 0)) throw new RangeError('wOut debe ser > 0');
    const f = 1 - Math.min(Math.max(wIn, 0), wOut) / wOut;
    return f;
  }

  /**
   * Ancho esperado de la sombra exterior para una pared de altura H: W_out = H / tan(elevación).
   * @param {number} elevationDeg elevación solar en grados (> 0)
   * @param {number} [wallH]
   */
  function expectedWOut(elevationDeg, wallH = WALL_H) {
    return wallH / Math.tan((elevationDeg * Math.PI) / 180);
  }

  /**
   * Posición del sol a una hora solar fija (aprox. de Spencer para la declinación).
   * @param {string} dateStr fecha ISO `YYYY-MM-DD`
   * @param {number} lat latitud en grados
   * @param {number} [solarHour] hora solar local
   * @returns {{el: number, az: number}} elevación y azimut (desde el norte, horario), en grados
   */
  function sunPos(dateStr, lat, solarHour = SOLAR_HOUR) {
    const d = new Date(dateStr + 'T00:00:00Z');
    const doy = Math.floor((d.getTime() - Date.UTC(d.getUTCFullYear(), 0, 0)) / 864e5);
    const g = ((2 * Math.PI) / 365) * (doy - 1);
    const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
    const ha = ((solarHour - 12) * 15 * Math.PI) / 180;
    const la = (lat * Math.PI) / 180;
    const el = Math.asin(Math.sin(la) * Math.sin(decl) + Math.cos(la) * Math.cos(decl) * Math.cos(ha));
    const az = Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(la) - Math.tan(decl) * Math.cos(la)) + Math.PI;
    return { el: (el * 180) / Math.PI, az: ((az * 180) / Math.PI) % 360 };
  }

  /**
   * Desplaza un punto `m` metros hacia el azimut dado (aprox. plana, válida a escala de un tanque).
   * @param {number} lon
   * @param {number} lat
   * @param {number} m metros
   * @param {number} azDeg azimut en grados desde el norte
   * @returns {[number, number]} [lon, lat]
   */
  function offset(lon, lat, m, azDeg) {
    const a = (azDeg * Math.PI) / 180;
    return [lon + (m * Math.sin(a)) / (111320 * Math.cos((lat * Math.PI) / 180)), lat + (m * Math.cos(a)) / 110540];
  }

  return { BBL_PER_M3, WALL_H, SOLAR_HOUR, capacityBbl, fillFraction, expectedWOut, sunPos, offset };
});
