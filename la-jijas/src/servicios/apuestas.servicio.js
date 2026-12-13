const entorno = require('../configuracion/entorno');
const {
  ErrorNegocio,
  solesACentavos,
  centavosASoles,
  redondearCuota,
  calcularPagoCentavos,
  ahoraIso
} = require('../utilidades/dinero');
const {
  validarCompatibilidadBetBuilder,
  calcularFactorCorrelacion
} = require('../utilidades/reglasApuestas');
const { registrarMovimiento } = require('./billetera.servicio');

function calcularCuotaCombinadaConCorrelacion(lineas) {
  const conteoPorPartido = new Map();
  let producto = 1;

  for (const l of lineas) {
    const pid = Number(l.partidoId);
    conteoPorPartido.set(pid, (conteoPorPartido.get(pid) || 0) + 1);
    producto *= Number(l.cuota);
  }

  for (const cantidad of conteoPorPartido.values()) {
    producto *= calcularFactorCorrelacion(cantidad);
  }

  return redondearCuota(producto);
}

async function crearApuesta(bd, usuarioId, { montoSoles, seleccionIds }) {
  const montoCentavos = solesACentavos(montoSoles);
  const { apuestaMinimaCentavos, apuestaMaximaCentavos, pagoMaximoCentavos } = entorno.reglas;

  if (montoCentavos < apuestaMinimaCentavos) {
    throw new ErrorNegocio(`El monto mínimo por apuesta es S/ ${centavosASoles(apuestaMinimaCentavos).toFixed(2)}.`, 400);
  }
  if (montoCentavos > apuestaMaximaCentavos) {
    throw new ErrorNegocio(`El monto máximo por apuesta es S/ ${centavosASoles(apuestaMaximaCentavos).toFixed(2)}.`, 400);
  }

  if (!Array.isArray(seleccionIds) || seleccionIds.length === 0) {
    throw new ErrorNegocio('El cupón no puede estar vacío.', 400);
  }
  if (seleccionIds.length > 25) {
    throw new ErrorNegocio('Un cupón puede tener como máximo 25 selecciones.', 400);
  }

  const idsLimpios = [...new Set(seleccionIds.map(Number).filter(n => Number.isInteger(n) && n > 0))];
  if (idsLimpios.length !== seleccionIds.length) {
    throw new ErrorNegocio('Hay selecciones inválidas o duplicadas en el cupón.', 400);
  }

  return bd.enTransaccion(async tx => {
    const placeholders = idsLimpios.map(() => '?').join(',');
    const filas = await tx.consultar(
      `SELECT
         s.id AS seleccion_id,
         s.clave_seleccion,
         s.etiqueta AS seleccion_etiqueta,
         s.cuota,
         s.resultado,
         m.id AS mercado_id,
         m.clave_mercado,
         m.nombre AS mercado_nombre,
         m.estado AS mercado_estado,
         p.id AS partido_id,
         p.equipo_local,
         p.equipo_visitante,
         p.fecha_inicio,
         p.estado AS partido_estado
       FROM selecciones s
       INNER JOIN mercados m ON m.id = s.mercado_id
       INNER JOIN partidos p ON p.id = m.partido_id
       WHERE s.id IN (${placeholders})`,
      idsLimpios
    );

    if (filas.length !== idsLimpios.length) {
      throw new ErrorNegocio('Una o más selecciones ya no existen.', 400);
    }

    const ahora = Date.now();
    const clavesPorPartido = new Map();
    const lineasPreparadas = [];

    for (const f of filas) {
      if (f.partido_estado !== 'programado') {
        throw new ErrorNegocio(`El partido ${f.equipo_local} vs ${f.equipo_visitante} ya no acepta apuestas.`, 400);
      }
      if (new Date(f.fecha_inicio).getTime() <= ahora) {
        throw new ErrorNegocio(`El partido ${f.equipo_local} vs ${f.equipo_visitante} ya inició y cerró apuestas.`, 400);
      }
      if (f.mercado_estado !== 'abierto') {
        throw new ErrorNegocio(`El mercado "${f.mercado_nombre}" se encuentra suspendido.`, 400);
      }
      if (f.resultado !== 'pendiente') {
        throw new ErrorNegocio(`La selección "${f.seleccion_etiqueta}" ya fue liquidada.`, 400);
      }

      const pid = Number(f.partido_id);
      if (!clavesPorPartido.has(pid)) clavesPorPartido.set(pid, []);
      clavesPorPartido.get(pid).push(f.clave_seleccion);

      lineasPreparadas.push({
        partidoId: pid,
        mercadoId: Number(f.mercado_id),
        seleccionId: Number(f.seleccion_id),
        claveSeleccion: f.clave_seleccion,
        cuota: Number(f.cuota),
        partidoEtiqueta: `${f.equipo_local} vs ${f.equipo_visitante}`,
        mercadoNombre: f.mercado_nombre,
        seleccionEtiqueta: f.seleccion_etiqueta
      });
    }

    // Valida compatibilidad Bet Builder en cada partido con más de una selección
    let usaBetBuilder = false;
    for (const claves of clavesPorPartido.values()) {
      if (claves.length > 1) {
        usaBetBuilder = true;
        validarCompatibilidadBetBuilder(claves);
      }
    }

    const tipoApuesta =
      lineasPreparadas.length === 1
        ? 'simple'
        : usaBetBuilder
          ? 'bet_builder'
          : 'combinada';

    const cuotaTotal = calcularCuotaCombinadaConCorrelacion(lineasPreparadas);
    const pagoPotencialCentavos = calcularPagoCentavos(montoCentavos, cuotaTotal);

    if (pagoPotencialCentavos > pagoMaximoCentavos) {
      throw new ErrorNegocio(
        `El pago potencial (S/ ${centavosASoles(pagoPotencialCentavos).toFixed(2)}) supera el máximo permitido de S/ ${centavosASoles(pagoMaximoCentavos).toFixed(2)}.`,
        400
      );
    }

    const creadoEn = ahoraIso();
    const resApuesta = await tx.ejecutar(
      `INSERT INTO apuestas
        (usuario_id, tipo_apuesta, monto_centavos, cuota_total, pago_potencial_centavos, pago_final_centavos, estado, creado_en)
       VALUES (?, ?, ?, ?, ?, 0, 'pendiente', ?)`,
      [usuarioId, tipoApuesta, montoCentavos, cuotaTotal, pagoPotencialCentavos, creadoEn]
    );

    const apuestaId = resApuesta.ultimoId;

    for (const l of lineasPreparadas) {
      await tx.ejecutar(
        `INSERT INTO lineas_apuesta
          (apuesta_id, partido_id, mercado_id, seleccion_id, clave_seleccion, cuota_congelada, partido_etiqueta, mercado_nombre, seleccion_etiqueta, estado)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pendiente')`,
        [
          apuestaId,
          l.partidoId,
          l.mercadoId,
          l.seleccionId,
          l.claveSeleccion,
          l.cuota,
          l.partidoEtiqueta,
          l.mercadoNombre,
          l.seleccionEtiqueta
        ]
      );
    }

    const mov = await registrarMovimiento(tx, {
      usuarioId,
      tipo: 'APUESTA',
      montoCentavos: -montoCentavos,
      referenciaTipo: 'apuesta',
      referenciaId: apuestaId,
      detalle: `Ticket #${apuestaId} (${tipoApuesta.replace('_', ' ')}, ${lineasPreparadas.length} sel.)`
    });

    return {
      apuestaId,
      tipoApuesta,
      montoSoles: centavosASoles(montoCentavos),
      cuotaTotal,
      pagoPotencialSoles: centavosASoles(pagoPotencialCentavos),
      saldoSoles: mov.saldoSoles
    };
  });
}

async function listarApuestasUsuario(bd, usuarioId, { estado = 'todas' } = {}) {
  const params = [usuarioId];
  let filtroEstado = '';
  if (estado && estado !== 'todas') {
    filtroEstado = 'AND estado = ?';
    params.push(estado);
  }

  const apuestas = await bd.consultar(
    `SELECT * FROM apuestas
     WHERE usuario_id = ? ${filtroEstado}
     ORDER BY id DESC
     LIMIT 100`,
    params
  );

  if (!apuestas.length) return [];

  const ids = apuestas.map(a => Number(a.id));
  const placeholders = ids.map(() => '?').join(',');
  const lineas = await bd.consultar(
    `SELECT l.*, p.estado AS partido_estado, p.fecha_inicio
     FROM lineas_apuesta l
     INNER JOIN partidos p ON p.id = l.partido_id
     WHERE l.apuesta_id IN (${placeholders})
     ORDER BY l.id ASC`,
    ids
  );

  const lineasPorApuesta = new Map();
  for (const l of lineas) {
    const aid = Number(l.apuesta_id);
    if (!lineasPorApuesta.has(aid)) lineasPorApuesta.set(aid, []);
    lineasPorApuesta.get(aid).push({
      id: Number(l.id),
      partidoId: Number(l.partido_id),
      claveSeleccion: l.clave_seleccion,
      cuotaCongelada: Number(l.cuota_congelada),
      partidoEtiqueta: l.partido_etiqueta,
      mercadoNombre: l.mercado_nombre,
      seleccionEtiqueta: l.seleccion_etiqueta,
      estado: l.estado,
      partidoEstado: l.partido_estado,
      fechaInicio: l.fecha_inicio
    });
  }

  const ahora = Date.now();
  return apuestas.map(a => {
    const legs = lineasPorApuesta.get(Number(a.id)) || [];
    const puedeRetirar =
      a.estado === 'pendiente' &&
      legs.length > 0 &&
      legs.every(l => l.partidoEstado === 'programado' && new Date(l.fechaInicio).getTime() > ahora);

    const montoRetiroCentavos = puedeRetirar ? Math.round(Number(a.monto_centavos) * 0.90) : 0;

    return {
      id: Number(a.id),
      tipoApuesta: a.tipo_apuesta,
      montoCentavos: Number(a.monto_centavos),
      montoSoles: centavosASoles(a.monto_centavos),
      cuotaTotal: Number(a.cuota_total),
      pagoPotencialSoles: centavosASoles(a.pago_potencial_centavos),
      pagoFinalSoles: centavosASoles(a.pago_final_centavos),
      estado: a.estado,
      creadoEn: a.creado_en,
      liquidadoEn: a.liquidado_en || null,
      puedeRetirar,
      montoRetiroSoles: centavosASoles(montoRetiroCentavos),
      lineas: legs
    };
  });
}

async function retirarApuesta(bd, usuarioId, apuestaId) {
  return bd.enTransaccion(async tx => {
    const apuesta = await tx.obtenerUno(
      'SELECT * FROM apuestas WHERE id = ? AND usuario_id = ?',
      [Number(apuestaId), usuarioId]
    );
    if (!apuesta) throw new ErrorNegocio('Apuesta no encontrada.', 404);
    if (apuesta.estado !== 'pendiente') {
      throw new ErrorNegocio('Solo se puede aplicar retiro anticipado (cashout) a apuestas pendientes.', 400);
    }

    const lineas = await tx.consultar(
      `SELECT l.id, p.estado AS partido_estado, p.fecha_inicio
       FROM lineas_apuesta l
       INNER JOIN partidos p ON p.id = l.partido_id
       WHERE l.apuesta_id = ?`,
      [apuesta.id]
    );

    const ahora = Date.now();
    const elegible = lineas.every(
      l => l.partido_estado === 'programado' && new Date(l.fecha_inicio).getTime() > ahora
    );
    if (!elegible) {
      throw new ErrorNegocio('El retiro anticipado ya no está disponible porque uno de los partidos inició o cerró.', 400);
    }

    const montoRetiroCentavos = Math.round(Number(apuesta.monto_centavos) * 0.90);
    const ahoraStr = ahoraIso();

    await tx.ejecutar(
      "UPDATE apuestas SET estado = 'retirada', pago_final_centavos = ?, liquidado_en = ? WHERE id = ?",
      [montoRetiroCentavos, ahoraStr, apuesta.id]
    );

    const mov = await registrarMovimiento(tx, {
      usuarioId,
      tipo: 'RETIRO',
      montoCentavos: montoRetiroCentavos,
      referenciaTipo: 'apuesta',
      referenciaId: apuesta.id,
      detalle: `Retiro anticipado (Cashout 90%) del ticket #${apuesta.id}`
    });

    return {
      apuestaId: apuesta.id,
      montoRetiroSoles: centavosASoles(montoRetiroCentavos),
      saldoSoles: mov.saldoSoles
    };
  });
}

async function obtenerClasificacion(bd, limite = 20) {
  const tope = Math.min(50, Math.max(1, parseInt(limite, 10) || 20));
  const filas = await bd.consultar(
    `SELECT
       u.id,
       u.nombre_usuario,
       u.saldo_centavos,
       COUNT(a.id) AS total_apuestas,
       SUM(CASE WHEN a.estado = 'ganada' THEN 1 ELSE 0 END) AS ganadas,
       SUM(CASE WHEN a.estado = 'perdida' THEN 1 ELSE 0 END) AS perdidas
     FROM usuarios u
     LEFT JOIN apuestas a ON a.usuario_id = u.id
     WHERE u.estado = 'activo'
     GROUP BY u.id, u.nombre_usuario, u.saldo_centavos
     ORDER BY u.saldo_centavos DESC, ganadas DESC
     LIMIT ?`,
    [tope]
  );

  return filas.map((f, idx) => {
    const ganadas = Number(f.ganadas || 0);
    const perdidas = Number(f.perdidas || 0);
    const decididas = ganadas + perdidas;
    return {
      posicion: idx + 1,
      nombreUsuario: f.nombre_usuario,
      saldoSoles: centavosASoles(f.saldo_centavos),
      totalApuestas: Number(f.total_apuestas || 0),
      ganadas,
      perdidas,
      efectividad: decididas > 0 ? Math.round((ganadas / decididas) * 100) : 0
    };
  });
}

module.exports = {
  calcularCuotaCombinadaConCorrelacion,
  crearApuesta,
  listarApuestasUsuario,
  retirarApuesta,
  obtenerClasificacion
};
