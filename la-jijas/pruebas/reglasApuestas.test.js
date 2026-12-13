const test = require('node:test');
const assert = require('node:assert/strict');

const {
  esGanadora,
  validarEstadisticasReales,
  simularEstadisticasCoherentes,
  validarCompatibilidadBetBuilder,
  calcularFactorCorrelacion
} = require('../src/utilidades/reglasApuestas');

const { solesACentavos, centavosASoles } = require('../src/utilidades/dinero');

test('dinero: convierte soles a centavos con precisión y rechaza más de 2 decimales', () => {
  assert.equal(solesACentavos(10.5), 1050);
  assert.equal(solesACentavos('0.10'), 10);
  assert.equal(centavosASoles(1050), 10.5);
  assert.throws(() => solesACentavos(0.001));
  assert.throws(() => solesACentavos('abc'));
});

test('estadísticas reales: rechaza datos imposibles (goles 1T > total o tiros < goles)', () => {
  assert.throws(() => validarEstadisticasReales({
    gh: 1, ga: 0, fhh: 2, fha: 0,
    ch: 4, ca: 3, fhch: 2, fhca: 1,
    yh: 2, ya: 1, fhyh: 1, fhya: 0,
    sh: 4, sa: 2
  }));

  assert.throws(() => validarEstadisticasReales({
    gh: 3, ga: 1, fhh: 1, fha: 0,
    ch: 4, ca: 3, fhch: 2, fhca: 1,
    yh: 2, ya: 1, fhyh: 1, fhya: 0,
    sh: 2, sa: 2 // imposible: 3 goles con 2 tiros al arco
  }));
});

test('simularEstadisticasCoherentes siempre produce estadísticas válidas', () => {
  for (let i = 0; i < 50; i++) {
    const stats = simularEstadisticasCoherentes();
    assert.doesNotThrow(() => validarEstadisticasReales(stats));
    assert.ok(stats.sh >= stats.gh);
    assert.ok(stats.sa >= stats.ga);
  }
});

test('esGanadora evalúa correctamente todos los tipos de mercado', () => {
  const stats = {
    gh: 2, ga: 1, fhh: 1, fha: 1,
    ch: 6, ca: 4, fhch: 3, fhca: 2,
    yh: 2, ya: 3, fhyh: 1, fhya: 1,
    sh: 5, sa: 3
  };

  assert.equal(esGanadora('x12:1', stats), true);
  assert.equal(esGanadora('x12:x', stats), false);
  assert.equal(esGanadora('dc:1x', stats), true);
  assert.equal(esGanadora('dc:x2', stats), false);
  assert.equal(esGanadora('goals:o2.5', stats), true);
  assert.equal(esGanadora('goals:u2.5', stats), false);
  assert.equal(esGanadora('btts:y', stats), true);
  assert.equal(esGanadora('bothcards:y', stats), true);
  assert.equal(esGanadora('fh1x2:x', stats), true);
  assert.equal(esGanadora('hcp:h-0.5', stats), true);
  assert.equal(esGanadora('hcp:h-1.5', stats), false);
  assert.equal(esGanadora('oddeven:o', stats), true);
  assert.equal(esGanadora('corners:o9.5', stats), true);
  assert.equal(esGanadora('shots:o7.5', stats), true);
});

test('Bet Builder bloquea combinaciones contradictorias y acepta compatibles', () => {
  assert.throws(() => validarCompatibilidadBetBuilder(['x12:x', 'hcp:h-1.5']));
  assert.throws(() => validarCompatibilidadBetBuilder(['goals:u0.5', 'btts:y']));
  assert.throws(() => validarCompatibilidadBetBuilder(['goals:u1.5', 'hgoals:o1.5']));
  assert.throws(() => validarCompatibilidadBetBuilder(['x12:1', 'dc:x2']));
  assert.throws(() => validarCompatibilidadBetBuilder(['cards:u1.5', 'bothcards:y']));

  assert.doesNotThrow(() => validarCompatibilidadBetBuilder(['x12:1', 'goals:o2.5', 'corners:o9.5']));
  assert.ok(calcularFactorCorrelacion(3) < 1);
  assert.equal(calcularFactorCorrelacion(1), 1);
});
