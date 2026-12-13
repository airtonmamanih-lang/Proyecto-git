const entorno = require('../configuracion/entorno');
const { ErrorNegocio, ahoraIso, centavosASoles } = require('../utilidades/dinero');

/**
 * Ejecuta un movimiento contable atómico dentro de una transacción ya abierta (tx).
 * Garantiza que el saldo nunca sea negativo y deja registro inmutable en movimientos_billetera.
 */
async function registrarMovimiento(tx, {
  usuarioId,
  tipo,
  montoCentavos,
  referenciaTipo = null,
  referenciaId = null,
  detalle = ''
}) {
  const monto = Math.trunc(Number(montoCentavos));
  if (!Number.isFinite(monto) || monto === 0) {
    throw new ErrorNegocio('El monto del movimiento debe ser distinto de cero.', 400);
  }

  let resUpdate;
  if (monto < 0) {
    const requerido = Math.abs(monto);
    resUpdate = await tx.ejecutar(
      'UPDATE usuarios SET saldo_centavos = saldo_centavos - ? WHERE id = ? AND saldo_centavos >= ?',
      [requerido, usuarioId, requerido]
    );
    if (resUpdate.cambios === 0) {
      throw new ErrorNegocio('Saldo insuficiente para completar esta operación.', 400);
    }
  } else {
    resUpdate = await tx.ejecutar(
      'UPDATE usuarios SET saldo_centavos = saldo_centavos + ? WHERE id = ?',
      [monto, usuarioId]
    );
    if (resUpdate.cambios === 0) {
      throw new ErrorNegocio('Usuario no encontrado.', 404);
    }
  }

  const usuario = await tx.obtenerUno(
    'SELECT saldo_centavos FROM usuarios WHERE id = ?',
    [usuarioId]
  );

  const saldoPosterior = Number(usuario.saldo_centavos);
  const creadoEn = ahoraIso();

  const resMov = await tx.ejecutar(
    `INSERT INTO movimientos_billetera
      (usuario_id, tipo, monto_centavos, saldo_posterior_centavos, referencia_tipo, referencia_id, detalle, creado_en)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [usuarioId, tipo, monto, saldoPosterior, referenciaTipo, referenciaId, String(detalle || '').slice(0, 250), creadoEn]
  );

  return {
    id: resMov.ultimoId,
    saldoCentavos: saldoPosterior,
    saldoSoles: centavosASoles(saldoPosterior)
  };
}

async function listarMovimientos(bd, usuarioId, limite = 60) {
  const tope = Math.min(200, Math.max(1, parseInt(limite, 10) || 60));
  const filas = await bd.consultar(
    `SELECT id, tipo, monto_centavos, saldo_posterior_centavos, referencia_tipo, referencia_id, detalle, creado_en
     FROM movimientos_billetera
     WHERE usuario_id = ?
     ORDER BY id DESC
     LIMIT ?`,
    [usuarioId, tope]
  );

  return filas.map(f => ({
    id: f.id,
    tipo: f.tipo,
    montoCentavos: Number(f.monto_centavos),
    montoSoles: centavosASoles(f.monto_centavos),
    saldoPosteriorCentavos: Number(f.saldo_posterior_centavos),
    saldoPosteriorSoles: centavosASoles(f.saldo_posterior_centavos),
    referenciaTipo: f.referencia_tipo,
    referenciaId: f.referencia_id,
    detalle: f.detalle,
    creadoEn: f.creado_en
  }));
}

async function solicitarRecargaDemo(bd, usuarioId) {
  const { recargaDemoMontoCentavos, recargaDemoUmbralCentavos } = entorno.reglas;

  return bd.enTransaccion(async tx => {
    const usuario = await tx.obtenerUno(
      'SELECT id, saldo_centavos FROM usuarios WHERE id = ?',
      [usuarioId]
    );
    if (!usuario) throw new ErrorNegocio('Usuario no encontrado.', 404);

    if (Number(usuario.saldo_centavos) >= recargaDemoUmbralCentavos) {
      throw new ErrorNegocio(
        `La recarga virtual solo está disponible cuando tu saldo es menor a S/ ${centavosASoles(recargaDemoUmbralCentavos).toFixed(2)}.`,
        400
      );
    }

    const pendientes = await tx.obtenerUno(
      "SELECT COUNT(*) AS total FROM apuestas WHERE usuario_id = ? AND estado = 'pendiente'",
      [usuarioId]
    );
    if (Number(pendientes.total) > 0) {
      throw new ErrorNegocio('No puedes solicitar recarga virtual mientras tengas apuestas pendientes.', 400);
    }

    return registrarMovimiento(tx, {
      usuarioId,
      tipo: 'RECARGA_DEMO',
      montoCentavos: recargaDemoMontoCentavos,
      detalle: 'Recarga de saldo virtual demo'
    });
  });
}

async function ajustarSaldoAdmin(bd, { usuarioId, montoCentavos, detalle }) {
  return bd.enTransaccion(async tx => {
    return registrarMovimiento(tx, {
      usuarioId,
      tipo: 'AJUSTE_ADMIN',
      montoCentavos,
      referenciaTipo: 'admin',
      detalle: detalle || 'Ajuste manual por administrador'
    });
  });
}

module.exports = {
  registrarMovimiento,
  listarMovimientos,
  solicitarRecargaDemo,
  ajustarSaldoAdmin
};
