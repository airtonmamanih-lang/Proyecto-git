const { obtenerBd } = require('../bd/adaptador');
const { NOMBRE_COOKIE, verificarToken, obtenerUsuarioPorId } = require('../servicios/autenticacion.servicio');

async function cargarUsuarioOpcional(req, res, next) {
  try {
    const token = req.cookies && req.cookies[NOMBRE_COOKIE];
    if (!token) {
      req.usuario = null;
      return next();
    }

    const datos = verificarToken(token);
    if (!datos) {
      res.clearCookie(NOMBRE_COOKIE, { path: '/' });
      req.usuario = null;
      return next();
    }

    const usuario = await obtenerUsuarioPorId(obtenerBd(), datos.uid);
    if (!usuario || usuario.estado !== 'activo') {
      res.clearCookie(NOMBRE_COOKIE, { path: '/' });
      req.usuario = null;
      return next();
    }

    req.usuario = usuario;
    return next();
  } catch (error) {
    return next(error);
  }
}

function requerirSesion(req, res, next) {
  if (!req.usuario) {
    return res.status(401).json({ error: 'Debes iniciar sesión para realizar esta acción.' });
  }
  return next();
}

function requerirAdmin(req, res, next) {
  if (!req.usuario) {
    return res.status(401).json({ error: 'Debes iniciar sesión.' });
  }
  if (req.usuario.rol !== 'admin') {
    return res.status(403).json({ error: 'Acceso restringido solo para administradores.' });
  }
  return next();
}

module.exports = {
  cargarUsuarioOpcional,
  requerirSesion,
  requerirAdmin
};
