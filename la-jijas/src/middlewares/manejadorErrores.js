const { ErrorNegocio } = require('../utilidades/dinero');

function manejadorErrores(err, req, res, _next) {
  if (err instanceof ErrorNegocio || err.name === 'ErrorNegocio') {
    return res.status(err.codigoEstado || 400).json({ error: err.message });
  }

  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'El cuerpo JSON enviado no es válido.' });
  }

  console.error('[Error no controlado]', err);
  return res.status(500).json({ error: 'Error interno del servidor.' });
}

module.exports = { manejadorErrores };
