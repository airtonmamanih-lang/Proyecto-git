const express = require('express');
const { obtenerBd } = require('../bd/adaptador');
const { limiteAuth } = require('../middlewares/limitePeticiones');
const {
  NOMBRE_COOKIE,
  registrarUsuario,
  iniciarSesion,
  opcionesCookie
} = require('../servicios/autenticacion.servicio');

const router = express.Router();
const envolver = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

router.get('/yo', (req, res) => {
  res.json({ usuario: req.usuario || null });
});

router.post('/registro', limiteAuth, envolver(async (req, res) => {
  const { nombreUsuario, correo, clave } = req.body || {};
  const { usuario, token } = await registrarUsuario(obtenerBd(), { nombreUsuario, correo, clave });
  res.cookie(NOMBRE_COOKIE, token, opcionesCookie());
  res.status(201).json({ usuario });
}));

router.post('/iniciar-sesion', limiteAuth, envolver(async (req, res) => {
  const { identificador, clave } = req.body || {};
  const { usuario, token } = await iniciarSesion(obtenerBd(), { identificador, clave });
  res.cookie(NOMBRE_COOKIE, token, opcionesCookie());
  res.json({ usuario });
}));

router.post('/cerrar-sesion', (req, res) => {
  res.clearCookie(NOMBRE_COOKIE, { path: '/' });
  res.json({ ok: true });
});

module.exports = router;
