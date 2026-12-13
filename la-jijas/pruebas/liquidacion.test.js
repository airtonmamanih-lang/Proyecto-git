const test = require('node:test');
const assert = require('node:assert/strict');

const { crearAdaptador, inicializarEsquema } = require('../src/bd/adaptador');
const { registrarUsuario, obtenerUsuarioPorId } = require('../src/servicios/autenticacion.servicio');
const { crearLiga, crearPartido, eliminarPartido } = require('../src/servicios/partidos.servicio');
const { crearApuesta, listarApuestasUsuario, retirarApuesta } = require('../src/servicios/apuestas.servicio');
const { liquidarPartido, anularPartido } = require('../src/servicios/liquidacion.servicio');
const { listarMovimientos } = require('../src/servicios/billetera.servicio');

async function crearEntornoPrueba() {
  const bd = crearAdaptador({ motor: 'sqlite', sqliteRuta: ':memory:' });
  await inicializarEsquema(bd);
  const liga = await crearLiga(bd, { nombre: 'Copa Prueba', deporte: 'futbol' });
  const { usuario } = await registrarUsuario(
    bd,
    { nombreUsuario: 'jugador1', correo: 'j1@test.local', clave: 'Password123' },
    { bonoCentavos: 100000 } // S/ 1000.00
  );
  return { bd, liga, usuario };
}

test('liquidación real: gana apuesta simple, paga premio y mantiene invariante contable', async () => {
  const { bd, liga, usuario } = await crearEntornoPrueba();
  try {
    const partido = await crearPartido(bd, {
      ligaId: liga.id,
      equipoLocal: 'FISI FC',
      equipoVisitante: 'Derecho FC',
      fechaInicio: new Date(Date.now() + 3600 * 1000).toISOString(),
      favoritismo: 'local'
    });

    const mkX12 = partido.mercados.find(m => m.claveMercado === 'x12');
    const selLocal = mkX12.selecciones.find(s => s.claveSeleccion === 'x12:1');

    const apuesta = await crearApuesta(bd, usuario.id, {
      montoSoles: 100,
      seleccionIds: [selLocal.id]
    });

    // No debe permitir borrar un partido que ya tiene apuestas
    await assert.rejects(() => eliminarPartido(bd, partido.id));

    await liquidarPartido(bd, partido.id, {
      gh: 3, ga: 1, fhh: 1, fha: 0,
      ch: 5, ca: 3, fhch: 2, fhca: 1,
      yh: 1, ya: 2, fhyh: 0, fhya: 1,
      sh: 6, sa: 3
    });

    const [ticket] = await listarApuestasUsuario(bd, usuario.id);
    assert.equal(ticket.estado, 'ganada');

    const perfil = await obtenerUsuarioPorId(bd, usuario.id);
    const esperadoCentavos = 100000 - 10000 + Math.round(10000 * apuesta.cuotaTotal);
    assert.equal(perfil.saldoCentavos, esperadoCentavos);

    // Invariante contable: la suma de movimientos_billetera debe igualar exactamente al saldo
    const movs = await listarMovimientos(bd, usuario.id, 100);
    const sumaMovs = movs.reduce((acc, m) => acc + m.montoCentavos, 0);
    assert.equal(sumaMovs, perfil.saldoCentavos);
  } finally {
    await bd.cerrar();
  }
});

test('anulación parcial en combinada convierte la línea anulada en cuota 1.00 y liquida la restante', async () => {
  const { bd, liga, usuario } = await crearEntornoPrueba();
  try {
    const p1 = await crearPartido(bd, {
      ligaId: liga.id,
      equipoLocal: 'Equipo A',
      equipoVisitante: 'Equipo B',
      fechaInicio: new Date(Date.now() + 3600 * 1000).toISOString()
    });
    const p2 = await crearPartido(bd, {
      ligaId: liga.id,
      equipoLocal: 'Equipo C',
      equipoVisitante: 'Equipo D',
      fechaInicio: new Date(Date.now() + 3600 * 1000).toISOString()
    });

    const s1 = p1.mercados.find(m => m.claveMercado === 'x12').selecciones.find(s => s.claveSeleccion === 'x12:1');
    const s2 = p2.mercados.find(m => m.claveMercado === 'x12').selecciones.find(s => s.claveSeleccion === 'x12:1');

    await crearApuesta(bd, usuario.id, { montoSoles: 50, seleccionIds: [s1.id, s2.id] });

    // Se anula p2 y gana p1
    await anularPartido(bd, p2.id);
    await liquidarPartido(bd, p1.id, {
      gh: 2, ga: 0, fhh: 1, fha: 0,
      ch: 5, ca: 2, fhch: 2, fhca: 1,
      yh: 1, ya: 1, fhyh: 0, fhya: 1,
      sh: 5, sa: 1
    });

    const [ticket] = await listarApuestasUsuario(bd, usuario.id);
    assert.equal(ticket.estado, 'ganada');
    assert.equal(ticket.cuotaTotal, s1.cuota);
  } finally {
    await bd.cerrar();
  }
});

test('cashout (retiro anticipado) devuelve 90% del monto antes del inicio del partido', async () => {
  const { bd, liga, usuario } = await crearEntornoPrueba();
  try {
    const p = await crearPartido(bd, {
      ligaId: liga.id,
      equipoLocal: 'Local',
      equipoVisitante: 'Visita',
      fechaInicio: new Date(Date.now() + 3600 * 1000).toISOString()
    });
    const sel = p.mercados.find(m => m.claveMercado === 'x12').selecciones[0];
    const ap = await crearApuesta(bd, usuario.id, { montoSoles: 100, seleccionIds: [sel.id] });

    const retiro = await retirarApuesta(bd, usuario.id, ap.apuestaId);
    assert.equal(retiro.montoRetiroSoles, 90);
    assert.equal(retiro.saldoSoles, 990);
  } finally {
    await bd.cerrar();
  }
});
