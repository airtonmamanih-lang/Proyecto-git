const fs = require('fs');
const path = require('path');

function abrirDriverSqlite(rutaArchivo) {
  // Prioriza node:sqlite (integrado en Node.js >= 22.5, cero compilación nativa en Windows)
  try {
    const { DatabaseSync } = require('node:sqlite');
    return new DatabaseSync(rutaArchivo);
  } catch (errNativo) {
    // Respaldo opcional si se ejecuta en Node 20 con better-sqlite3 instalado
    try {
      const Database = require('better-sqlite3');
      return new Database(rutaArchivo);
    } catch {
      throw new Error(
        `No se pudo cargar SQLite. Usa Node.js >= 22.5 (incluye node:sqlite) o instala better-sqlite3. Detalle: ${errNativo.message}`
      );
    }
  }
}

function crearClienteSqlite(rutaArchivo) {
  if (rutaArchivo !== ':memory:') {
    fs.mkdirSync(path.dirname(rutaArchivo), { recursive: true });
  }

  const db = abrirDriverSqlite(rutaArchivo);
  db.exec('PRAGMA foreign_keys = ON;');
  if (rutaArchivo !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
    db.exec('PRAGMA busy_timeout = 5000;');
  }

  // Cola de promesas para serializar transacciones asíncronas sobre la misma conexión SQLite
  let colaTx = Promise.resolve();

  const operaciones = {
    motor: 'sqlite',

    async consultar(sql, params = []) {
      const stmt = db.prepare(sql);
      return stmt.all(...params).map(fila => ({ ...fila }));
    },

    async obtenerUno(sql, params = []) {
      const stmt = db.prepare(sql);
      const fila = stmt.get(...params);
      return fila ? { ...fila } : null;
    },

    async ejecutar(sql, params = []) {
      const stmt = db.prepare(sql);
      const info = stmt.run(...params);
      return {
        cambios: Number(info.changes || 0),
        ultimoId: Number(info.lastInsertRowid || 0)
      };
    },

    async ejecutarScript(sql) {
      db.exec(sql);
    },

    async enTransaccion(fn) {
      const tarea = colaTx.then(async () => {
        db.exec('BEGIN IMMEDIATE;');
        try {
          const resultado = await fn(operaciones);
          db.exec('COMMIT;');
          return resultado;
        } catch (error) {
          try {
            db.exec('ROLLBACK;');
          } catch {
            // ignorar si ya fue revertida
          }
          throw error;
        }
      });
      colaTx = tarea.catch(() => {});
      return tarea;
    },

    async cerrar() {
      db.close();
    }
  };

  return operaciones;
}

module.exports = { crearClienteSqlite };
