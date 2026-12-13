const { ErrorNegocio, ahoraIso, redondearCuota } = require('../utilidades/dinero');
const { generarMercados } = require('./cuotas.servicio');

async function listarLigas(bd) {
  const filas = await bd.consultar(
    'SELECT id, nombre, deporte, activa FROM ligas WHERE activa = 1 ORDER BY id ASC'
  );
  return filas.map(l => ({
    id: Number(l.id),
    nombre: l.nombre,
    deporte: l.deporte,
    activa: Boolean(l.activa)
  }));
}

async function crearLiga(bd, { nombre, deporte = 'futbol' }) {
  const nom = String(nombre || '').trim().slice(0, 80);
  const dep = String(deporte || 'futbol').trim().slice(0, 32);
  if (nom.length < 2) {
    throw new ErrorNegocio('El nombre de la liga debe tener al menos 2 caracteres.', 400);
  }
  const existe = await bd.obtenerUno('SELECT id FROM ligas WHERE LOWER(nombre) = LOWER(?)', [nom]);
  if (existe) {
    throw new ErrorNegocio('Ya existe una liga con ese nombre.', 409);
  }
  const res = await bd.ejecutar(
    'INSERT INTO ligas (nombre, deporte, activa) VALUES (?, ?, 1)',
    [nom, dep]
  );
  return { id: res.ultimoId, nombre: nom, deporte: dep, activa: true };
}

async function hidratarPartidos(bd, filasPartidos) {
  if (!filasPartidos.length) return [];

  const ids = filasPartidos.map(p => Number(p.id));
  const placeholders = ids.map(() => '?').join(',');

  const mercados = await bd.consultar(
    `SELECT id, partido_id, clave_mercado, nombre, grupos_json, columnas, es_lineas, estado, orden
     FROM mercados
     WHERE partido_id IN (${placeholders})
     ORDER BY orden ASC, id ASC`,
    ids
  );

  const mercadoIds = mercados.map(m => Number(m.id));
  let selecciones = [];
  if (mercadoIds.length) {
    const phSel = mercadoIds.map(() => '?').join(',');
    selecciones = await bd.consultar(
      `SELECT id, mercado_id, clave_seleccion, etiqueta, cuota, resultado, orden
       FROM selecciones
       WHERE mercado_id IN (${phSel})
       ORDER BY orden ASC, id ASC`,
      mercadoIds
    );
  }

  const selsPorMercado = new Map();
  for (const s of selecciones) {
    const mid = Number(s.mercado_id);
    if (!selsPorMercado.has(mid)) selsPorMercado.set(mid, []);
    selsPorMercado.get(mid).push({
      id: Number(s.id),
      claveSeleccion: s.clave_seleccion,
      etiqueta: s.etiqueta,
      cuota: Number(s.cuota),
      resultado: s.resultado
    });
  }

  const mercadosPorPartido = new Map();
  for (const m of mercados) {
    const pid = Number(m.partido_id);
    if (!mercadosPorPartido.has(pid)) mercadosPorPartido.set(pid, []);
    mercadosPorPartido.get(pid).push({
      id: Number(m.id),
      claveMercado: m.clave_mercado,
      nombre: m.nombre,
      grupos: JSON.parse(m.grupos_json || '[]'),
      columnas: Number(m.columnas),
      esLineas: Boolean(m.es_lineas),
      estado: m.estado,
      selecciones: selsPorMercado.get(Number(m.id)) || []
    });
  }

  const ahora = Date.now();
  return filasPartidos.map(p => {
    const cerradoPorHora = p.estado === 'programado' && new Date(p.fecha_inicio).getTime() <= ahora;
    return {
      id: Number(p.id),
      ligaId: Number(p.liga_id),
      ligaNombre: p.liga_nombre,
      equipoLocal: p.equipo_local,
      equipoVisitante: p.equipo_visitante,
      fechaInicio: p.fecha_inicio,
      estado: p.estado,
      cerradoPorHora,
      estadisticas: p.estadisticas_json ? JSON.parse(p.estadisticas_json) : null,
      liquidadoEn: p.liquidado_en || null,
      creadoEn: p.creado_en,
      mercados: mercadosPorPartido.get(Number(p.id)) || []
    };
  });
}

async function listarPartidos(bd, filtros = {}) {
  const condiciones = [];
  const params = [];

  if (filtros.ligaId) {
    condiciones.push('p.liga_id = ?');
    params.push(Number(filtros.ligaId));
  }
  if (filtros.estado && filtros.estado !== 'todos') {
    condiciones.push('p.estado = ?');
    params.push(filtros.estado);
  }
  if (filtros.busqueda) {
    const patron = `%${String(filtros.busqueda).trim().toLowerCase()}%`;
    condiciones.push('(LOWER(p.equipo_local) LIKE ? OR LOWER(p.equipo_visitante) LIKE ? OR LOWER(l.nombre) LIKE ?)');
    params.push(patron, patron, patron);
  }

  const where = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';
  const filas = await bd.consultar(
    `SELECT p.*, l.nombre AS liga_nombre
     FROM partidos p
     INNER JOIN ligas l ON l.id = p.liga_id
     ${where}
     ORDER BY
       CASE p.estado
         WHEN 'en_vivo' THEN 1
         WHEN 'programado' THEN 2
         WHEN 'finalizado' THEN 3
         ELSE 4
       END ASC,
       p.fecha_inicio ASC,
       p.id DESC`,
    params
  );

  return hidratarPartidos(bd, filas);
}

async function obtenerPartidoPorId(bd, partidoId) {
  const fila = await bd.obtenerUno(
    `SELECT p.*, l.nombre AS liga_nombre
     FROM partidos p
     INNER JOIN ligas l ON l.id = p.liga_id
     WHERE p.id = ?`,
    [Number(partidoId)]
  );
  if (!fila) return null;
  const [hidratado] = await hidratarPartidos(bd, [fila]);
  return hidratado;
}

async function crearPartido(bd, { ligaId, equipoLocal, equipoVisitante, fechaInicio, favoritismo = 'equilibrado' }) {
  const local = String(equipoLocal || '').trim().slice(0, 60);
  const visitante = String(equipoVisitante || '').trim().slice(0, 60);
  if (!local || !visitante) {
    throw new ErrorNegocio('Debes indicar el equipo local y el equipo visitante.', 400);
  }
  if (local.toLowerCase() === visitante.toLowerCase()) {
    throw new ErrorNegocio('El equipo local y el visitante deben ser distintos.', 400);
  }

  let ligaIdNum = Number(ligaId);
  if (!ligaIdNum) {
    const primeraLiga = await bd.obtenerUno('SELECT id FROM ligas WHERE activa = 1 ORDER BY id ASC LIMIT 1');
    if (!primeraLiga) throw new ErrorNegocio('No existe ninguna liga activa.', 400);
    ligaIdNum = Number(primeraLiga.id);
  } else {
    const ligaExiste = await bd.obtenerUno('SELECT id FROM ligas WHERE id = ?', [ligaIdNum]);
    if (!ligaExiste) throw new ErrorNegocio('La liga seleccionada no existe.', 404);
  }

  let fechaIso;
  if (fechaInicio) {
    const d = new Date(fechaInicio);
    if (Number.isNaN(d.getTime())) {
      throw new ErrorNegocio('La fecha de inicio del partido no es válida.', 400);
    }
    fechaIso = d.toISOString();
  } else {
    // Por defecto: 3 horas desde ahora
    fechaIso = new Date(Date.now() + 3 * 3600 * 1000).toISOString();
  }

  const mercadosGenerados = generarMercados(local, visitante, { favoritismo });
  const creadoEn = ahoraIso();

  const partidoId = await bd.enTransaccion(async tx => {
    const resPartido = await tx.ejecutar(
      `INSERT INTO partidos (liga_id, equipo_local, equipo_visitante, fecha_inicio, estado, creado_en)
       VALUES (?, ?, ?, ?, 'programado', ?)`,
      [ligaIdNum, local, visitante, fechaIso, creadoEn]
    );

    const pid = resPartido.ultimoId;

    for (let i = 0; i < mercadosGenerados.length; i++) {
      const m = mercadosGenerados[i];
      const resMercado = await tx.ejecutar(
        `INSERT INTO mercados (partido_id, clave_mercado, nombre, grupos_json, columnas, es_lineas, estado, orden)
         VALUES (?, ?, ?, ?, ?, ?, 'abierto', ?)`,
        [pid, m.claveMercado, m.nombre, JSON.stringify(m.grupos), m.columnas, m.esLineas ? 1 : 0, i]
      );

      const mid = resMercado.ultimoId;
      for (let j = 0; j < m.selecciones.length; j++) {
        const s = m.selecciones[j];
        await tx.ejecutar(
          `INSERT INTO selecciones (mercado_id, clave_seleccion, etiqueta, cuota, resultado, orden)
           VALUES (?, ?, ?, ?, 'pendiente', ?)`,
          [mid, s.claveSeleccion, s.etiqueta, s.cuota, j]
        );
      }
    }

    return pid;
  });

  return obtenerPartidoPorId(bd, partidoId);
}

async function cambiarEstadoPartido(bd, partidoId, nuevoEstado) {
  const permitidos = ['programado', 'en_vivo'];
  if (!permitidos.includes(nuevoEstado)) {
    throw new ErrorNegocio('Para finalizar usa la carga de resultado y para anular usa la acción de anulación.', 400);
  }

  return bd.enTransaccion(async tx => {
    const partido = await tx.obtenerUno('SELECT id, estado FROM partidos WHERE id = ?', [Number(partidoId)]);
    if (!partido) throw new ErrorNegocio('Partido no encontrado.', 404);
    if (partido.estado === 'finalizado' || partido.estado === 'anulado') {
      throw new ErrorNegocio('No se puede cambiar el estado de un partido ya liquidado o anulado.', 400);
    }

    await tx.ejecutar('UPDATE partidos SET estado = ? WHERE id = ?', [nuevoEstado, partido.id]);
    // Al pasar a en_vivo suspendemos mercados por seguridad; al volver a programado se reabren
    const estadoMercado = nuevoEstado === 'en_vivo' ? 'suspendido' : 'abierto';
    await tx.ejecutar('UPDATE mercados SET estado = ? WHERE partido_id = ?', [estadoMercado, partido.id]);

    return partido.id;
  }).then(id => obtenerPartidoPorId(bd, id));
}

async function actualizarCuotaSeleccion(bd, seleccionId, nuevaCuota) {
  const cuotaNum = Number(nuevaCuota);
  if (!Number.isFinite(cuotaNum) || cuotaNum < 1.01 || cuotaNum > 500) {
    throw new ErrorNegocio('La cuota debe estar entre 1.01 y 500.00.', 400);
  }
  const cuotaLimpia = redondearCuota(cuotaNum);

  const sel = await bd.obtenerUno(
    `SELECT s.id, p.id AS partido_id, p.estado AS partido_estado
     FROM selecciones s
     INNER JOIN mercados m ON m.id = s.mercado_id
     INNER JOIN partidos p ON p.id = m.partido_id
     WHERE s.id = ?`,
    [Number(seleccionId)]
  );
  if (!sel) throw new ErrorNegocio('Selección no encontrada.', 404);
  if (sel.partido_estado === 'finalizado' || sel.partido_estado === 'anulado') {
    throw new ErrorNegocio('No se pueden editar cuotas de un partido finalizado o anulado.', 400);
  }

  await bd.ejecutar('UPDATE selecciones SET cuota = ? WHERE id = ?', [cuotaLimpia, sel.id]);
  return obtenerPartidoPorId(bd, sel.partido_id);
}

async function cambiarEstadoMercado(bd, mercadoId, nuevoEstado) {
  if (!['abierto', 'suspendido'].includes(nuevoEstado)) {
    throw new ErrorNegocio('Estado de mercado inválido (usa "abierto" o "suspendido").', 400);
  }

  const mercado = await bd.obtenerUno(
    `SELECT m.id, p.id AS partido_id, p.estado AS partido_estado
     FROM mercados m
     INNER JOIN partidos p ON p.id = m.partido_id
     WHERE m.id = ?`,
    [Number(mercadoId)]
  );
  if (!mercado) throw new ErrorNegocio('Mercado no encontrado.', 404);
  if (mercado.partido_estado === 'finalizado' || mercado.partido_estado === 'anulado') {
    throw new ErrorNegocio('No se puede modificar un mercado de un partido cerrado.', 400);
  }

  await bd.ejecutar('UPDATE mercados SET estado = ? WHERE id = ?', [nuevoEstado, mercado.id]);
  return obtenerPartidoPorId(bd, mercado.partido_id);
}

async function eliminarPartido(bd, partidoId) {
  return bd.enTransaccion(async tx => {
    const partido = await tx.obtenerUno('SELECT id FROM partidos WHERE id = ?', [Number(partidoId)]);
    if (!partido) throw new ErrorNegocio('Partido no encontrado.', 404);

    const apuestasRelacionadas = await tx.obtenerUno(
      'SELECT COUNT(*) AS total FROM lineas_apuesta WHERE partido_id = ?',
      [partido.id]
    );
    if (Number(apuestasRelacionadas.total) > 0) {
      throw new ErrorNegocio(
        'Este partido ya tiene apuestas registradas y no puede borrarse. Usa "Anular partido" para reembolsar a los usuarios.',
        409
      );
    }

    await tx.ejecutar('DELETE FROM partidos WHERE id = ?', [partido.id]);
    return { eliminado: true, id: partido.id };
  });
}

module.exports = {
  listarLigas,
  crearLiga,
  listarPartidos,
  obtenerPartidoPorId,
  crearPartido,
  cambiarEstadoPartido,
  actualizarCuotaSeleccion,
  cambiarEstadoMercado,
  eliminarPartido
};
