const mysql = require('mysql2/promise');

function dividirSentenciasSql(script) {
  return script
    .split('\n')
    .filter(linea => !linea.trim().startsWith('--'))
    .join('\n')
    .split(';')
    .map(s => s.trim())
    .filter(Boolean);
}

function envolverConexion(conn) {
  return {
    motor: 'mysql',

    async consultar(sql, params = []) {
      const [filas] = await conn.execute(sql, params);
      return Array.isArray(filas) ? filas : [];
    },

    async obtenerUno(sql, params = []) {
      const [filas] = await conn.execute(sql, params);
      return Array.isArray(filas) && filas.length > 0 ? filas[0] : null;
    },

    async ejecutar(sql, params = []) {
      const [resultado] = await conn.execute(sql, params);
      return {
        cambios: Number(resultado.affectedRows || 0),
        ultimoId: Number(resultado.insertId || 0)
      };
    }
  };
}

function crearClienteMysql(cfg) {
  const pool = mysql.createPool({
    host: cfg.host,
    port: cfg.puerto,
    user: cfg.usuario,
    password: cfg.clave,
    database: cfg.base,
    waitForConnections: true,
    connectionLimit: 10,
    decimalNumbers: true
  });

  const base = envolverConexion(pool);

  return {
    ...base,

    async ejecutarScript(sql) {
      const sentencias = dividirSentenciasSql(sql);
      const conn = await pool.getConnection();
      try {
        for (const sentencia of sentencias) {
          await conn.query(sentencia);
        }
      } finally {
        conn.release();
      }
    },

    async enTransaccion(fn) {
      const conn = await pool.getConnection();
      const tx = envolverConexion(conn);
      try {
        await conn.beginTransaction();
        const resultado = await fn(tx);
        await conn.commit();
        return resultado;
      } catch (error) {
        try {
          await conn.rollback();
        } catch {
          // ignorar
        }
        throw error;
      } finally {
        conn.release();
      }
    },

    async cerrar() {
      await pool.end();
    }
  };
}

module.exports = { crearClienteMysql };
