const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

function numero(valor, defecto) {
  const n = Number(valor);
  return Number.isFinite(n) ? n : defecto;
}

const entorno = {
  puerto: numero(process.env.PUERTO || process.env.PORT, 3000),
  entorno: process.env.ENTORNO || process.env.NODE_ENV || 'desarrollo',
  secretoSesion: process.env.SECRETO_SESION || 'la-jijas-secreto-desarrollo-cambiar-en-produccion',

  bd: {
    motor: (process.env.BD_MOTOR || 'sqlite').toLowerCase(),
    sqliteRuta: path.resolve(__dirname, '../..', process.env.SQLITE_RUTA || './datos/la-jijas.db'),
    mysql: {
      host: process.env.MYSQL_HOST || '127.0.0.1',
      puerto: numero(process.env.MYSQL_PUERTO, 3306),
      usuario: process.env.MYSQL_USUARIO || 'root',
      clave: process.env.MYSQL_CLAVE || '',
      base: process.env.MYSQL_BASE || 'la_jijas'
    }
  },

  adminInicial: {
    usuario: process.env.ADMIN_USUARIO || 'admin',
    correo: process.env.ADMIN_CORREO || 'admin@lajijas.local',
    clave: process.env.ADMIN_CLAVE || 'Admin1234!'
  },

  reglas: {
    bonoBienvenidaCentavos: Math.round(numero(process.env.BONO_BIENVENIDA_SOLES, 1000) * 100),
    apuestaMinimaCentavos: Math.round(numero(process.env.APUESTA_MINIMA_SOLES, 1) * 100),
    apuestaMaximaCentavos: Math.round(numero(process.env.APUESTA_MAXIMA_SOLES, 500) * 100),
    pagoMaximoCentavos: Math.round(numero(process.env.PAGO_MAXIMO_SOLES, 25000) * 100),
    margenCasa: Math.min(0.98, Math.max(0.80, numero(process.env.MARGEN_CASA, 0.93))),
    recargaDemoMontoCentavos: Math.round(numero(process.env.RECARGA_DEMO_MONTO_SOLES, 500) * 100),
    recargaDemoUmbralCentavos: Math.round(numero(process.env.RECARGA_DEMO_UMBRAL_SOLES, 50) * 100)
  }
};

module.exports = entorno;
