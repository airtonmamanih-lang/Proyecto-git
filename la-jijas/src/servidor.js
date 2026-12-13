const entorno = require('./configuracion/entorno');
const { obtenerBd } = require('./bd/adaptador');
const { ejecutarSemilla } = require('./bd/semilla');
const { crearAplicacion } = require('./aplicacion');

async function iniciar() {
  const bd = obtenerBd();
  await ejecutarSemilla(bd);

  const app = crearAplicacion();
  const servidor = app.listen(entorno.puerto, () => {
    console.log(`La Jijas corriendo en http://localhost:${entorno.puerto} (BD: ${bd.motor})`);
  });

  const cerrarOrdenadamente = async () => {
    servidor.close(async () => {
      await bd.cerrar();
      process.exit(0);
    });
  };

  process.on('SIGINT', cerrarOrdenadamente);
  process.on('SIGTERM', cerrarOrdenadamente);
}

iniciar().catch(err => {
  console.error('No se pudo iniciar La Jijas:', err);
  process.exit(1);
});
