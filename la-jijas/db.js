const Database = require('better-sqlite3');
const path = require('path');

// Crea o abre el archivo de base de datos en la carpeta la-jijas
const db = new Database(path.join(__dirname, 'jijas.db'));
db.pragma('journal_mode = WAL');

// Crea la tabla con los 7 campos de tu formulario
db.exec(`
  CREATE TABLE IF NOT EXISTS usuarios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre_completo TEXT NOT NULL,
    codigo_estudiante TEXT UNIQUE NOT NULL,
    correo_institucional TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    escuela_profesional TEXT NOT NULL,
    ciclo INTEGER NOT NULL,
    intereses TEXT,
    creado_en DATETIME DEFAULT CURRENT_TIMESTAMP
  )
`);

module.exports = db;