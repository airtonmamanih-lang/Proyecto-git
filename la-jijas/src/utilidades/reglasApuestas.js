const { ErrorNegocio } = require('./dinero');

const CATALOGO_LINEAS = {
  goals:     { nombre: 'Goles totales Más/Menos',          grupos: ['pop', 'goals'],   lineas: [0.5, 1.5, 2.5, 3.5, 4.5], media: 2.7, dispersion: 0.9 },
  corners:   { nombre: 'Más/Menos Córners',                grupos: ['pop', 'corners'], lineas: [7.5, 8.5, 9.5, 10.5, 11.5], media: 9.8, dispersion: 2.2 },
  hcorners:  { nombre: '{h} Más/Menos Córners',            grupos: ['corners'],        lineas: [3.5, 4.5, 5.5, 6.5], media: 5.3, dispersion: 1.6 },
  acorners:  { nombre: '{a} Más/Menos Córners',            grupos: ['corners'],        lineas: [3.5, 4.5, 5.5, 6.5], media: 4.5, dispersion: 1.6 },
  fhcorners: { nombre: 'Córners en Primer Tiempo',         grupos: ['corners', 'fh'],  lineas: [3.5, 4.5, 5.5], media: 4.6, dispersion: 1.6 },
  cards:     { nombre: 'Tarjetas Totales Más/Menos',       grupos: ['pop', 'cards'],   lineas: [2.5, 3.5, 4.5, 5.5, 6.5], media: 4.4, dispersion: 1.4 },
  fhcards:   { nombre: 'Tarjetas Primer Tiempo Más/Menos', grupos: ['cards', 'fh'],    lineas: [0.5, 1.5, 2.5], media: 1.9, dispersion: 1.0 },
  shots:     { nombre: 'Tiros al Arco',                    grupos: ['pop', 'stats'],   lineas: [5.5, 7.5, 9.5, 11.5], media: 8.6, dispersion: 2.3 },
  hshots:    { nombre: '{h} Tiros al Arco',                grupos: ['stats'],          lineas: [2.5, 3.5, 4.5, 5.5], media: 4.7, dispersion: 1.6 },
  ashots:    { nombre: '{a} Tiros al Arco',                grupos: ['stats'],          lineas: [2.5, 3.5, 4.5, 5.5], media: 3.9, dispersion: 1.6 },
  hgoals:    { nombre: '{h} - Goles totales Más/Menos',    grupos: ['goals'],          lineas: [0.5, 1.5, 2.5], media: 1.6, dispersion: 0.8 },
  agoals:    { nombre: '{a} - Goles totales Más/Menos',    grupos: ['goals'],          lineas: [0.5, 1.5, 2.5], media: 1.1, dispersion: 0.8 },
  fhgoals:   { nombre: 'Goles en Primer Tiempo',           grupos: ['goals', 'fh'],    lineas: [0.5, 1.5, 2.5], media: 1.2, dispersion: 0.7 }
};

const EXTRACTOR_ESTADISTICA = {
  goals: r => r.gh + r.ga,
  hgoals: r => r.gh,
  agoals: r => r.ga,
  fhgoals: r => r.fhh + r.fha,
  corners: r => r.ch + r.ca,
  hcorners: r => r.ch,
  acorners: r => r.ca,
  fhcorners: r => r.fhch + r.fhca,
  cards: r => r.yh + r.ya,
  fhcards: r => r.fhyh + r.fhya,
  shots: r => r.sh + r.sa,
  hshots: r => r.sh,
  ashots: r => r.sa
};

function esGanadora(claveSeleccion, stats) {
  const [mercado, codigo] = String(claveSeleccion || '').split(':');
  if (!mercado || !codigo) return false;

  if (EXTRACTOR_ESTADISTICA[mercado]) {
    const linea = parseFloat(codigo.slice(1));
    const valor = EXTRACTOR_ESTADISTICA[mercado](stats);
    return codigo[0] === 'o' ? valor > linea : valor < linea;
  }

  switch (mercado) {
    case 'x12':
      return codigo === '1'
        ? stats.gh > stats.ga
        : codigo === '2'
          ? stats.ga > stats.gh
          : stats.gh === stats.ga;
    case 'dc':
      return codigo === '1x'
        ? stats.gh >= stats.ga
        : codigo === '12'
          ? stats.gh !== stats.ga
          : stats.ga >= stats.gh;
    case 'btts':
      return (stats.gh > 0 && stats.ga > 0) === (codigo === 'y');
    case 'bothcards':
      return (stats.yh > 0 && stats.ya > 0) === (codigo === 'y');
    case 'fh1x2':
      return codigo === '1'
        ? stats.fhh > stats.fha
        : codigo === '2'
          ? stats.fha > stats.fhh
          : stats.fhh === stats.fha;
    case 'hcp': {
      const linea = parseFloat(codigo.slice(1));
      return codigo[0] === 'h'
        ? stats.gh + linea > stats.ga
        : stats.ga + linea > stats.gh;
    }
    case 'oddeven':
      return ((stats.gh + stats.ga) % 2 === 1) === (codigo === 'o');
    default:
      return false;
  }
}

function enteroNoNegativo(valor, nombreCampo) {
  const n = Number(valor);
  if (!Number.isInteger(n) || n < 0 || n > 99) {
    throw new ErrorNegocio(`El campo "${nombreCampo}" debe ser un entero entre 0 y 99.`, 400);
  }
  return n;
}

function validarEstadisticasReales(entrada) {
  if (!entrada || typeof entrada !== 'object') {
    throw new ErrorNegocio('Debes ingresar las estadísticas del partido.', 400);
  }

  const s = {
    gh: enteroNoNegativo(entrada.gh, 'Goles local'),
    ga: enteroNoNegativo(entrada.ga, 'Goles visitante'),
    fhh: enteroNoNegativo(entrada.fhh, 'Goles local 1T'),
    fha: enteroNoNegativo(entrada.fha, 'Goles visitante 1T'),
    ch: enteroNoNegativo(entrada.ch, 'Córners local'),
    ca: enteroNoNegativo(entrada.ca, 'Córners visitante'),
    fhch: enteroNoNegativo(entrada.fhch, 'Córners local 1T'),
    fhca: enteroNoNegativo(entrada.fhca, 'Córners visitante 1T'),
    yh: enteroNoNegativo(entrada.yh, 'Tarjetas local'),
    ya: enteroNoNegativo(entrada.ya, 'Tarjetas visitante'),
    fhyh: enteroNoNegativo(entrada.fhyh, 'Tarjetas local 1T'),
    fhya: enteroNoNegativo(entrada.fhya, 'Tarjetas visitante 1T'),
    sh: enteroNoNegativo(entrada.sh, 'Tiros al arco local'),
    sa: enteroNoNegativo(entrada.sa, 'Tiros al arco visitante')
  };

  if (s.fhh > s.gh) throw new ErrorNegocio('Los goles del local en 1T no pueden superar sus goles totales.', 400);
  if (s.fha > s.ga) throw new ErrorNegocio('Los goles del visitante en 1T no pueden superar sus goles totales.', 400);
  if (s.fhch > s.ch) throw new ErrorNegocio('Los córners del local en 1T no pueden superar sus córners totales.', 400);
  if (s.fhca > s.ca) throw new ErrorNegocio('Los córners del visitante en 1T no pueden superar sus córners totales.', 400);
  if (s.fhyh > s.yh) throw new ErrorNegocio('Las tarjetas del local en 1T no pueden superar sus tarjetas totales.', 400);
  if (s.fhya > s.ya) throw new ErrorNegocio('Las tarjetas del visitante en 1T no pueden superar sus tarjetas totales.', 400);
  if (s.sh < s.gh) throw new ErrorNegocio('Los tiros al arco del local no pueden ser menores que sus goles.', 400);
  if (s.sa < s.ga) throw new ErrorNegocio('Los tiros al arco del visitante no pueden ser menores que sus goles.', 400);

  return s;
}

const aleatorio = (min, max) => Math.floor(min + Math.random() * (max - min + 1));

function simularEstadisticasCoherentes() {
  const gh = aleatorio(0, 4);
  const ga = aleatorio(0, 3);
  const ch = aleatorio(2, 9);
  const ca = aleatorio(1, 8);
  const yh = aleatorio(0, 4);
  const ya = aleatorio(0, 4);

  return {
    gh,
    ga,
    fhh: aleatorio(0, gh),
    fha: aleatorio(0, ga),
    ch,
    ca,
    fhch: aleatorio(0, Math.min(ch, Math.ceil(ch * 0.6))),
    fhca: aleatorio(0, Math.min(ca, Math.ceil(ca * 0.6))),
    yh,
    ya,
    fhyh: aleatorio(0, yh),
    fhya: aleatorio(0, ya),
    sh: aleatorio(Math.max(1, gh), Math.max(8, gh + 3)),
    sa: aleatorio(ga, Math.max(7, ga + 3))
  };
}

function parsearLinea(clave) {
  const [mercado, codigo] = clave.split(':');
  return {
    mercado,
    codigo,
    dir: codigo[0],
    num: parseFloat(codigo.slice(1))
  };
}

/**
 * Verifica que las selecciones de un mismo partido en Bet Builder
 * sean lógicamente compatibles entre sí (evita apuestas imposibles o contradictorias).
 */
function validarCompatibilidadBetBuilder(clavesMismoPartido) {
  if (!Array.isArray(clavesMismoPartido) || clavesMismoPartido.length <= 1) return;

  const mapa = {};
  for (const clave of clavesMismoPartido) {
    const [m] = clave.split(':');
    if (mapa[m]) {
      throw new ErrorNegocio('No puedes elegir dos selecciones del mismo mercado en un partido.', 400);
    }
    mapa[m] = clave;
  }

  // 1. Resultado (x12) vs Doble oportunidad (dc) redundante o contradictorio
  if (mapa.x12 && mapa.dc) {
    const r = mapa.x12.split(':')[1];
    const d = mapa.dc.split(':')[1];
    if ((r === '1' && d === 'x2') || (r === '2' && d === '1x') || (r === 'x' && d === '12')) {
      throw new ErrorNegocio('Combinación contradictoria entre Resultado del partido y Doble oportunidad.', 400);
    }
  }

  // 2. Resultado (x12) vs Hándicap (hcp) contradictorio
  if (mapa.x12 && mapa.hcp) {
    const r = mapa.x12.split(':')[1];
    const h = parsearLinea(mapa.hcp); // h-1.5, a+1.5, etc.
    if (r === '1' && h.dir === 'a' && h.num < 0) {
      throw new ErrorNegocio('No puedes combinar victoria local con hándicap negativo del visitante.', 400);
    }
    if (r === '2' && h.dir === 'h' && h.num < 0) {
      throw new ErrorNegocio('No puedes combinar victoria visitante con hándicap negativo del local.', 400);
    }
    if (r === 'x' && h.num < 0) {
      throw new ErrorNegocio('Un empate es incompatible con un hándicap negativo.', 400);
    }
  }

  // 3. Resultado (x12) vs Goles totales < 0.5 (0-0 obliga a empate)
  if (mapa.goals) {
    const g = parsearLinea(mapa.goals);
    if (g.dir === 'u' && g.num === 0.5) {
      if (mapa.x12 && mapa.x12 !== 'x12:x') {
        throw new ErrorNegocio('Menos de 0.5 goles (0-0) es incompatible con victoria de un equipo.', 400);
      }
      if (mapa.dc === 'dc:12') {
        throw new ErrorNegocio('Menos de 0.5 goles (0-0) es incompatible con "Local o Visitante".', 400);
      }
      if (mapa.btts === 'btts:y') {
        throw new ErrorNegocio('Menos de 0.5 goles es incompatible con "Ambos equipos anotan: Sí".', 400);
      }
      if (mapa.oddeven === 'oddeven:o') {
        throw new ErrorNegocio('Menos de 0.5 goles (0 goles, par) es incompatible con "Goles Impar".', 400);
      }
    }
    if (g.dir === 'u' && g.num <= 1.5 && mapa.btts === 'btts:y') {
      throw new ErrorNegocio('Ambos equipos anotan requiere al menos 2 goles totales.', 400);
    }
  }

  // 4. Límites de goles por equipo o primer tiempo vs goles totales
  if (mapa.goals) {
    const g = parsearLinea(mapa.goals);
    const subMercados = ['hgoals', 'agoals', 'fhgoals'];
    for (const sm of subMercados) {
      if (!mapa[sm]) continue;
      const sub = parsearLinea(mapa[sm]);
      if (g.dir === 'u' && sub.dir === 'o' && sub.num >= g.num) {
        throw new ErrorNegocio('La línea de goles parcial/equipo supera el máximo permitido en Goles totales.', 400);
      }
    }
  }

  // 5. Ambos anotan vs goles por equipo < 0.5
  if (mapa.btts === 'btts:y') {
    if (mapa.hgoals === 'hgoals:u0.5' || mapa.agoals === 'agoals:u0.5') {
      throw new ErrorNegocio('Ambos equipos anotan es incompatible con Menos de 0.5 goles de un equipo.', 400);
    }
  }

  // 6. Córners parciales vs totales
  if (mapa.corners) {
    const c = parsearLinea(mapa.corners);
    for (const sm of ['hcorners', 'acorners', 'fhcorners']) {
      if (!mapa[sm]) continue;
      const sub = parsearLinea(mapa[sm]);
      if (c.dir === 'u' && sub.dir === 'o' && sub.num >= c.num) {
        throw new ErrorNegocio('La línea de córners seleccionada supera el máximo de Córners totales.', 400);
      }
    }
  }

  // 7. Tarjetas parciales vs totales y Ambos reciben tarjeta
  if (mapa.cards) {
    const t = parsearLinea(mapa.cards);
    if (mapa.fhcards) {
      const sub = parsearLinea(mapa.fhcards);
      if (t.dir === 'u' && sub.dir === 'o' && sub.num >= t.num) {
        throw new ErrorNegocio('Tarjetas 1T no puede superar el límite de Tarjetas totales.', 400);
      }
    }
    if (t.dir === 'u' && t.num <= 1.5 && mapa.bothcards === 'bothcards:y') {
      throw new ErrorNegocio('"Ambos reciben tarjeta: Sí" requiere al menos 2 tarjetas totales.', 400);
    }
  }

  // 8. Tiros al arco parciales vs totales
  if (mapa.shots) {
    const s = parsearLinea(mapa.shots);
    for (const sm of ['hshots', 'ashots']) {
      if (!mapa[sm]) continue;
      const sub = parsearLinea(mapa[sm]);
      if (s.dir === 'u' && sub.dir === 'o' && sub.num >= s.num) {
        throw new ErrorNegocio('Los tiros al arco de un equipo no pueden superar el máximo total.', 400);
      }
    }
  }
}

/**
 * Aplica un ajuste leve de correlación cuando se combinan varios mercados del mismo partido.
 */
function calcularFactorCorrelacion(cantidadLineasMismoPartido) {
  if (cantidadLineasMismoPartido <= 1) return 1;
  return Math.max(0.82, 1 - (cantidadLineasMismoPartido - 1) * 0.04);
}

module.exports = {
  CATALOGO_LINEAS,
  EXTRACTOR_ESTADISTICA,
  esGanadora,
  validarEstadisticasReales,
  simularEstadisticasCoherentes,
  validarCompatibilidadBetBuilder,
  calcularFactorCorrelacion
};
