const express = require('express');
const { obtenerBd } = require('../bd/adaptador');
const { requerirAdmin } = require('../middlewares/autenticacion');
const { ErrorNegocio, solesACentavos, centavosASoles } = require('../utilidades/dinero');
const { simularEstadisticasCoherentes } = require('../utilidades/reglasApuestas');
const {
  crearLiga,
  crearPartido,
  cambiarEstadoPartido,
  actualizarCuotaSeleccion,
  cambiarEstadoMercado,
  eliminarPartido
} = require('../servicios/partidos.servicio');
const {
  liquidarPartido,
  anularPartido
} = require('../servicios/liquidacion.servicio');
const { ajustarSaldoAdmin } = require('../servicios/billetera.servicio');

const router = express.Router();
const envolver = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

router.use(requerirAdmin);

router.get('/resumen', envolver(async (req, res) => {
  const bd = obtenerBd();
  const [usuarios, partidos, apuestas] = await Promise.all([
    bd.obtenerUno('SELECT COUNT(*) AS total FROM usuarios'),
    bd.obtenerUno(
      `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN estado = 'programado' THEN 1 ELSE 0 END) AS programados,
         SUM(CASE WHEN estado = 'en_vivo' THEN 1 ELSE 0 END) AS en_vivo,
         SUM(CASE WHEN estado = 'finalizado' THEN 1 ELSE 0 END) AS finalizados
       FROM partidos`
    ),
    bd.obtenerUno(
      `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN estado = 'pendiente' THEN 1 ELSE 0 END) AS pendientes,
         COALESCE(SUM(monto_centavos), 0) AS volumen_centavos,
         COALESCE(SUM(pago_final_centavos), 0) AS pagado_centavos
       FROM apuestas`
    )
  ]);

  res.json({
    resumen: {
      usuarios: Number(usuarios.total || 0),
      partidosTotal: Number(partidos.total || 0),
      partidosProgramados: Number(partidos.programados || 0),
      partidosEnVivo: Number(partidos.en_vivo || 0),
      partidosFinalizados: Number(partidos.finalizados || 0),
      apuestasTotal: Number(apuestas.total || 0),
      apuestasPendientes: Number(apuestas.pendientes || 0),
      volumenSoles: centavosASoles(apuestas.volumen_centavos),
      pagadoSoles: centavosASoles(apuestas.pagado_centavos)
    }
  });
}));

router.post('/ligas', envolver(async (req, res) => {
  const liga = await crearLiga(obtenerBd(), req.body || {});
  res.status(201).json({ liga });
}));

router.post('/partidos', envolver(async (req, res) => {
  const partido = await crearPartido(obtenerBd(), req.body || {});
  res.status(201).json({ partido });
}));

router.patch('/partidos/:id/estado', envolver(async (req, res) => {
  const partido = await cambiarEstadoPartido(obtenerBd(), req.params.id, req.body && req.body.estado);
  res.json({ partido });
}));

router.post('/partidos/:id/resultado', envolver(async (req, res) => {
  const resultado = await liquidarPartido(obtenerBd(), req.params.id, req.body || {});
  res.json(resultado);
}));

router.post('/partidos/:id/simular', envolver(async (req, res) => {
  const stats = simularEstadisticasCoherentes();
  const resultado = await liquidarPartido(obtenerBd(), req.params.id, stats);
  res.json({ ...resultado, simulado: true });
}));

router.post('/partidos/:id/anular', envolver(async (req, res) => {
  const resultado = await anularPartido(obtenerBd(), req.params.id);
  res.json(resultado);
}));

router.delete('/partidos/:id', envolver(async (req, res) => {
  const resultado = await eliminarPartido(obtenerBd(), req.params.id);
  res.json(resultado);
}));

router.patch('/selecciones/:id/cuota', envolver(async (req, res) => {
  const partido = await actualizarCuotaSeleccion(obtenerBd(), req.params.id, req.body && req.body.cuota);
  res.json({ partido });
}));

router.patch('/mercados/:id/estado', envolver(async (req, res) => {
  const partido = await cambiarEstadoMercado(obtenerBd(), req.params.id, req.body && req.body.estado);
  res.json({ partido });
}));

router.get('/usuarios', envolver(async (req, res) => {
  const filas = await obtenerBd().consultar(
    'SELECT id, nombre_usuario, correo, rol, saldo_centavos, estado, creado_en FROM usuarios ORDER BY id ASC LIMIT 200'
  );
  res.json({
    usuarios: filas.map(u => ({
      id: Number(u.id),
      nombreUsuario: u.nombre_usuario,
      correo: u.correo,
      rol: u.rol,
      estado: u.estado,
      saldoSoles: centavosASoles(u.saldo_centavos),
      creadoEn: u.creado_en
    }))
  });
}));

router.post('/usuarios/:id/ajuste-saldo', envolver(async (req, res) => {
  const { montoSoles, detalle } = req.body || {};
  const montoCentavos = solesACentavos(montoSoles);
  const resultado = await ajustarSaldoAdmin(obtenerBd(), {
    usuarioId: Number(req.params.id),
    montoCentavos,
    detalle
  });
  res.json(resultado);
}));

router.patch('/usuarios/:id/estado', envolver(async (req, res) => {
  const nuevoEstado = req.body && req.body.estado;
  if (!['activo', 'suspendido'].includes(nuevoEstado)) {
    throw new ErrorNegocio('Estado inválido (usa "activo" o "suspendido").', 400);
  }
  const targetId = Number(req.params.id);
  if (targetId === req.usuario.id) {
    throw new ErrorNegocio('No puedes suspender tu propia cuenta de administrador.', 400);
  }
  const resUp = await obtenerBd().ejecutar(
    'UPDATE usuarios SET estado = ? WHERE id = ?',
    [nuevoEstado, targetId]
  );
  if (resUp.cambios === 0) throw new ErrorNegocio('Usuario no encontrado.', 404);
  res.json({ ok: true, id: targetId, estado: nuevoEstado });
}));

module.exports = router;
