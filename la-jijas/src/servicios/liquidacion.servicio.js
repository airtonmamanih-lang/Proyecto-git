const entorno = require('../configuracion/entorno');
const {
  ErrorNegocio,
  ahoraIso,
  redondearCuota,
  calcularPagoCentavos
} = require('../utilidades/dinero');
const {
  esGanadora,
  validarEstadisticasReales,
  calcularFactorCorrelacion
} = require('../utilidades/reglasApuestas');
const { registrarMovimiento } = require('./billetera.servicio');
const { obtenerPartidoPorId } = require('./partidos.servicio');

/**
 * Recalcula todas las apuestas pendientes vinculadas a un partido recién finalizado o anulado.
 * Maneja correctamente: perdida, ganada, anulada total (reembolso) y anulación parcial (cuota 1.00).
 */
async function recalcularApuestasAfectadas(tx, partidoId) {
  const filasApuestas = await tx.consultar(
    `SELECT DISTINCT a.id, a.usuario_id, a.monto_centavos, a.cuota_total
     FROM apuestas a
     INNER JOIN lineas_apuesta l ON l.apuesta_id = a.id
     WHERE l.partido_id = ? AND a.estado = 'pendiente'`,
    [partidoId]
  );

  const ahora = ahoraIso();
  let liquidadas = 0;

  for (const apuesta of filasApuestas) {
    const lineas = await tx.consultar(
      'SELECT id, partido_id, cuota_congelada, estado FROM lineas_apuesta WHERE apuesta_id = ?',
      [apuesta.id]
    );

    const algunaPerdida = lineas.some(l => l.estado === 'perdida');
    const algunaPendiente = lineas.some(l => l.estado === 'pendiente');

    if (algunaPerdida) {
      await tx.ejecutar(
        "UPDATE apuestas SET estado = 'perdida', pago_final_centavos = 0, liquidado_en = ? WHERE id = ?",
        [ahora, apuesta.id]
      );
      liquidadas++;
      continue;
    }

    if (algunaPendiente) {
      continue; // Todavía faltan partidos por finalizar
    }

    const lineasGanadas = lineas.filter(l => l.estado === 'ganada');

    // Si todas las selecciones fueron anuladas -> reembolso total
    if (lineasGanadas.length === 0) {
      const montoReembolso = Number(apuesta.monto_centavos);
      await tx.ejecutar(
        "UPDATE apuestas SET estado = 'anulada', cuota_total = 1.00, pago_final_centavos = ?, liquidado_en = ? WHERE id = ?",
        [montoReembolso, ahora, apuesta.id]
      );
      await registrarMovimiento(tx, {
        usuarioId: Number(apuesta.usuario_id),
        tipo: 'REEMBOLSO',
        montoCentavos: montoReembolso,
        referenciaTipo: 'apuesta',
        referenciaId: Number(apuesta.id),
        detalle: `Reembolso por anulación del ticket #${apuesta.id}`
      });
      liquidadas++;
      continue;
    }

    // Todas las no anuladas resultaron ganadas -> recalcular cuota efectiva (si hubo alguna línea anulada vale 1.00)
    const huboAnulada = lineas.some(l => l.estado === 'anulada');
    let cuotaFinal = Number(apuesta.cuota_total);

    if (huboAnulada) {
      const conteoPorPartido = new Map();
      let producto = 1;
      for (const lg of lineasGanadas) {
        const pid = Number(lg.partido_id);
        conteoPorPartido.set(pid, (conteoPorPartido.get(pid) || 0) + 1);
        producto *= Number(lg.cuota_congelada);
      }
      for (const cant of conteoPorPartido.values()) {
        producto *= calcularFactorCorrelacion(cant);
      }
      cuotaFinal = redondearCuota(producto);
    }

    const pagoCalculado = Math.min(
      entorno.reglas.pagoMaximoCentavos,
      calcularPagoCentavos(Number(apuesta.monto_centavos), cuotaFinal)
    );

    await tx.ejecutar(
      "UPDATE apuestas SET estado = 'ganada', cuota_total = ?, pago_final_centavos = ?, liquidado_en = ? WHERE id = ?",
      [cuotaFinal, pagoCalculado, ahora, apuesta.id]
    );

    await registrarMovimiento(tx, {
      usuarioId: Number(apuesta.usuario_id),
      tipo: 'PREMIO',
      montoCentavos: pagoCalculado,
      referenciaTipo: 'apuesta',
      referenciaId: Number(apuesta.id),
      detalle: `Premio del ticket ganador #${apuesta.id} (cuota ${cuotaFinal.toFixed(2)})`
    });

    liquidadas++;
  }

  return liquidadas;
}

async function liquidarPartido(bd, partidoId, estadisticasEntrada) {
  const stats = validarEstadisticasReales(estadisticasEntrada);
  const ahora = ahoraIso();

  const resumen = await bd.enTransaccion(async tx => {
    const partido = await tx.obtenerUno(
      'SELECT id, estado FROM partidos WHERE id = ?',
      [Number(partidoId)]
    );
    if (!partido) throw new ErrorNegocio('Partido no encontrado.', 404);
    if (partido.estado === 'finalizado' || partido.estado === 'anulado') {
      throw new ErrorNegocio('Este partido ya fue liquidado o anulado.', 400);
    }

    await tx.ejecutar(
      "UPDATE partidos SET estado = 'finalizado', estadisticas_json = ?, liquidado_en = ? WHERE id = ?",
      [JSON.stringify(stats), ahora, partido.id]
    );

    await tx.ejecutar(
      "UPDATE mercados SET estado = 'liquidado' WHERE partido_id = ?",
      [partido.id]
    );

    const selecciones = await tx.consultar(
      `SELECT s.id, s.clave_seleccion
       FROM selecciones s
       INNER JOIN mercados m ON m.id = s.mercado_id
       WHERE m.partido_id = ?`,
      [partido.id]
    );

    for (const sel of selecciones) {
      const resultado = esGanadora(sel.clave_seleccion, stats) ? 'ganada' : 'perdida';
      await tx.ejecutar('UPDATE selecciones SET resultado = ? WHERE id = ?', [resultado, sel.id]);
      await tx.ejecutar(
        "UPDATE lineas_apuesta SET estado = ? WHERE seleccion_id = ? AND estado = 'pendiente'",
        [resultado, sel.id]
      );
    }

    const apuestasLiquidadas = await recalcularApuestasAfectadas(tx, partido.id);
    return { partidoId: partido.id, apuestasLiquidadas };
  });

  const partido = await obtenerPartidoPorId(bd, resumen.partidoId);
  return { partido, apuestasLiquidadas: resumen.apuestasLiquidadas };
}

async function anularPartido(bd, partidoId) {
  const ahora = ahoraIso();

  const resumen = await bd.enTransaccion(async tx => {
    const partido = await tx.obtenerUno(
      'SELECT id, estado FROM partidos WHERE id = ?',
      [Number(partidoId)]
    );
    if (!partido) throw new ErrorNegocio('Partido no encontrado.', 404);
    if (partido.estado === 'finalizado' || partido.estado === 'anulado') {
      throw new ErrorNegocio('No se puede anular un partido ya finalizado o anulado.', 400);
    }

    await tx.ejecutar(
      "UPDATE partidos SET estado = 'anulado', liquidado_en = ? WHERE id = ?",
      [ahora, partido.id]
    );

    await tx.ejecutar(
      "UPDATE mercados SET estado = 'anulado' WHERE partido_id = ?",
      [partido.id]
    );

    await tx.ejecutar(
      `UPDATE selecciones
       SET resultado = 'anulada'
       WHERE mercado_id IN (SELECT id FROM mercados WHERE partido_id = ?)`,
      [partido.id]
    );

    await tx.ejecutar(
      "UPDATE lineas_apuesta SET estado = 'anulada' WHERE partido_id = ? AND estado = 'pendiente'",
      [partido.id]
    );

    const apuestasAfectadas = await recalcularApuestasAfectadas(tx, partido.id);
    return { partidoId: partido.id, apuestasAfectadas };
  });

  const partido = await obtenerPartidoPorId(bd, resumen.partidoId);
  return { partido, apuestasAfectadas: resumen.apuestasAfectadas };
}

module.exports = {
  liquidarPartido,
  anularPartido
};
