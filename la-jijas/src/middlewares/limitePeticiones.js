const rateLimit = require('express-rate-limit');
const entorno = require('../configuracion/entorno');

function crearLimitador(ventanaMs, maxPeticiones, mensaje) {
  return rateLimit({
    windowMs: ventanaMs,
    max: entorno.entorno === 'pruebas' ? 10000 : maxPeticiones,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: mensaje }
  });
}

const limiteAuth = crearLimitador(
  15 * 60 * 1000,
  30,
  'Demasiados intentos de acceso. Intenta nuevamente en unos minutos.'
);

const limiteApuestas = crearLimitador(
  60 * 1000,
  40,
  'Demasiadas apuestas en poco tiempo. Espera unos segundos.'
);

module.exports = {
  limiteAuth,
  limiteApuestas
};
