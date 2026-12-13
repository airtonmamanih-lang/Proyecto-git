-- ==========================================================
-- Esquema relacional de La Jijas (MySQL 8+ / MariaDB 10.6+)
-- Equivalente 1:1 con esquema.sqlite.sql
-- ==========================================================

CREATE TABLE IF NOT EXISTS usuarios (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nombre_usuario VARCHAR(40) NOT NULL UNIQUE,
  correo VARCHAR(120) NOT NULL UNIQUE,
  clave_hash VARCHAR(255) NOT NULL,
  rol VARCHAR(16) NOT NULL DEFAULT 'usuario',
  saldo_centavos BIGINT NOT NULL DEFAULT 0,
  estado VARCHAR(16) NOT NULL DEFAULT 'activo',
  creado_en VARCHAR(32) NOT NULL,
  CONSTRAINT chk_usuarios_rol CHECK (rol IN ('usuario', 'admin')),
  CONSTRAINT chk_usuarios_saldo CHECK (saldo_centavos >= 0),
  CONSTRAINT chk_usuarios_estado CHECK (estado IN ('activo', 'suspendido'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS movimientos_billetera (
  id INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id INT NOT NULL,
  tipo VARCHAR(24) NOT NULL,
  monto_centavos BIGINT NOT NULL,
  saldo_posterior_centavos BIGINT NOT NULL,
  referencia_tipo VARCHAR(32) NULL,
  referencia_id INT NULL,
  detalle VARCHAR(255) NOT NULL DEFAULT '',
  creado_en VARCHAR(32) NOT NULL,
  INDEX idx_movimientos_usuario (usuario_id, id DESC),
  CONSTRAINT chk_mov_tipo CHECK (tipo IN ('BIENVENIDA', 'RECARGA_DEMO', 'APUESTA', 'PREMIO', 'REEMBOLSO', 'RETIRO', 'AJUSTE_ADMIN')),
  CONSTRAINT chk_mov_saldo CHECK (saldo_posterior_centavos >= 0),
  CONSTRAINT fk_mov_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ligas (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nombre VARCHAR(80) NOT NULL UNIQUE,
  deporte VARCHAR(32) NOT NULL DEFAULT 'futbol',
  activa TINYINT(1) NOT NULL DEFAULT 1,
  CONSTRAINT chk_ligas_activa CHECK (activa IN (0, 1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS partidos (
  id INT AUTO_INCREMENT PRIMARY KEY,
  liga_id INT NOT NULL,
  equipo_local VARCHAR(60) NOT NULL,
  equipo_visitante VARCHAR(60) NOT NULL,
  fecha_inicio VARCHAR(32) NOT NULL,
  estado VARCHAR(20) NOT NULL DEFAULT 'programado',
  estadisticas_json TEXT NULL,
  liquidado_en VARCHAR(32) NULL,
  creado_en VARCHAR(32) NOT NULL,
  INDEX idx_partidos_estado_fecha (estado, fecha_inicio),
  CONSTRAINT chk_partidos_estado CHECK (estado IN ('programado', 'en_vivo', 'finalizado', 'anulado')),
  CONSTRAINT fk_partidos_liga FOREIGN KEY (liga_id) REFERENCES ligas(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS mercados (
  id INT AUTO_INCREMENT PRIMARY KEY,
  partido_id INT NOT NULL,
  clave_mercado VARCHAR(40) NOT NULL,
  nombre VARCHAR(120) NOT NULL,
  grupos_json VARCHAR(255) NOT NULL,
  columnas INT NOT NULL DEFAULT 2,
  es_lineas TINYINT(1) NOT NULL DEFAULT 0,
  estado VARCHAR(20) NOT NULL DEFAULT 'abierto',
  orden INT NOT NULL DEFAULT 0,
  UNIQUE KEY uq_mercado_partido (partido_id, clave_mercado),
  INDEX idx_mercados_partido (partido_id, orden),
  CONSTRAINT chk_mercados_lineas CHECK (es_lineas IN (0, 1)),
  CONSTRAINT chk_mercados_estado CHECK (estado IN ('abierto', 'suspendido', 'liquidado', 'anulado')),
  CONSTRAINT fk_mercados_partido FOREIGN KEY (partido_id) REFERENCES partidos(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS selecciones (
  id INT AUTO_INCREMENT PRIMARY KEY,
  mercado_id INT NOT NULL,
  clave_seleccion VARCHAR(60) NOT NULL,
  etiqueta VARCHAR(120) NOT NULL,
  cuota DECIMAL(8,2) NOT NULL,
  resultado VARCHAR(20) NOT NULL DEFAULT 'pendiente',
  orden INT NOT NULL DEFAULT 0,
  UNIQUE KEY uq_seleccion_mercado (mercado_id, clave_seleccion),
  INDEX idx_selecciones_mercado (mercado_id, orden),
  CONSTRAINT chk_selecciones_cuota CHECK (cuota >= 1.01),
  CONSTRAINT chk_selecciones_resultado CHECK (resultado IN ('pendiente', 'ganada', 'perdida', 'anulada')),
  CONSTRAINT fk_selecciones_mercado FOREIGN KEY (mercado_id) REFERENCES mercados(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS apuestas (
  id INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id INT NOT NULL,
  tipo_apuesta VARCHAR(20) NOT NULL,
  monto_centavos BIGINT NOT NULL,
  cuota_total DECIMAL(12,2) NOT NULL,
  pago_potencial_centavos BIGINT NOT NULL,
  pago_final_centavos BIGINT NOT NULL DEFAULT 0,
  estado VARCHAR(20) NOT NULL DEFAULT 'pendiente',
  creado_en VARCHAR(32) NOT NULL,
  liquidado_en VARCHAR(32) NULL,
  INDEX idx_apuestas_usuario_estado (usuario_id, estado, id DESC),
  CONSTRAINT chk_apuestas_tipo CHECK (tipo_apuesta IN ('simple', 'combinada', 'bet_builder')),
  CONSTRAINT chk_apuestas_monto CHECK (monto_centavos > 0),
  CONSTRAINT chk_apuestas_cuota CHECK (cuota_total >= 1.00),
  CONSTRAINT chk_apuestas_estado CHECK (estado IN ('pendiente', 'ganada', 'perdida', 'anulada', 'retirada')),
  CONSTRAINT fk_apuestas_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS lineas_apuesta (
  id INT AUTO_INCREMENT PRIMARY KEY,
  apuesta_id INT NOT NULL,
  partido_id INT NOT NULL,
  mercado_id INT NOT NULL,
  seleccion_id INT NOT NULL,
  clave_seleccion VARCHAR(60) NOT NULL,
  cuota_congelada DECIMAL(8,2) NOT NULL,
  partido_etiqueta VARCHAR(140) NOT NULL,
  mercado_nombre VARCHAR(120) NOT NULL,
  seleccion_etiqueta VARCHAR(120) NOT NULL,
  estado VARCHAR(20) NOT NULL DEFAULT 'pendiente',
  INDEX idx_lineas_apuesta (apuesta_id),
  INDEX idx_lineas_partido (partido_id),
  CONSTRAINT chk_lineas_cuota CHECK (cuota_congelada >= 1.00),
  CONSTRAINT chk_lineas_estado CHECK (estado IN ('pendiente', 'ganada', 'perdida', 'anulada')),
  CONSTRAINT fk_lineas_apuesta FOREIGN KEY (apuesta_id) REFERENCES apuestas(id) ON DELETE CASCADE,
  CONSTRAINT fk_lineas_partido FOREIGN KEY (partido_id) REFERENCES partidos(id) ON DELETE RESTRICT,
  CONSTRAINT fk_lineas_mercado FOREIGN KEY (mercado_id) REFERENCES mercados(id) ON DELETE RESTRICT,
  CONSTRAINT fk_lineas_seleccion FOREIGN KEY (seleccion_id) REFERENCES selecciones(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS fotos_galeria (
  id INT AUTO_INCREMENT PRIMARY KEY,
  archivo VARCHAR(120) NOT NULL UNIQUE,
  titulo VARCHAR(100) NOT NULL,
  descripcion VARCHAR(255) NOT NULL DEFAULT '',
  posicion VARCHAR(40) NOT NULL DEFAULT 'center center',
  destacada TINYINT(1) NOT NULL DEFAULT 0,
  orden INT NOT NULL DEFAULT 0,
  CONSTRAINT chk_fotos_destacada CHECK (destacada IN (0, 1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
