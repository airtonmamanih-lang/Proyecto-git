const fs = require('fs');
const path = require('path');
const entorno = require('../configuracion/entorno');
const { crearClienteSqlite } = require('./cliente.sqlite');
const { crearClienteMysql } = require('./cliente.mysql');

let instanciaActual = null;

function crearAdaptador(opciones = {}) {
  const motor = (opciones.motor || entorno.bd.motor || 'sqlite').toLowerCase();

  if (motor === 'mysql') {
    return crearClienteMysql(opciones.mysql || entorno.bd.mysql);
  }

  if (motor === 'sqlite') {
    return crearClienteSqlite(opciones.sqliteRuta || entorno.bd.sqliteRuta);
  }

  throw new Error(`Motor de base de datos no soportado: "${motor}". Usa "sqlite" o "mysql".`);
}

async function inicializarEsquema(bd) {
  const archivo = bd.motor === 'mysql' ? 'esquema.mysql.sql' : 'esquema.sqlite.sql';
  const rutaEsquema = path.join(__dirname, archivo);
  const ddl = fs.readFileSync(rutaEsquema, 'utf8');
  await bd.ejecutarScript(ddl);
}

function obtenerBd() {
  if (!instanciaActual) {
    instanciaActual = crearAdaptador();
  }
  return instanciaActual;
}

function establecerBd(nuevaInstancia) {
  instanciaActual = nuevaInstancia;
  return instanciaActual;
}

module.exports = {
  crearAdaptador,
  inicializarEsquema,
  obtenerBd,
  establecerBd
};
