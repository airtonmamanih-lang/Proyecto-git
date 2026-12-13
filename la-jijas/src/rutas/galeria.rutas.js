const express = require('express');
const { obtenerBd } = require('../bd/adaptador');

const router = express.Router();
const envolver = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

router.get('/', envolver(async (req, res) => {
  const filas = await obtenerBd().consultar(
    'SELECT id, archivo, titulo, descripcion, posicion, destacada, orden FROM fotos_galeria ORDER BY orden ASC, id ASC'
  );
  const fotos = filas.map(f => ({
    id: Number(f.id),
    src: f.archivo,
    titulo: f.titulo,
    descripcion: f.descripcion,
    posicion: f.posicion,
    destacada: Boolean(f.destacada)
  }));
  res.json({ fotos });
}));

module.exports = router;
