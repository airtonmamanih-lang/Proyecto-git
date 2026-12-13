const express = require('express');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const db = require('./db');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ---------- Base de datos SQLite: Registro e Inicio de Sesión ----------
app.post('/api/registro', async (req, res) => {
  try {
    const {
      nombre_completo,
      codigo_estudiante,
      correo_institucional,
      password,
      escuela_profesional,
      ciclo,
      intereses
    } = req.body;

    if (!nombre_completo || !nombre_completo.trim()) {
      return res.status(400).json({ error: 'Ingresa tu nombre completo.' });
    }
    if (!/^\d{8}$/.test(String(codigo_estudiante || '').trim())) {
      return res.status(400).json({ error: 'El código de estudiante debe tener 8 dígitos.' });
    }
    if (!String(correo_institucional || '').trim().toLowerCase().endsWith('@unmsm.edu.pe')) {
      return res.status(400).json({ error: 'Debes usar tu correo institucional @unmsm.edu.pe.' });
    }
    if (!password || password.length < 8) {
      return res.status(400).json({ error: 'La contraseña debe tener al menos 8 caracteres.' });
    }
    if (!escuela_profesional) {
      return res.status(400).json({ error: 'Selecciona tu escuela profesional.' });
    }
    const cicloNum = Number(ciclo);
    if (!cicloNum || cicloNum < 1 || cicloNum > 12) {
      return res.status(400).json({ error: 'El ciclo debe estar entre 1 y 12.' });
    }

    const password_hash = await bcrypt.hash(password, 10);

    const stmt = db.prepare(`
      INSERT INTO usuarios (
        nombre_completo, codigo_estudiante, correo_institucional,
        password_hash, escuela_profesional, ciclo, intereses
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const info = stmt.run(
      nombre_completo.trim(),
      String(codigo_estudiante).trim(),
      correo_institucional.trim().toLowerCase(),
      password_hash,
      escuela_profesional,
      cicloNum,
      (intereses || '').trim()
    );

    res.status(201).json({
      mensaje: 'Cuenta creada con éxito',
      usuario: {
        id: info.lastInsertRowid,
        nombre_completo: nombre_completo.trim(),
        codigo_estudiante: String(codigo_estudiante).trim(),
        correo_institucional: correo_institucional.trim().toLowerCase(),
        escuela_profesional,
        ciclo: cicloNum,
        intereses: (intereses || '').trim(),
        saldo: 1000
      }
    });
  } catch (err) {
    if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      return res.status(409).json({ error: 'Ese código de estudiante o correo ya está registrado.' });
    }
    console.error(err);
    res.status(500).json({ error: 'Error interno al crear la cuenta.' });
  }
});

app.post('/api/login', async (req, res) => {
  try {
    const { correo_institucional, password } = req.body;
    const correo = String(correo_institucional || '').trim().toLowerCase();

    const usuario = db
      .prepare('SELECT * FROM usuarios WHERE correo_institucional = ?')
      .get(correo);

    if (!usuario) {
      return res.status(401).json({ error: 'Correo o contraseña incorrectos.' });
    }

    const coincide = await bcrypt.compare(password || '', usuario.password_hash);
    if (!coincide) {
      return res.status(401).json({ error: 'Correo o contraseña incorrectos.' });
    }

    res.json({
      mensaje: 'Inicio de sesión exitoso',
      usuario: {
        id: usuario.id,
        nombre_completo: usuario.nombre_completo,
        codigo_estudiante: usuario.codigo_estudiante,
        correo_institucional: usuario.correo_institucional,
        escuela_profesional: usuario.escuela_profesional,
        ciclo: usuario.ciclo,
        intereses: usuario.intereses,
        saldo: usuario.saldo
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error interno al iniciar sesión.' });
  }
});

// ---------- "Base de datos" en archivo JSON (Partidos y Apuestas) ----------
const FILE = path.join(__dirname, 'data.json');
const fresh = () => ({ bal: 1000, matches: [], bets: [] });
let D;
try { D = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { D = fresh(); }
if (D.matches.some(m => !m.mk || !m.mk[0] || !m.mk[0].sels)) D = fresh();
const save = () => fs.writeFileSync(FILE, JSON.stringify(D, null, 2));

const rnd = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
const r2 = x => Math.round(x * 100) / 100;
const MARGIN = 0.93;
const odd = p => Math.max(1.05, r2(MARGIN / Math.min(Math.max(p, 0.03), 0.97)));

// ---------- Jugadores por equipo (apuesta "Jugador anota gol") ----------
const TEAMS = {
  G1: { nombre: 'FISICHULONES', jugadores: [
    'Edson Daniel Erazo Huaman', 'Fabrizio David Cerna Pariona', 'Fabian Matias Alvarez',
    'Herrera Quiñones Luis Guillermo', 'Jefersson Aarón Cconislla Puma', 'Colque Canales Cristopher Kevin',
    'Zegarra Huaman Matias Nicolas', 'Celis Viera Jhonatan Felix', 'Anastacio Garcia Nilthon Pascual',
    'Gomez Gutierrez David Adrian', 'Aiquipa Fernandez Alonso David', 'Diaz Padilla Piero Aaron'
  ] },
  G2: { nombre: 'LOS CAMINANTES FC', jugadores: [
    'Jhon Jairo Florecin Sernaque', 'Paolo Alfredo Luyo García', 'Sebastian Emanuel Machaca Ponce',
    'Aldo Laura Ñahuinripa', 'José Javier Gutiérrez Bicerra', 'Yeffry Paolo Huari Velásquez',
    'Fabricio Paolo Huere Sanchez', 'Jesus Jamir Braco Quiñonez', 'Nelson Enrique Cárdenas Barrientos'
  ] },
  G3: { nombre: 'VODKA JUNIORS FC', jugadores: [
    'Flores Culqui, Luis Brandon', 'Ligas Saravia, Sebastian Alexander', 'Mamani Huahualuque, Airton Abedal',
    'Marina Mitma, Rafael Ricardo', 'Moreno Munaylla, José Mauricio', 'Navarro Cordova, Pablo Alonso',
    'Ortiz Pareja, Alvaro André', 'Quicaño Barrientos, Siang Alexander', 'Quispe Carhuancota, Juan Pablo',
    'Rios Tayo, Bruno Valentino', 'Riveros Huallpa, Leonardo Mijael'
  ] },
  G4: { nombre: 'LOS SERGIOS FC', jugadores: [
    'Sanchez Hinostroza Jose Jamir', 'Marin Yachachin Fabio Alexander', 'Barrientos Soto Cristhian Alexander',
    'Pacara Ponciano Jose Miguel', 'Matias Lomas Juan Jesus', 'Paez Laura Sebastian Johan',
    'Oropeza Cubas Edwin Josue', 'Montenegro Muñoz Jean Ricardo', 'Loaiza Gonzales Mateo Sebastian',
    'Torres Limaylla Victor Jesus'
  ] },
  G5: { nombre: 'NO STARS', jugadores: [
    'Jefferson Giovanni Leon Gutierrez', 'Ricra Vargas Willy Ibraim', 'Jorge Luis Cabezas Zavala',
    'Arian David Orozco Galarreta', 'Arpasi Nole Alejandro Rafael', 'Ruiz Riva Jhon Aldair',
    'Poblete Rengifo Emanuel Alfonso', 'Mathias Franco Salazar Trigoso', 'Angel Josue Cruz Mora',
    'Adrian Garcia Prado'
  ] },
  G6: { nombre: 'LOS HIJOS DE BOBASEX', jugadores: [
    'Christopher Josue Salazar Huamani', 'Manuel Castillo Flores', 'Jesús Castillo Sáez',
    'Angel Bobadilla Sanz', 'Marlon Morales Japa', 'Andreé Sebastián Teves Borja',
    'Torrealva Lopez, Geremy Favian', 'Vilcapoma Ames Sebastián', 'Fernandez Quique, Jose Manuel'
  ] }
};

// Normaliza (sin tildes, sin espacios ni símbolos) para comparar nombres de equipo
const normTeam = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '');

// Acepta "G3", "VODKA JUNIORS FC", "vodka juniors", etc.
function findTeam(name) {
  const n = normTeam(name);
  if (!n) return null;
  for (const [code, t] of Object.entries(TEAMS)) {
    const full = normTeam(t.nombre);
    if (n === code || n === full) return t;
    if (n.length >= 4 && (full.startsWith(n) || n.includes(full))) return t;
  }
  return null;
}

// Mercado "Jugador anota gol" (uno por equipo, solo si el equipo está en TEAMS)
function scorerMarkets(h, a) {
  const out = [];
  [['h', h, 2.0], ['a', a, 1.5]].forEach(([side, name, mean]) => {
    const t = findTeam(name);
    if (!t) return;
    const n = t.jugadores.length;
    const sels = t.jugadores.map((p, i) => {
      const prob = (1 - Math.exp(-mean / n)) * (1 + (Math.random() - 0.5) * 0.4);
      return { id: `scorer${side}:${i}`, label: p, odd: odd(prob) };
    });
    out.push({ k: `scorer${side}`, name: `${t.nombre} - Jugador anota gol`, g: ['scorer', 'goals'], cols: 2, lines: true, sels });
  });
  return out;
}

const LINES = {
  goals:     { name: 'Goles totales Más/Menos',          g: ['pop', 'goals'],     lines: [0.5, 1.5, 2.5, 3.5, 4.5], mean: 2.7, sc: 0.9 },
  corners:   { name: 'Más/Menos Córners',                g: ['pop', 'corners'],   lines: [7.5, 8.5, 9.5, 10.5, 11.5], mean: 9.8, sc: 2.2 },
  hcorners:  { name: '{h} Más/Menos Córners',            g: ['corners'],          lines: [3.5, 4.5, 5.5, 6.5], mean: 5.3, sc: 1.6 },
  acorners:  { name: '{a} Más/Menos Córners',            g: ['corners'],          lines: [3.5, 4.5, 5.5, 6.5], mean: 4.5, sc: 1.6 },
  fhcorners: { name: 'Córners en Primer Tiempo',         g: ['corners', 'fh'],    lines: [3.5, 4.5, 5.5], mean: 4.6, sc: 1.6 },
  cards:     { name: 'Tarjetas Totales Más/Menos',       g: ['pop', 'cards'],     lines: [2.5, 3.5, 4.5, 5.5, 6.5], mean: 4.4, sc: 1.4 },
  fhcards:   { name: 'Tarjetas Primer Tiempo Más/Menos', g: ['cards', 'fh'],      lines: [0.5, 1.5, 2.5], mean: 1.9, sc: 1.0 },
  shots:     { name: 'Tiros al Arco',                    g: ['pop', 'stats'],     lines: [5.5, 7.5, 9.5, 11.5], mean: 8.6, sc: 2.3 },
  hshots:    { name: '{h} Tiros al Arco',                g: ['stats'],            lines: [2.5, 3.5, 4.5, 5.5], mean: 4.7, sc: 1.6 },
  ashots:    { name: '{a} Tiros al Arco',                g: ['stats'],            lines: [2.5, 3.5, 4.5, 5.5], mean: 3.9, sc: 1.6 },
  hgoals:    { name: '{h} - Goles totales Más/Menos',    g: ['goals'],            lines: [0.5, 1.5, 2.5], mean: 1.6, sc: 0.8 },
  agoals:    { name: '{a} - Goles totales Más/Menos',    g: ['goals'],            lines: [0.5, 1.5, 2.5], mean: 1.1, sc: 0.8 },
  fhgoals:   { name: 'Goles en Primer Tiempo',           g: ['goals', 'fh'],      lines: [0.5, 1.5, 2.5], mean: 1.2, sc: 0.7 }
};

function makeMarkets(h, a) {
  let ph = 0.28 + Math.random() * 0.34, pa = 0.14 + Math.random() * 0.26;
  let pd = Math.max(0.16, 1 - ph - pa);
  const s = ph + pd + pa; ph /= s; pd /= s; pa /= s;
  const jit = () => 1 + (Math.random() - 0.5) * 0.08;
  const sel = (id, label, p) => ({ id, label, odd: odd(p) });
  const fmt = L => (L > 0 ? '+' + L : String(L));

  const lineMarket = k => {
    const c = LINES[k], sels = [];
    c.lines.forEach(L => {
      const p = 1 / (1 + Math.exp((L - c.mean) / c.sc));
      sels.push(sel(`${k}:o${L}`, `Más de ${L}`, p * jit()));
      sels.push(sel(`${k}:u${L}`, `Menos de ${L}`, (1 - p) * jit()));
    });
    return { k, name: c.name.replace('{h}', h).replace('{a}', a), g: c.g, cols: 2, lines: true, sels };
  };

  const pb = 0.42 + Math.random() * 0.18;
  const pc = 0.6 + Math.random() * 0.2;
  const f = 0.54, ph1 = f * ph / (ph + pa), pa1 = f - ph1;

  const hcp = { k: 'hcp', name: 'Hándicap', g: ['hcp'], cols: 2, lines: true, sels: [] };
  [[-1.5, ph * 0.42], [-0.5, ph], [0.5, ph + pd], [1.5, 1 - pa * 0.4]].forEach(([L, p]) => {
    hcp.sels.push(sel(`hcp:h${L}`, `${h} (${fmt(L)})`, p));
    hcp.sels.push(sel(`hcp:a${-L}`, `${a} (${fmt(-L)})`, 1 - p));
  });

  return [
    { k: 'x12', name: 'Resultado del partido', g: ['pop'], cols: 3, sels: [sel('x12:1', h, ph), sel('x12:x', 'Empate', pd), sel('x12:2', a, pa)] },
    { k: 'dc', name: 'Doble oportunidad', g: ['pop'], cols: 3, sels: [sel('dc:1x', `${h} o Empate`, ph + pd), sel('dc:12', `${h} o ${a}`, ph + pa), sel('dc:x2', `Empate o ${a}`, pd + pa)] },
    lineMarket('goals'),
    { k: 'btts', name: 'Ambos equipos anotan', g: ['pop', 'goals'], cols: 2, sels: [sel('btts:y', 'Sí', pb), sel('btts:n', 'No', 1 - pb)] },
    lineMarket('corners'), lineMarket('hcorners'), lineMarket('acorners'),
    lineMarket('cards'),
    { k: 'bothcards', name: 'Ambos equipos reciben una tarjeta', g: ['cards'], cols: 2, sels: [sel('bothcards:y', 'Sí', pc), sel('bothcards:n', 'No', 1 - pc)] },
    lineMarket('shots'), lineMarket('hshots'), lineMarket('ashots'),
    lineMarket('hgoals'), lineMarket('agoals'),
    { k: 'oddeven', name: 'Goles Par/Impar', g: ['goals'], cols: 2, sels: [sel('oddeven:o', 'Impar', 0.5), sel('oddeven:e', 'Par', 0.5)] },
    { k: 'fh1x2', name: 'Resultado Primer Tiempo', g: ['fh'], cols: 3, sels: [sel('fh1x2:1', h, ph1), sel('fh1x2:x', 'Empate', 1 - f), sel('fh1x2:2', a, pa1)] },
    lineMarket('fhgoals'), lineMarket('fhcorners'), lineMarket('fhcards'),
    hcp,
    ...scorerMarkets(h, a)
  ];
}

// Agrega el mercado a partidos viejos (aún sin jugar) que se crearon antes de esta función
D.matches.forEach(m => {
  if (m.res) return;
  const extra = scorerMarkets(m.h, m.a).filter(x => !m.mk.some(y => y.k === x.k));
  if (extra.length) { m.mk.push(...extra); save(); }
});

const STAT = {
  goals: r => r.gh + r.ga, hgoals: r => r.gh, agoals: r => r.ga, fhgoals: r => r.fhh + r.fha,
  corners: r => r.ch + r.ca, hcorners: r => r.ch, acorners: r => r.ca, fhcorners: r => r.fhch + r.fhca,
  cards: r => r.yh + r.ya, fhcards: r => r.fhyh + r.fhya,
  shots: r => r.sh + r.sa, hshots: r => r.sh, ashots: r => r.sa
};

function wins(sid, r) {
  const [k, c] = sid.split(':');
  if (STAT[k]) { const L = parseFloat(c.slice(1)), v = STAT[k](r); return c[0] === 'o' ? v > L : v < L; }
  switch (k) {
    case 'x12':  return c === '1' ? r.gh > r.ga : c === '2' ? r.ga > r.gh : r.gh === r.ga;
    case 'dc':   return c === '1x' ? r.gh >= r.ga : c === '12' ? r.gh !== r.ga : r.ga >= r.gh;
    case 'btts': return (r.gh > 0 && r.ga > 0) === (c === 'y');
    case 'bothcards': return (r.yh > 0 && r.ya > 0) === (c === 'y');
    case 'fh1x2': return c === '1' ? r.fhh > r.fha : c === '2' ? r.fha > r.fhh : r.fhh === r.fha;
    case 'hcp': { const L = parseFloat(c.slice(1)); return c[0] === 'h' ? r.gh + L > r.ga : r.ga + L > r.gh; }
    case 'scorerh': return (r.sch || []).includes(+c);
    case 'scorera': return (r.sca || []).includes(+c);
    case 'oddeven': return ((r.gh + r.ga) % 2 === 1) === (c === 'o');
  }
  return false;
}

function playMatch(m) {
  const gh = rnd(0, 4), ga = rnd(0, 3), ch = rnd(2, 9), ca = rnd(1, 8), yh = rnd(0, 4), ya = rnd(0, 4);
  // Por cada gol se elige al azar qué jugador del equipo lo anotó
  const scorers = (team, goals) => {
    const t = findTeam(team);
    return t ? Array.from({ length: goals }, () => rnd(0, t.jugadores.length - 1)) : [];
  };
  return {
    gh, ga, fhh: rnd(0, gh), fha: rnd(0, ga),
    ch, ca, fhch: rnd(0, Math.ceil(ch * 0.6)), fhca: rnd(0, Math.ceil(ca * 0.6)),
    yh, ya, fhyh: rnd(0, yh), fhya: rnd(0, ya),
    sh: rnd(1, 8), sa: rnd(0, 7),
    sch: scorers(m.h, gh), sca: scorers(m.a, ga)
  };
}

// ---------- API Partidos y Apuestas ----------
app.get('/api/state', (req, res) => res.json(D));

app.post('/api/matches', (req, res) => {
  const h = String(req.body.h || '').trim().slice(0, 40);
  const a = String(req.body.a || '').trim().slice(0, 40);
  if (!h || !a) return res.status(400).json({ error: 'Faltan los nombres de los equipos' });
  const t = Math.ceil(Date.now() / 3600000) * 3600000 + rnd(1, 72) * 3600000;
  D.matches.unshift({ id: Date.now(), h, a, t, mk: makeMarkets(h, a), res: null });
  save(); res.json(D);
});

app.delete('/api/matches/:id', (req, res) => {
  D.matches = D.matches.filter(m => m.id !== +req.params.id);
  save(); res.json(D);
});

app.post('/api/matches/:id/simulate', (req, res) => {
  const m = D.matches.find(x => x.id === +req.params.id);
  if (!m || m.res) return res.status(400).json({ error: 'Partido no válido' });
  m.res = playMatch(m);
  m.mk.forEach(x => x.sels.forEach(s => { s.w = wins(s.id, m.res); }));

  D.bets.forEach(b => {
    if (b.st !== 'pend') return;
    let done = true, lost = false;
    b.legs.forEach(l => {
      const mm = D.matches.find(x => x.id === l.mid);
      if (!mm || !mm.res) { done = false; return; }
      if (!wins(l.sid, mm.res)) lost = true;
    });
    if (lost) b.st = 'lost';
    else if (done) { b.st = 'won'; D.bal = r2(D.bal + b.stake * b.odd); }
  });
  save(); res.json(D);
});

app.post('/api/bets', (req, res) => {
  const stake = +req.body.stake;
  const legsIn = Array.isArray(req.body.legs) ? req.body.legs : [];
  if (!(stake > 0) || stake > D.bal) return res.status(400).json({ error: 'Monto inválido o saldo insuficiente' });
  if (!legsIn.length || legsIn.length > 30) return res.status(400).json({ error: 'Cupón vacío o con demasiadas selecciones' });

  const legs = [], seen = new Set();
  for (const l of legsIn) {
    const m = D.matches.find(x => x.id === +l.mid);
    const mk = m && m.mk.find(x => x.k === l.k);
    const s = mk && mk.sels.find(z => z.id === l.sid);
    const key = l.mid + l.k;
    if (!m || m.res || !s || seen.has(key)) return res.status(400).json({ error: 'Selección inválida' });
    seen.add(key);
    legs.push({ mid: m.id, k: l.k, sid: s.id, odd: s.odd, name: `${m.h} vs ${m.a}`, mname: mk.name, label: s.label });
  }
  const total = legs.reduce((acc, l) => acc * l.odd, 1);
  D.bal = r2(D.bal - stake);
  D.bets.unshift({ id: Date.now(), stake, odd: total, st: 'pend', legs });
  save(); res.json(D);
});

app.post('/api/reset', (req, res) => { D = fresh(); save(); res.json(D); });

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`La Jijas corriendo en http://localhost:${PORT}`));