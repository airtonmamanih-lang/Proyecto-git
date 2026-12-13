const express = require('express');
const { obtenerBd } = require('../bd/adaptador');
const { requerirSesion } = require('../middlewares/autenticacion');
const { limiteApuestas } = require('../middlewares/limitePeticiones');
const {
  crearApuesta,
  listarApuestasUsuario,
  retirarApuesta,
  obtenerClasificacion
} = require('../servicios/apuestas.servicio');

const router = express.Router();
const envolver = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

router.get('/clasificacion', envolver(async (req, res) => {
  const clasificacion = await obtenerClasificacion(obtenerBd(), req.query.limite);
  res.json({ clasificacion });
}));

router.get('/', requerirSesion, envolver(async (req, res) => {
  const apuestas = await listarApuestasUsuario(obtenerBd(), req.usuario.id, {
    estado: req.query.estado
  });
  res.json({ apuestas });
}));

router.post('/', requerirSesion, limiteApuestas, envolver(async (req, res) => {
  const { montoSoles, seleccionIds } = req.body || {};
  const resultado = await crearApuesta(obtenerBd(), req.usuario.id, { montoSoles, seleccionIds });
  res.status(201).json(resultado);
}));

router.post('/:id/retiro', requerirSesion, limiteApuestas, envolver(async (req, res) => {
  const resultado = await retirarApuesta(obtenerBd(), req.usuario.id, req.params.id);
  res.json(resultado);
}));

module.exports = router;
