const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ---------- "Base de datos" en archivo JSON ----------
const FILE = path.join(__dirname, 'data.json');
const fresh = () => ({ bal: 1000, matches: [], bets: [] });
let D;
try { D = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { D = fresh(); }
// si data.json es de una versión anterior (mercados simples), se reinicia
if (D.matches.some(m => !m.mk || !m.mk[0] || !m.mk[0].sels)) D = fresh();
const save = () => fs.writeFileSync(FILE, JSON.stringify(D, null, 2));

const rnd = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
const r2 = x => Math.round(x * 100) / 100;
const MARGIN = 0.93; // margen de la casa ~7%
const odd = p => Math.max(1.05, r2(MARGIN / Math.min(Math.max(p, 0.03), 0.97)));

// ---------- Catálogo de mercados Más/Menos (varias líneas cada uno) ----------
// g = pestañas donde aparece | mean/sc = media y dispersión usadas para calcular las cuotas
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

  const pb = 0.42 + Math.random() * 0.18;    // ambos anotan
  const pc = 0.6 + Math.random() * 0.2;      // ambos reciben tarjeta
  const f = 0.54, ph1 = f * ph / (ph + pa), pa1 = f - ph1; // primer tiempo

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
    hcp
  ];
}

// ---------- Resultado simulado y liquidación ----------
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
    case 'oddeven': return ((r.gh + r.ga) % 2 === 1) === (c === 'o');
  }
  return false;
}

function playMatch() {
  const gh = rnd(0, 4), ga = rnd(0, 3), ch = rnd(2, 9), ca = rnd(1, 8), yh = rnd(0, 4), ya = rnd(0, 4);
  return {
    gh, ga, fhh: rnd(0, gh), fha: rnd(0, ga),
    ch, ca, fhch: rnd(0, Math.ceil(ch * 0.6)), fhca: rnd(0, Math.ceil(ca * 0.6)),
    yh, ya, fhyh: rnd(0, yh), fhya: rnd(0, ya),
    sh: rnd(1, 8), sa: rnd(0, 7)
  };
}

// ---------- API ----------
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
  m.res = playMatch();
  m.mk.forEach(x => x.sels.forEach(s => { s.w = wins(s.id, m.res); })); // marca las selecciones ganadoras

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
    seen.add(key); // una selección por mercado
    legs.push({ mid: m.id, k: l.k, sid: s.id, odd: s.odd, name: `${m.h} vs ${m.a}`, mname: mk.name, label: s.label }); // la cuota la fija el servidor
  }
  const total = legs.reduce((acc, l) => acc * l.odd, 1);
  D.bal = r2(D.bal - stake);
  D.bets.unshift({ id: Date.now(), stake, odd: total, st: 'pend', legs });
  save(); res.json(D);
});

app.post('/api/reset', (req, res) => { D = fresh(); save(); res.json(D); });

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`La Jijas corriendo en http://localhost:${PORT}`));