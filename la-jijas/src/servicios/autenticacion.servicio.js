const crypto = require('crypto');
const entorno = require('../configuracion/entorno');
const { ErrorNegocio, ahoraIso, centavosASoles } = require('../utilidades/dinero');
const { registrarMovimiento } = require('./billetera.servicio');

const NOMBRE_COOKIE = 'lajijas_sesion';
const DURACION_SESION_MS = 7 * 24 * 60 * 60 * 1000; // 7 días

function hashearClave(clavePlana) {
  const sal = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(clavePlana, sal, 64).toString('hex');
  return `${sal}:${hash}`;
}

function verificarClave(clavePlana, claveHash) {
  const [sal, hashEsperado] = String(claveHash || '').split(':');
  if (!sal || !hashEsperado) return false;
  const hashActual = crypto.scryptSync(clavePlana, sal, 64);
  const bufferEsperado = Buffer.from(hashEsperado, 'hex');
  if (hashActual.length !== bufferEsperado.length) return false;
  return crypto.timingSafeEqual(hashActual, bufferEsperado);
}

function firmarToken(carga) {
  const datos = {
    ...carga,
    exp: Date.now() + DURACION_SESION_MS
  };
  const cuerpo = Buffer.from(JSON.stringify(datos)).toString('base64url');
  const firma = crypto
    .createHmac('sha256', entorno.secretoSesion)
    .update(cuerpo)
    .digest('base64url');
  return `${cuerpo}.${firma}`;
}

function verificarToken(token) {
  if (!token || typeof token !== 'string') return null;
  const partes = token.split('.');
  if (partes.length !== 2) return null;
  const [cuerpo, firma] = partes;

  const firmaEsperada = crypto
    .createHmac('sha256', entorno.secretoSesion)
    .update(cuerpo)
    .digest('base64url');

  const bufFirma = Buffer.from(firma);
  const bufEsperada = Buffer.from(firmaEsperada);
  if (bufFirma.length !== bufEsperada.length || !crypto.timingSafeEqual(bufFirma, bufEsperada)) {
    return null;
  }

  try {
    const datos = JSON.parse(Buffer.from(cuerpo, 'base64url').toString('utf8'));
    if (!datos || !datos.uid || typeof datos.exp !== 'number' || datos.exp < Date.now()) {
      return null;
    }
    return datos;
  } catch {
    return null;
  }
}

function formatearUsuario(fila) {
  if (!fila) return null;
  return {
    id: Number(fila.id),
    nombreUsuario: fila.nombre_usuario,
    correo: fila.correo,
    rol: fila.rol,
    estado: fila.estado,
    saldoCentavos: Number(fila.saldo_centavos),
    saldoSoles: centavosASoles(fila.saldo_centavos),
    creadoEn: fila.creado_en
  };
}

function validarRegistro({ nombreUsuario, correo, clave }) {
  const u = String(nombreUsuario || '').trim();
  const c = String(correo || '').trim().toLowerCase();
  const p = String(clave || '');

  if (!/^[a-zA-Z0-9_.-]{3,30}$/.test(u)) {
    throw new ErrorNegocio('El nombre de usuario debe tener entre 3 y 30 caracteres (letras, números, ".", "_" o "-").', 400);
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c) || c.length > 120) {
    throw new ErrorNegocio('Ingresa un correo electrónico válido.', 400);
  }
  if (p.length < 6 || p.length > 100) {
    throw new ErrorNegocio('La contraseña debe tener al menos 6 caracteres.', 400);
  }

  return { nombreUsuario: u, correo: c, clave: p };
}

async function registrarUsuario(bd, datos, { rol = 'usuario', bonoCentavos } = {}) {
  const { nombreUsuario, correo, clave } = validarRegistro(datos);
  const montoBono = bonoCentavos !== undefined ? bonoCentavos : entorno.reglas.bonoBienvenidaCentavos;

  const existente = await bd.obtenerUno(
    'SELECT id FROM usuarios WHERE LOWER(nombre_usuario) = LOWER(?) OR LOWER(correo) = LOWER(?)',
    [nombreUsuario, correo]
  );
  if (existente) {
    throw new ErrorNegocio('El nombre de usuario o el correo ya están registrados.', 409);
  }

  const claveHash = hashearClave(clave);
  const creadoEn = ahoraIso();

  const usuario = await bd.enTransaccion(async tx => {
    const res = await tx.ejecutar(
      `INSERT INTO usuarios (nombre_usuario, correo, clave_hash, rol, saldo_centavos, estado, creado_en)
       VALUES (?, ?, ?, ?, 0, 'activo', ?)`,
      [nombreUsuario, correo, claveHash, rol, creadoEn]
    );

    if (montoBono > 0) {
      await registrarMovimiento(tx, {
        usuarioId: res.ultimoId,
        tipo: 'BIENVENIDA',
        montoCentavos: montoBono,
        detalle: 'Bono de bienvenida (saldo virtual)'
      });
    }

    return tx.obtenerUno(
      'SELECT id, nombre_usuario, correo, rol, estado, saldo_centavos, creado_en FROM usuarios WHERE id = ?',
      [res.ultimoId]
    );
  });

  const perfil = formatearUsuario(usuario);
  const token = firmarToken({ uid: perfil.id, rol: perfil.rol });
  return { usuario: perfil, token };
}

async function iniciarSesion(bd, { identificador, clave }) {
  const idTexto = String(identificador || '').trim();
  const claveTexto = String(clave || '');
  if (!idTexto || !claveTexto) {
    throw new ErrorNegocio('Ingresa tu usuario o correo y contraseña.', 400);
  }

  const fila = await bd.obtenerUno(
    `SELECT id, nombre_usuario, correo, clave_hash, rol, estado, saldo_centavos, creado_en
     FROM usuarios
     WHERE LOWER(nombre_usuario) = LOWER(?) OR LOWER(correo) = LOWER(?)`,
    [idTexto, idTexto]
  );

  if (!fila || !verificarClave(claveTexto, fila.clave_hash)) {
    throw new ErrorNegocio('Credenciales incorrectas.', 401);
  }

  if (fila.estado !== 'activo') {
    throw new ErrorNegocio('Tu cuenta se encuentra suspendida. Contacta al administrador.', 403);
  }

  const perfil = formatearUsuario(fila);
  const token = firmarToken({ uid: perfil.id, rol: perfil.rol });
  return { usuario: perfil, token };
}

async function obtenerUsuarioPorId(bd, usuarioId) {
  const fila = await bd.obtenerUno(
    'SELECT id, nombre_usuario, correo, rol, estado, saldo_centavos, creado_en FROM usuarios WHERE id = ?',
    [usuarioId]
  );
  return formatearUsuario(fila);
}

function opcionesCookie() {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: entorno.entorno === 'produccion',
    maxAge: DURACION_SESION_MS,
    path: '/'
  };
}

module.exports = {
  NOMBRE_COOKIE,
  hashearClave,
  verificarClave,
  firmarToken,
  verificarToken,
  registrarUsuario,
  iniciarSesion,
  obtenerUsuarioPorId,
  opcionesCookie
};
