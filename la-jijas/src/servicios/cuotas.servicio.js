const entorno = require('../configuracion/entorno');
const { CATALOGO_LINEAS } = require('../utilidades/reglasApuestas');
const { redondearCuota } = require('../utilidades/dinero');

const PERFILES_FAVORITISMO = {
  local_fuerte:     { pl: 0.60, pe: 0.23, pv: 0.17 },
  local:            { pl: 0.48, pe: 0.27, pv: 0.25 },
  equilibrado:      { pl: 0.37, pe: 0.28, pv: 0.35 },
  visitante:        { pl: 0.25, pe: 0.27, pv: 0.48 },
  visitante_fuerte: { pl: 0.17, pe: 0.23, pv: 0.60 }
};

function cuotaDesdeProbabilidad(prob, margen) {
  const pAcotada = Math.min(Math.max(prob, 0.03), 0.96);
  return Math.max(1.05, redondearCuota(margen / pAcotada));
}

function generarMercados(equipoLocal, equipoVisitante, opciones = {}) {
  const margen = opciones.margen || entorno.reglas.margenCasa;
  const perfil = PERFILES_FAVORITISMO[opciones.favoritismo] || PERFILES_FAVORITISMO.equilibrado;

  // Variación ligera determinística o controlada para que dos partidos similares no sean idénticos
  const variacion = () => (opciones.deterministico ? 1 : 1 + (Math.random() - 0.5) * 0.06);

  let pl = perfil.pl * variacion();
  let pe = perfil.pe * variacion();
  let pv = perfil.pv * variacion();
  const suma = pl + pe + pv;
  pl /= suma;
  pe /= suma;
  pv /= suma;

  const sel = (clave, etiqueta, p) => ({
    claveSeleccion: clave,
    etiqueta,
    cuota: cuotaDesdeProbabilidad(p, margen)
  });

  const fmtHcp = l => (l > 0 ? `+${l}` : String(l));

  const crearMercadoLineas = claveMercado => {
    const cfg = CATALOGO_LINEAS[claveMercado];
    const selecciones = [];
    cfg.lineas.forEach(linea => {
      const pMas = 1 / (1 + Math.exp((linea - cfg.media) / cfg.dispersion));
      selecciones.push(sel(`${claveMercado}:o${linea}`, `Más de ${linea}`, pMas * variacion()));
      selecciones.push(sel(`${claveMercado}:u${linea}`, `Menos de ${linea}`, (1 - pMas) * variacion()));
    });
    return {
      claveMercado,
      nombre: cfg.nombre.replace('{h}', equipoLocal).replace('{a}', equipoVisitante),
      grupos: cfg.grupos,
      columnas: 2,
      esLineas: true,
      selecciones
    };
  };

  const probAmbosAnotan = 0.50 * variacion();
  const probAmbosTarjeta = 0.68 * variacion();
  const factor1T = 0.54;
  const pl1T = (factor1T * pl) / (pl + pv);
  const pv1T = factor1T - pl1T;

  const handicap = {
    claveMercado: 'hcp',
    nombre: 'Hándicap',
    grupos: ['hcp'],
    columnas: 2,
    esLineas: true,
    selecciones: []
  };

  [
    [-1.5, pl * 0.44],
    [-0.5, pl],
    [0.5, pl + pe],
    [1.5, 1 - pv * 0.42]
  ].forEach(([linea, prob]) => {
    handicap.selecciones.push(sel(`hcp:h${linea}`, `${equipoLocal} (${fmtHcp(linea)})`, prob));
    handicap.selecciones.push(sel(`hcp:a${-linea}`, `${equipoVisitante} (${fmtHcp(-linea)})`, 1 - prob));
  });

  return [
    {
      claveMercado: 'x12',
      nombre: 'Resultado del partido',
      grupos: ['pop'],
      columnas: 3,
      esLineas: false,
      selecciones: [
        sel('x12:1', equipoLocal, pl),
        sel('x12:x', 'Empate', pe),
        sel('x12:2', equipoVisitante, pv)
      ]
    },
    {
      claveMercado: 'dc',
      nombre: 'Doble oportunidad',
      grupos: ['pop'],
      columnas: 3,
      esLineas: false,
      selecciones: [
        sel('dc:1x', `${equipoLocal} o Empate`, pl + pe),
        sel('dc:12', `${equipoLocal} o ${equipoVisitante}`, pl + pv),
        sel('dc:x2', `Empate o ${equipoVisitante}`, pe + pv)
      ]
    },
    crearMercadoLineas('goals'),
    {
      claveMercado: 'btts',
      nombre: 'Ambos equipos anotan',
      grupos: ['pop', 'goals'],
      columnas: 2,
      esLineas: false,
      selecciones: [
        sel('btts:y', 'Sí', probAmbosAnotan),
        sel('btts:n', 'No', 1 - probAmbosAnotan)
      ]
    },
    crearMercadoLineas('corners'),
    crearMercadoLineas('hcorners'),
    crearMercadoLineas('acorners'),
    crearMercadoLineas('cards'),
    {
      claveMercado: 'bothcards',
      nombre: 'Ambos equipos reciben una tarjeta',
      grupos: ['cards'],
      columnas: 2,
      esLineas: false,
      selecciones: [
        sel('bothcards:y', 'Sí', probAmbosTarjeta),
        sel('bothcards:n', 'No', 1 - probAmbosTarjeta)
      ]
    },
    crearMercadoLineas('shots'),
    crearMercadoLineas('hshots'),
    crearMercadoLineas('ashots'),
    crearMercadoLineas('hgoals'),
    crearMercadoLineas('agoals'),
    {
      claveMercado: 'oddeven',
      nombre: 'Goles Par/Impar',
      grupos: ['goals'],
      columnas: 2,
      esLineas: false,
      selecciones: [
        sel('oddeven:o', 'Impar', 0.5),
        sel('oddeven:e', 'Par', 0.5)
      ]
    },
    {
      claveMercado: 'fh1x2',
      nombre: 'Resultado Primer Tiempo',
      grupos: ['fh'],
      columnas: 3,
      esLineas: false,
      selecciones: [
        sel('fh1x2:1', equipoLocal, pl1T),
        sel('fh1x2:x', 'Empate', 1 - factor1T),
        sel('fh1x2:2', equipoVisitante, pv1T)
      ]
    },
    crearMercadoLineas('fhgoals'),
    crearMercadoLineas('fhcorners'),
    crearMercadoLineas('fhcards'),
    handicap
  ];
}

module.exports = {
  PERFILES_FAVORITISMO,
  generarMercados
};
