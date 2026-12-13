const express = require('express');
const { obtenerBd } = require('../bd/adaptador');
const entorno = require('../configuracion/entorno');
const { centavosASoles } = require('../utilidades/dinero');
const { requerirSesion } = require('../middlewares/autenticacion');
const {
  listarMovimientos,
  solicitarRecargaDemo
} = require('../servicios/billetera.servicio');

const router = express.Router();
const envolver = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

router.get('/movimientos', requerirSesion, envolver(async (req, res) => {
  const movimientos = await listarMovimientos(obtenerBd(), req.usuario.id, req.query.limite);
  res.json({
    saldoSoles: req.usuario.saldoSoles,
    reglasRecarga: {
      montoSoles: centavosASoles(entorno.reglas.recargaDemoMontoCentavos),
      umbralSoles: centavosASoles(entorno.reglas.recargaDemoUmbralCentavos)
    },
    movimientos
  });
}));

router.post('/recarga-demo', requerirSesion, envolver(async (req, res) => {
  const resultado = await solicitarRecargaDemo(obtenerBd(), req.usuario.id);
  res.json(resultado);
}));

module.exports = router;
