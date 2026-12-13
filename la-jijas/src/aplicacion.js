const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');

const { cargarUsuarioOpcional } = require('./middlewares/autenticacion');
const { manejadorErrores } = require('./middlewares/manejadorErrores');

const autenticacionRutas = require('./rutas/autenticacion.rutas');
const partidosRutas = require('./rutas/partidos.rutas');
const apuestasRutas = require('./rutas/apuestas.rutas');
const billeteraRutas = require('./rutas/billetera.rutas');
const galeriaRutas = require('./rutas/galeria.rutas');
const adminRutas = require('./rutas/admin.rutas');

function crearAplicacion() {
  const app = express();

  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:'],
        connectSrc: ["'self'"]
      }
    }
  }));

  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());
  app.use(cargarUsuarioOpcional);

  app.get('/api/salud', (req, res) => {
    res.json({ ok: true, servicio: 'la-jijas' });
  });

  app.use('/api/autenticacion', autenticacionRutas);
  app.use('/api/partidos', partidosRutas);
  app.use('/api/apuestas', apuestasRutas);
  app.use('/api/billetera', billeteraRutas);
  app.use('/api/galeria', galeriaRutas);
  app.use('/api/admin', adminRutas);

  app.use('/api', (req, res) => {
    res.status(404).json({ error: 'Ruta de API no encontrada.' });
  });

  app.use(express.static(path.join(__dirname, '../publico')));

  app.use(manejadorErrores);
  return app;
}

module.exports = { crearAplicacion };
