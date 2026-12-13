# 🐻 La Jijas — Casa de Apuestas Deportivas (Saldo Virtual)

Plataforma web full-stack de apuestas deportivas por estadísticas (**goles, córners, tarjetas, tiros al arco, primer tiempo y hándicap**), estructurada íntegramente en español con arquitectura de *sportsbook* real:

* **Usuarios y roles (`usuario` / `admin`)** con contraseñas hasheadas (`crypto.scrypt`) y sesiones en cookies `HttpOnly`.
* **Billetera virtual con libro mayor (`movimientos_billetera`)**: dinero almacenado en centavos enteros y transacciones atómicas ACID.
* **Ciclo de vida real de partidos**: `programado` → `en_vivo` → `finalizado` / `anulado`, con cierre automático por hora de inicio, carga de estadísticas reales validadas, edición manual de cuotas y soporte para anulaciones (`void`, cuota `1.00` en combinadas).
* **Bet Builder con validador de conflictos** y ajuste por correlación, además de *Cashout* (retiro anticipado) y tabla de clasificación.
* **Capa de base de datos dual SQLite → MySQL**: arranca sin configuración externa usando **SQLite**, y permite migrar a **MySQL** cambiando solo `.env`.

---

## Requisitos

* **Node.js LTS v22.5 o superior** (incluye soporte nativo `node:sqlite`, sin necesidad de compilar módulos C++ en Windows).
* *(Opcional, para producción)* **MySQL 8+ / MariaDB 10.6+**.

---

## Instalación y ejecución (SQLite local)

```bash
cd la-jijas
npm install
copy .env.example .env
npm run dev
```

Abre en tu navegador: `http://localhost:3000`

### Cuenta de administrador inicial (creada automáticamente al arrancar)
* **Usuario:** `admin` *(o `admin@lajijas.local`)*
* **Contraseña:** `Admin1234!` *(cámbiala en `.env` antes de publicar)*

---

## Ejecutar pruebas automatizadas

```bash
npm test
```

Incluye pruebas unitarias de dinero, validación estadística, conflictos *Bet Builder*, liquidación con anulaciones, *cashout* e integración HTTP completa sobre SQLite en memoria.

---

## Cómo migrar a MySQL en el futuro

Toda la capa `src/bd/` es asíncrona y utiliza consultas SQL estándar con parámetros `?`, por lo que no necesitas tocar servicios ni rutas:

1. Crea la base de datos en MySQL:
   ```sql
   CREATE DATABASE la_jijas CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   ```
2. Actualiza tu `.env`:
   ```env
   BD_MOTOR=mysql
   MYSQL_HOST=127.0.0.1
   MYSQL_PUERTO=3306
   MYSQL_USUARIO=root
   MYSQL_CLAVE=tu_clave
   MYSQL_BASE=la_jijas
   ```
3. Ejecuta la semilla o arranca el servidor (crea todas las tablas automáticamente desde `src/bd/esquema.mysql.sql`):
   ```bash
   npm run semilla
   npm start
   ```

---

## Estructura del proyecto

```text
la-jijas/
├── .env.example
├── .gitignore
├── package.json
├── datos/                      # SQLite local (ignorado en Git)
├── src/
│   ├── servidor.js             # Arranque HTTP y cierre ordenado
│   ├── aplicacion.js           # Express, Helmet, cookies y rutas
│   ├── configuracion/entorno.js
│   ├── bd/                     # adaptador.js, cliente.sqlite.js, cliente.mysql.js, esquemas y semilla
│   ├── middlewares/            # autenticacion.js, limitePeticiones.js, manejadorErrores.js
│   ├── servicios/              # autenticacion, billetera, cuotas, partidos, apuestas, liquidacion
│   ├── rutas/                  # /api/autenticacion, /partidos, /apuestas, /billetera, /galeria, /admin
│   └── utilidades/             # dinero.js, reglasApuestas.js
├── publico/                    # Frontend modular en español (ES Modules + CSS separado + img/)
└── pruebas/                    # Tests unitarios y de integración (node:test)
```
