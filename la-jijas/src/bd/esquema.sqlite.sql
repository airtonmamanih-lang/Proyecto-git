-- ==========================================================
-- Esquema relacional de La Jijas (SQLite)
-- Equivalente 1:1 con esquema.mysql.sql
-- ==========================================================

CREATE TABLE IF NOT EXISTS usuarios (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre_usuario TEXT NOT NULL UNIQUE,
  correo TEXT NOT NULL UNIQUE,
  clave_hash TEXT NOT NULL,
  rol TEXT NOT NULL DEFAULT 'usuario' CHECK (rol IN ('usuario', 'admin')),
  saldo_centavos INTEGER NOT NULL DEFAULT 0 CHECK (saldo_centavos >= 0),
  estado TEXT NOT NULL DEFAULT 'activo' CHECK (estado IN ('activo', 'suspendido')),
  creado_en TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS movimientos_billetera (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario_id INTEGER NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('BIENVENIDA', 'RECARGA_DEMO', 'APUESTA', 'PREMIO', 'REEMBOLSO', 'RETIRO', 'AJUSTE_ADMIN')),
  monto_centavos INTEGER NOT NULL,
  saldo_posterior_centavos INTEGER NOT NULL CHECK (saldo_posterior_centavos >= 0),
  referencia_tipo TEXT,
  referencia_id INTEGER,
  detalle TEXT NOT NULL DEFAULT '',
  creado_en TEXT NOT NULL,
  FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_movimientos_usuario ON movimientos_billetera(usuario_id, id DESC);

CREATE TABLE IF NOT EXISTS ligas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL UNIQUE,
  deporte TEXT NOT NULL DEFAULT 'futbol',
  activa INTEGER NOT NULL DEFAULT 1 CHECK (activa IN (0, 1))
);

CREATE TABLE IF NOT EXISTS partidos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  liga_id INTEGER NOT NULL,
  equipo_local TEXT NOT NULL,
  equipo_visitante TEXT NOT NULL,
  fecha_inicio TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'programado' CHECK (estado IN ('programado', 'en_vivo', 'finalizado', 'anulado')),
  estadisticas_json TEXT,
  liquidado_en TEXT,
  creado_en TEXT NOT NULL,
  FOREIGN KEY (liga_id) REFERENCES ligas(id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_partidos_estado_fecha ON partidos(estado, fecha_inicio);

CREATE TABLE IF NOT EXISTS mercados (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  partido_id INTEGER NOT NULL,
  clave_mercado TEXT NOT NULL,
  nombre TEXT NOT NULL,
  grupos_json TEXT NOT NULL,
  columnas INTEGER NOT NULL DEFAULT 2,
  es_lineas INTEGER NOT NULL DEFAULT 0 CHECK (es_lineas IN (0, 1)),
  estado TEXT NOT NULL DEFAULT 'abierto' CHECK (estado IN ('abierto', 'suspendido', 'liquidado', 'anulado')),
  orden INTEGER NOT NULL DEFAULT 0,
  UNIQUE (partido_id, clave_mercado),
  FOREIGN KEY (partido_id) REFERENCES partidos(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_mercados_partido ON mercados(partido_id, orden);

CREATE TABLE IF NOT EXISTS selecciones (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  mercado_id INTEGER NOT NULL,
  clave_seleccion TEXT NOT NULL,
  etiqueta TEXT NOT NULL,
  cuota REAL NOT NULL CHECK (cuota >= 1.01),
  resultado TEXT NOT NULL DEFAULT 'pendiente' CHECK (resultado IN ('pendiente', 'ganada', 'perdida', 'anulada')),
  orden INTEGER NOT NULL DEFAULT 0,
  UNIQUE (mercado_id, clave_seleccion),
  FOREIGN KEY (mercado_id) REFERENCES mercados(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_selecciones_mercado ON selecciones(mercado_id, orden);

CREATE TABLE IF NOT EXISTS apuestas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario_id INTEGER NOT NULL,
  tipo_apuesta TEXT NOT NULL CHECK (tipo_apuesta IN ('simple', 'combinada', 'bet_builder')),
  monto_centavos INTEGER NOT NULL CHECK (monto_centavos > 0),
  cuota_total REAL NOT NULL CHECK (cuota_total >= 1.00),
  pago_potencial_centavos INTEGER NOT NULL CHECK (pago_potencial_centavos >= 0),
  pago_final_centavos INTEGER NOT NULL DEFAULT 0 CHECK (pago_final_centavos >= 0),
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'ganada', 'perdida', 'anulada', 'retirada')),
  creado_en TEXT NOT NULL,
  liquidado_en TEXT,
  FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_apuestas_usuario_estado ON apuestas(usuario_id, estado, id DESC);

CREATE TABLE IF NOT EXISTS lineas_apuesta (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  apuesta_id INTEGER NOT NULL,
  partido_id INTEGER NOT NULL,
  mercado_id INTEGER NOT NULL,
  seleccion_id INTEGER NOT NULL,
  clave_seleccion TEXT NOT NULL,
  cuota_congelada REAL NOT NULL CHECK (cuota_congelada >= 1.00),
  partido_etiqueta TEXT NOT NULL,
  mercado_nombre TEXT NOT NULL,
  seleccion_etiqueta TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'ganada', 'perdida', 'anulada')),
  FOREIGN KEY (apuesta_id) REFERENCES apuestas(id) ON DELETE CASCADE,
  FOREIGN KEY (partido_id) REFERENCES partidos(id) ON DELETE RESTRICT,
  FOREIGN KEY (mercado_id) REFERENCES mercados(id) ON DELETE RESTRICT,
  FOREIGN KEY (seleccion_id) REFERENCES selecciones(id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_lineas_apuesta ON lineas_apuesta(apuesta_id);
CREATE INDEX IF NOT EXISTS idx_lineas_partido ON lineas_apuesta(partido_id);

CREATE TABLE IF NOT EXISTS fotos_galeria (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  archivo TEXT NOT NULL UNIQUE,
  titulo TEXT NOT NULL,
  descripcion TEXT NOT NULL DEFAULT '',
  posicion TEXT NOT NULL DEFAULT 'center center',
  destacada INTEGER NOT NULL DEFAULT 0 CHECK (destacada IN (0, 1)),
  orden INTEGER NOT NULL DEFAULT 0
);
