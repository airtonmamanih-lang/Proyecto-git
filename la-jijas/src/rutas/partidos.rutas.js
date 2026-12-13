const express = require('express');
const { obtenerBd } = require('../bd/adaptador');
const {
  listarLigas,
  listarPartidos,
  obtenerPartidoPorId
} = require('../servicios/partidos.servicio');

const router = express.Router();
const envolver = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

router.get('/ligas', envolver(async (req, res) => {
  const ligas = await listarLigas(obtenerBd());
  res.json({ ligas });
}));

router.get('/', envolver(async (req, res) => {
  const { ligaId, estado, busqueda } = req.query;
  const partidos = await listarPartidos(obtenerBd(), {
    ligaId: ligaId ? Number(ligaId) : undefined,
    estado: estado || undefined,
    busqueda: busqueda || undefined
  });
  res.json({ partidos });
}));

router.get('/:id', envolver(async (req, res) => {
  const partido = await obtenerPartidoPorId(obtenerBd(), req.params.id);
  if (!partido) return res.status(404).json({ error: 'Partido no encontrado.' });
  return res.json({ partido });
}));

module.exports = router;
