const entorno = require('../configuracion/entorno');
const { obtenerBd, inicializarEsquema } = require('./adaptador');
const { registrarUsuario } = require('../servicios/autenticacion.servicio');

const LIGAS_INICIALES = [
  { nombre: 'Copa Facultad FISI', deporte: 'futsal' },
  { nombre: 'Liga 1 Perú', deporte: 'futbol' },
  { nombre: 'Copa Libertadores', deporte: 'futbol' },
  { nombre: 'UEFA Champions League', deporte: 'futbol' }
];

const FOTOS_INICIALES = [
  { archivo: 'img/foto-1.jpg', titulo: 'En clase', descripcion: 'Un momento en el salón', posicion: 'center 35%', destacada: 0, orden: 1 },
  { archivo: 'img/foto-2.jpg', titulo: 'Descanso', descripcion: 'Recargando energías', posicion: 'center 30%', destacada: 0, orden: 2 },
  { archivo: 'img/portada.jpg', titulo: 'La facultad de noche', descripcion: 'El campus iluminado', posicion: 'center 42%', destacada: 1, orden: 3 },
  { archivo: 'img/equipo.jpg', titulo: 'El equipo', descripcion: 'Futsal junto a la mascota', posicion: 'center 55%', destacada: 0, orden: 4 },
  { archivo: 'img/facultad.jpg', titulo: 'Vista del campus', descripcion: 'Desde el piso superior de la facultad', posicion: 'center 62%', destacada: 0, orden: 5 }
];

async function ejecutarSemilla(bd) {
  await inicializarEsquema(bd);

  // 1. Admin inicial si no existe ningún administrador
  const adminExiste = await bd.obtenerUno(
    "SELECT id FROM usuarios WHERE rol = 'admin' LIMIT 1"
  );
  if (!adminExiste) {
    await registrarUsuario(
      bd,
      {
        nombreUsuario: entorno.adminInicial.usuario,
        correo: entorno.adminInicial.correo,
        clave: entorno.adminInicial.clave
      },
      { rol: 'admin', bonoCentavos: entorno.reglas.bonoBienvenidaCentavos }
    );
  }

  // 2. Ligas iniciales
  for (const liga of LIGAS_INICIALES) {
    const existe = await bd.obtenerUno('SELECT id FROM ligas WHERE nombre = ?', [liga.nombre]);
    if (!existe) {
      await bd.ejecutar(
        'INSERT INTO ligas (nombre, deporte, activa) VALUES (?, ?, 1)',
        [liga.nombre, liga.deporte]
      );
    }
  }

  // 3. Fotos de la galería
  for (const foto of FOTOS_INICIALES) {
    const existe = await bd.obtenerUno('SELECT id FROM fotos_galeria WHERE archivo = ?', [foto.archivo]);
    if (!existe) {
      await bd.ejecutar(
        `INSERT INTO fotos_galeria (archivo, titulo, descripcion, posicion, destacada, orden)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [foto.archivo, foto.titulo, foto.descripcion, foto.posicion, foto.destacada, foto.orden]
      );
    }
  }
}

if (require.main === module) {
  (async () => {
    const bd = obtenerBd();
    try {
      await ejecutarSemilla(bd);
      console.log(`Semilla ejecutada correctamente en motor ${bd.motor}.`);
    } finally {
      await bd.cerrar();
    }
  })().catch(err => {
    console.error('Error al ejecutar la semilla:', err);
    process.exit(1);
  });
}

module.exports = { ejecutarSemilla };
