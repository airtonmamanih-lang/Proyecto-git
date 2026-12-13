const GROUPS = [['pop', 'Populares'], ['goals', 'Goles'], ['corners', 'Córners'], ['cards', 'Tarjetas'], ['scorer', 'Goleadores'],
                ['stats', 'Mercados de estadísticas'], ['fh', 'Primer Tiempo'], ['hcp', 'Hándicap'], ['all', 'Todo']];

const COMBOS = [
  ['goals:o2.5', 'corners:o9.5', 'shots:o7.5'],
  ['x12:1', 'cards:o3.5', 'shots:o9.5'],
  ['btts:y', 'corners:o10.5', 'fhgoals:o0.5'],
  ['dc:1x', 'goals:o1.5', 'cards:o2.5']
];

const ESCUELAS_UNMSM = [
  'Ingeniería de Sistemas', 'Ingeniería de Software', 'Ciencias de la Computación', 'Inteligencia Artificial',
  'Ingeniería Industrial', 'Ingeniería Textil y Confecciones', 'Ingeniería de Seguridad y Salud en el Trabajo',
  'Ingeniería Electrónica', 'Ingeniería Eléctrica', 'Ingeniería de Telecomunicaciones', 'Ingeniería Biomédica',
  'Ingeniería Civil', 'Ingeniería Geológica', 'Ingeniería Geográfica', 'Ingeniería de Minas', 'Ingeniería Metalúrgica', 'Ingeniería Ambiental',
  'Ingeniería Química', 'Ingeniería Agroindustrial', 'Química',
  'Matemática', 'Estadística', 'Investigación Operativa', 'Computación Científica',
  'Física', 'Ingeniería Mecánica de Fluidos', 'Geofísica',
  'Ciencias Biológicas', 'Genética y Biotecnología', 'Microbiología y Parasitología',
  'Medicina Humana', 'Obstetricia', 'Enfermería', 'Tecnología Médica', 'Nutrición',
  'Farmacia y Bioquímica', 'Ciencia de los Alimentos', 'Toxicología', 'Odontología', 'Medicina Veterinaria',
  'Psicología', 'Psicología Organizacional y de la Gestión Humana',
  'Administración', 'Administración de Turismo', 'Administración de Negocios Internacionales', 'Marketing',
  'Contabilidad', 'Gestión Tributaria', 'Auditoría Empresarial y del Sector Público',
  'Economía', 'Economía Pública', 'Economía Internacional',
  'Derecho', 'Ciencia Política', 'Literatura', 'Filosofía', 'Lingüística', 'Comunicación Social', 'Arte',
  'Historia', 'Sociología', 'Antropología', 'Arqueología', 'Trabajo Social', 'Geografía', 'Educación', 'Educación Física'
];

let S = { bal: 0, matches: [], bets: [] };
let currentUser = JSON.parse(localStorage.getItem('jijas_user') || 'null');
let authMode = 'register'; // 'login' o 'register'
let slip = [];
let tab = 'm', openM = null, grp = 'pop', stake = 10, slipOpen = false, bb = true;
const folded = {}, showAll = {};

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const color = n => `hsl(${[...n].reduce((a, c) => a + c.charCodeAt(0), 0) * 37 % 360} 55% 42%)`;
const av = n => `<span class="av" style="background:${color(n)}">${esc(n[0].toUpperCase())}</span>`;
const total = () => slip.reduce((a, s) => a * s.odd, 1);
const fdate = t => {
  const s = new Date(t).toLocaleString('es-PE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
  return s.charAt(0).toUpperCase() + s.slice(1);
};

function toast(msg) {
  const t = $('toast');
  if (!t) return alert(msg);
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2800);
}

async function api(method, url, body) {
  try {
    const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    const data = await r.json();
    if (!r.ok) { toast(data.error || 'Error'); return false; }
    S = data; return true;
  } catch { toast('No se pudo conectar con el servidor'); return false; }
}

/* ---------- Cupón ---------- */
function put(m, k, sid) {
  const mk = m.mk.find(x => x.k === k), sel = mk.sels.find(s => s.id === sid);
  slip = slip.filter(s => !(s.mid === m.id && s.k === k));
  slip.push({ mid: m.id, k, sid, odd: sel.odd, label: sel.label, mname: mk.name, name: `${m.h} vs ${m.a}` });
}
function pick(mid, k, sid) {
  const m = S.matches.find(x => x.id === mid), ex = slip.find(s => s.mid === mid && s.k === k);
  if (ex && ex.sid === sid) { slip = slip.filter(s => s !== ex); return render(); }
  if (!bb) slip = slip.filter(s => s.mid !== mid);
  put(m, k, sid); render();
}
function addCombo(mid, i) {
  const m = S.matches.find(x => x.id === mid); bb = true;
  COMBOS[i].forEach(id => { const k = id.split(':')[0]; if (m.mk.some(x => x.k === k)) put(m, k, id); });
  toast('Combinada agregada al cupón'); render();
}

/* ---------- Piezas de interfaz ---------- */
function oddBtn(m, x, s) {
  const on = slip.some(z => z.mid === m.id && z.sid === s.id);
  return `<button class="odd${on ? ' sel' : ''}${m.res && s.w ? ' win' : ''}" ${m.res ? 'disabled' : ''} data-pick="${m.id}|${x.k}|${s.id}"><span>${esc(s.label)}</span><b>${s.odd.toFixed(2)}</b></button>`;
}
const tagOf = m => `<span class="tag${m.res ? ' end' : ''}">${m.res ? 'FINALIZADO' : 'PRÓXIMO'}</span>`;

function mkCard(m, x, i) {
  const key = m.id + ':' + x.k, def = i < 3;
  const open = key in folded ? folded[key] : def;
  let v = `<div class="mc"><div class="mh" data-fold="${key}|${def ? 1 : 0}"><span>${esc(x.name)}</span><span class="bbb">BB</span><span class="chev">${open ? '⌃' : '⌄'}</span></div>`;
  if (open) {
    const sels = x.lines && !showAll[key] ? x.sels.slice(0, 6) : x.sels;
    v += `<div class="grid c${x.cols}">${sels.map(s => oddBtn(m, x, s)).join('')}</div>`;
    if (x.lines && x.sels.length > 6) v += `<button class="all" data-all="${key}">${showAll[key] ? 'MOSTRAR MENOS' : 'MOSTRAR TODO'}</button>`;
  }
  return v + '</div>';
}

function viewCombos(m) {
  const cards = COMBOS.map((ids, i) => {
    const rows = ids.map(id => {
      const mk = m.mk.find(x => x.k === id.split(':')[0]);
      const s = mk && mk.sels.find(z => z.id === id);
      return s ? { mk, s } : null;
    }).filter(Boolean);
    if (rows.length < 2) return '';
    const o = rows.reduce((a, r) => a * r.s.odd, 1);
    return `<div class="cb"><span class="tag pu">COMBINADA</span>` +
      rows.map(r => `<div class="cr">○ ${esc(r.mk.name)} - <b>${esc(r.s.label)}</b></div>`).join('') +
      `<button class="odd cbtn" data-combo="${m.id}|${i}"><span>AGREGAR AL CUPÓN</span><b>${o.toFixed(2)}</b></button></div>`;
  }).join('');
  return `<h3 class="sec">MEJORES CUOTAS</h3><div class="combos">${cards}</div>`;
}

/* ---------- Vistas ---------- */
function viewList() {
  if (!S.matches.length) return '<div class="card pad mu">Aún no hay partidos. Ve a «ADMIN» y crea uno con los nombres de los equipos.</div>';
  return S.matches.map(m => {
    const x = m.mk.find(k => k.k === 'x12');
    return `<div class="card"><div class="ch"><span>${fdate(m.t)}</span>${tagOf(m)}</div>
      <div class="teams" data-open="${m.id}">
        <div class="team">${av(m.h)}${esc(m.h)}${m.res ? `<span class="score">${m.res.gh}</span>` : ''}</div>
        <div class="team">${av(m.a)}${esc(m.a)}${m.res ? `<span class="score">${m.res.ga}</span>` : ''}</div>
      </div>
      <div class="opts3">${x.sels.map(s => oddBtn(m, x, s)).join('')}</div>
      <button class="more" data-open="${m.id}">+${m.mk.length - 1} mercados ›</button></div>`;
  }).join('');
}

// Nombres de los jugadores que anotaron (según el mercado "Jugador anota gol")
const scorersOf = m => m.mk.filter(x => x.k === 'scorerh' || x.k === 'scorera').flatMap(x => x.sels.filter(s => s.w).map(s => s.label));

function viewDetail(m) {
  const r = m.res;
  let v = `<button class="back" data-back>‹ Volver a partidos</button>
    <div class="hero"><div class="hd">${fdate(m.t)}</div>
      <div class="hv"><span class="ht">${esc(m.h)} ${av(m.h)}</span><span class="vs">${r ? `${r.gh} - ${r.ga}` : 'vs'}</span><span class="ht">${av(m.a)} ${esc(m.a)}</span></div>
      ${r ? `<div class="hs">1T ${r.fhh}-${r.fha} · Córners ${r.ch + r.ca} · Tarjetas ${r.yh + r.ya} · Tiros al arco ${r.sh + r.sa}${scorersOf(m).length ? ' · Goles de: ' + esc(scorersOf(m).join(', ')) : ''}</div>` : ''}
    </div>
    <div class="tabs">${GROUPS.map(([g, n]) => `<button class="${grp === g ? 'on' : ''}" data-g="${g}">${n}</button>`).join('')}
      <span class="bbt">Bet Builder <button class="sw${bb ? ' on' : ''}" data-bb></button></span></div>`;
  if (grp === 'pop' && !r) v += viewCombos(m);
  m.mk.filter(x => grp === 'all' || x.g.includes(grp)).forEach((x, i) => { v += mkCard(m, x, i); });
  return v;
}

function viewBets() {
  if (!S.bets.length) return '<div class="card pad mu">Todavía no tienes apuestas.</div>';
  return S.bets.map(b => {
    const st = b.st === 'pend' ? ['PENDIENTE', ''] : b.st === 'won' ? ['GANADA', ' ok'] : ['PERDIDA', ' no'];
    return `<div class="card"><div class="ch"><span>${b.legs.length} selección(es) · Cuota ${b.odd.toFixed(2)}</span><span class="tag${st[1]}">${st[0]}</span></div><div class="pad">` +
      b.legs.map(l => `<div class="leg">${esc(l.name)}<span>${esc(l.mname)}: ${esc(l.label)} @ ${l.odd.toFixed(2)}</span></div>`).join('') +
      `<div class="row"><span>Apuesta S/ ${b.stake.toFixed(2)}</span><b>${b.st === 'won' ? '+ ' : 'Pago '}S/ ${(b.stake * b.odd).toFixed(2)}</b></div></div></div>`;
  }).join('');
}

function viewAdmin() {
  let v = `<div class="card pad"><div class="mt">Agregar partido</div>
    <div class="f2"><input id="th" placeholder="Equipo local"><input id="ta" placeholder="Equipo visitante"></div>
    <button class="btn" id="add">Crear partido</button>
    <p class="mu">Solo escribes los nombres: las cuotas de más de 15 mercados se generan solas.</p></div>
    <div class="card pad"><div class="mt">Partidos</div>`;
  if (!S.matches.length) v += '<span class="mu">Sin partidos.</span>';
  S.matches.forEach(m => {
    v += `<div class="row"><span>${esc(m.h)} vs ${esc(m.a)}${m.res ? ' ✔' : ''}</span><span>${m.res ? '' : `<button class="btn s" data-sim="${m.id}">Simular resultado</button>`}<button class="btn s" data-del="${m.id}">Borrar</button></span></div>`;
  });
  return v + '<button class="btn s" id="reset">Reiniciar todo</button></div>';
}

/* ---------- Vista de Cuenta (Login / Registro SQLite) ---------- */
function viewAccount() {
  if (currentUser) {
    return `<div class="auth-box">
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:16px;">
        ${av(currentUser.nombre_completo)}
        <div>
          <h3 style="margin:0;">${esc(currentUser.nombre_completo)}</h3>
          <small class="mu">${esc(currentUser.correo_institucional)}</small>
        </div>
      </div>
      <div class="row"><span>Código de estudiante</span><b>${esc(currentUser.codigo_estudiante)}</b></div>
      <div class="row"><span>Escuela profesional</span><b>${esc(currentUser.escuela_profesional)}</b></div>
      <div class="row"><span>Ciclo</span><b>${esc(currentUser.ciclo)}° ciclo</b></div>
      <div class="row"><span>Intereses</span><b>${esc(currentUser.intereses || 'Ninguno')}</b></div>
      <button class="auth-submit" id="logoutBtn" style="margin-top:18px;background:#3a2f35;">Cerrar sesión</button>
    </div>`;
  }

  const tabsHtml = `<div class="auth-tabs">
    <button type="button" data-authmode="login" class="${authMode === 'login' ? 'active' : ''}">Iniciar sesión</button>
    <button type="button" data-authmode="register" class="${authMode === 'register' ? 'active' : ''}">Crear cuenta</button>
  </div>`;

  if (authMode === 'login') {
    return `<div class="auth-box">${tabsHtml}
      <form id="loginForm">
        <div class="auth-field">
          <label>Correo institucional</label>
          <input type="email" id="logCorreo" placeholder="tucorreo@unmsm.edu.pe" required>
        </div>
        <div class="auth-field">
          <label>Contraseña</label>
          <input type="password" id="logPass" placeholder="Tu contraseña" required>
        </div>
        <button type="submit" class="auth-submit">Iniciar sesión</button>
      </form>
    </div>`;
  }

  return `<div class="auth-box">${tabsHtml}
    <form id="registerForm">
      <div class="auth-field">
        <label>Nombre completo</label>
        <input type="text" id="regNombre" placeholder="Nombres y apellidos" required>
      </div>
      <div class="auth-field">
        <label>Código de estudiante</label>
        <input type="text" id="regCodigo" maxlength="8" pattern="\\d{8}" placeholder="8 dígitos" required>
      </div>
      <div class="auth-field">
        <label>Correo institucional</label>
        <input type="email" id="regCorreo" placeholder="tucorreo@unmsm.edu.pe" required>
      </div>
      <div class="auth-field">
        <label>Contraseña</label>
        <input type="password" id="regPass" minlength="8" placeholder="8+ caracteres, letras y números" required>
      </div>
      <div class="auth-field">
        <label>Escuela profesional</label>
        <select id="regEscuela" required>
          <option value="">Elige tu escuela...</option>
          ${ESCUELAS_UNMSM.map(e => `<option value="${esc(e)}">${esc(e)}</option>`).join('')}
        </select>
      </div>
      <div class="auth-field">
        <label>Ciclo</label>
        <input type="number" id="regCiclo" min="1" max="12" placeholder="1 a 12" required>
      </div>
      <div class="auth-field">
        <label>Intereses</label>
        <input type="text" id="regIntereses" placeholder="deportes, música, ajedrez">
      </div>
      <button type="submit" class="auth-submit">Crear mi cuenta</button>
    </form>
  </div>`;
}

function viewSlip() {
  let h = `<div class="slip"><div class="sh">Cupón de apuestas <span class="badge">${slip.length}</span><button class="sx" data-close>✕</button></div>`;
  if (!slip.length) return h + '<div class="empty">Elige una cuota para armar tu apuesta.</div></div>';
  [...new Set(slip.map(s => s.mid))].forEach(mid => {
    const legs = slip.filter(s => s.mid === mid);
    h += `<div class="sg"><div class="sgh"><span>${esc(legs[0].name)}</span>${legs.length > 1 ? '<span class="tag pu">BET BUILDER</span>' : ''}</div>` +
      legs.map(s => `<div class="sl"><div class="t"><b>${esc(s.label)}</b><span>${esc(s.mname)}</span></div><span class="o">${s.odd.toFixed(2)}</span><button class="rm" data-rm="${s.mid}|${s.k}">✕</button></div>`).join('') + '</div>';
  });
  return h + `<div class="sb">
    <div class="row"><span class="mu">Cuota total</span><b>${total().toFixed(2)}</b></div>
    <input id="stake" type="number" min="1" value="${stake}" placeholder="Monto a apostar">
    <div class="quick"><button data-q="5">+5</button><button data-q="20">+20</button><button data-q="100">+100</button></div>
    <div class="row"><span class="mu">Ganancia posible</span><b id="pw"></b></div>
    <button class="btn" id="place"></button>
    <button class="btn s" id="clr">Vaciar cupón</button></div></div>`;
}

function updateTotals() {
  if (!$('pw')) return;
  $('pw').textContent = 'S/ ' + (stake * total()).toFixed(2);
  $('place').textContent = 'APOSTAR S/ ' + stake.toFixed(2);
}

const EQUIPOS_B25 = [
  {
    grupo: 'G1',
    nombre: 'Fisichulones F.C.',
    img: 'img/equipos/fisichulones.jpeg',
    desc: 'Campeón de la 2ra edición en el ciclo 25-ii. ya despues full decadencia'
  },
  {
    grupo: 'G2',
    nombre: 'Los Caminantes FC',
    img: 'img/equipos/caminantes.jpeg',
    desc: 'El equipo más borracho en la liga.'
  },
  {
    grupo: 'G3',
    nombre: 'Vodka Juniors',
    img: 'img/equipos/vodka-juniors.jpeg',
    desc: 'Conocido por perder finales.'
  },
  {
    grupo: 'G4',
    nombre: 'Los Sergios FC',
    img: 'img/equipos/sergios.jpeg',
    desc: 'Equipo con gran potencial pero juegan pal chow. parcha creeper'
  },
  {
    grupo: 'G5',
    nombre: 'G5 No-Stars',
    img: 'img/equipos/g5-no-stars.jpeg',
    desc: 'Full fracasaos pechofrios. bien jeick'
  },
  {
    grupo: 'G6',
    nombre: 'Los Hijos de Bobasex',
    img: 'img/equipos/bobasex.jpeg',
    desc: 'Esta sección existe???.'
  }
];

function viewTeams() {
  return `
    <div style="margin-bottom:16px;">
      <h2 style="margin:0 0 4px;">Equipos B25</h2>
      <p class="mu" style="margin:0;">Escuadras oficiales participantes de la promoción B25.</p>
    </div>
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:16px;">
      ${EQUIPOS_B25.map(eq => `
        <div class="card pad" style="display:flex;flex-direction:column;align-items:center;text-align:center;">
          <span class="tag" style="align-self:flex-end;margin-bottom:8px;">${esc(eq.grupo)}</span>
          <img src="${esc(eq.img)}" alt="${esc(eq.nombre)}"
               style="width:120px;height:120px;object-fit:contain;border-radius:12px;background:#141113;padding:8px;margin-bottom:12px;">
          <h3 style="margin:0 0 8px;font-size:1.08rem;">${esc(eq.nombre)}</h3>
          <p class="mu" style="margin:0;font-size:0.88rem;line-height:1.45;">${esc(eq.desc)}</p>
        </div>
      `).join('')}
    </div>
  `;
}

function render() {
  $('bal').textContent = S.bal.toFixed(2);
  if ($('userBtn')) {
    $('userBtn').textContent = currentUser ? `👤 ${currentUser.nombre_completo.split(' ')[0]}` : '👤 Iniciar sesión';
  }
  document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.t === tab));
  const m = S.matches.find(x => x.id === openM);
  $('view').innerHTML =
    tab === 'm' ? (m ? viewDetail(m) : viewList()) :
    tab === 'b' ? viewBets() :
    tab === 'e' ? viewTeams() :
    tab === 'g' ? viewGallery() :
    tab === 'u' ? viewAccount() :
    viewAdmin();
  $('hero').hidden = !(tab === 'm' && !m);
  $('slip').innerHTML = viewSlip();
  $('slip').classList.toggle('open', slipOpen && slip.length > 0);
  const fab = $('fab');
  fab.classList.toggle('show', slip.length > 0 && !slipOpen);
  fab.innerHTML = `<span>Cupón · ${slip.length} selección(es)</span><span>Cuota ${total().toFixed(2)}</span>`;
  const st = $('stake');
  if (st) st.oninput = () => { stake = +st.value || 0; updateTotals(); };
  updateTotals();
}

/* ---------- Eventos de Formularios (Registro y Login) ---------- */
document.addEventListener('submit', async e => {
  if (e.target.id === 'registerForm') {
    e.preventDefault();
    const payload = {
      nombre_completo: $('regNombre').value.trim(),
      codigo_estudiante: $('regCodigo').value.trim(),
      correo_institucional: $('regCorreo').value.trim(),
      password: $('regPass').value,
      escuela_profesional: $('regEscuela').value,
      ciclo: $('regCiclo').value,
      intereses: $('regIntereses').value.trim()
    };
    try {
      const r = await fetch('/api/registro', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await r.json();
      if (!r.ok) return toast(data.error || 'Error al registrar');
      currentUser = data.usuario;
      localStorage.setItem('jijas_user', JSON.stringify(currentUser));
      toast(`¡Cuenta creada! Bienvenido ${currentUser.nombre_completo}`);
      render();
    } catch {
      toast('No se pudo conectar con el servidor');
    }
  }

  if (e.target.id === 'loginForm') {
    e.preventDefault();
    try {
      const r = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          correo_institucional: $('logCorreo').value.trim(),
          password: $('logPass').value
        })
      });
      const data = await r.json();
      if (!r.ok) return toast(data.error || 'Correo o contraseña incorrectos');
      currentUser = data.usuario;
      localStorage.setItem('jijas_user', JSON.stringify(currentUser));
      toast(`¡Hola de nuevo, ${currentUser.nombre_completo}!`);
      render();
    } catch {
      toast('No se pudo conectar con el servidor');
    }
  }
});

/* ---------- Eventos de Clics ---------- */
document.addEventListener('click', async e => {
  const t = e.target.closest('button, [data-open], [data-fold]'); if (!t) return;
  const d = t.dataset;
  if (d.t) { tab = d.t; openM = null; return render(); }
  if (d.authmode) { authMode = d.authmode; return render(); }
  if (t.id === 'logoutBtn') { currentUser = null; localStorage.removeItem('jijas_user'); toast('Sesión cerrada'); return render(); }
  if (d.open) { openM = +d.open; grp = 'pop'; window.scrollTo(0, 0); return render(); }
  if (d.back !== undefined) { openM = null; return render(); }
  if (d.g) { grp = d.g; return render(); }
  if (d.bb !== undefined) { bb = !bb; if (!bb) { const seen = new Set(); slip = slip.filter(s => !seen.has(s.mid) && seen.add(s.mid)); } return render(); }
  if (d.fold) { const [key, def] = d.fold.split('|'); folded[key] = !(key in folded ? folded[key] : def === '1'); return render(); }
  if (d.all) { showAll[d.all] = !showAll[d.all]; return render(); }
  if (d.pick) { const [mid, k, sid] = d.pick.split('|'); return pick(+mid, k, sid); }
  if (d.combo) { const [mid, i] = d.combo.split('|'); return addCombo(+mid, +i); }
  if (d.rm) { const [mid, k] = d.rm.split('|'); slip = slip.filter(s => !(s.mid === +mid && s.k === k)); return render(); }
  if (d.q) { stake += +d.q; return render(); }
  if (d.sim) { await api('POST', `/api/matches/${d.sim}/simulate`); toast('Resultado simulado'); return render(); }
  if (d.del) { const id = +d.del; slip = slip.filter(s => s.mid !== id); if (openM === id) openM = null; await api('DELETE', `/api/matches/${id}`); return render(); }
  if (d.close !== undefined) { slipOpen = false; return render(); }
  if (t.id === 'add') {
    const h = $('th').value.trim(), a = $('ta').value.trim();
    if (!h || !a) return toast('Escribe los dos equipos');
    if (await api('POST', '/api/matches', { h, a })) { tab = 'm'; openM = null; toast('Partido creado'); }
    return render();
  }
  if (t.id === 'clr') { slip = []; slipOpen = false; return render(); }
  if (t.id === 'reset') { slip = []; openM = null; await api('POST', '/api/reset'); return render(); }
  if (t.id === 'fab') { slipOpen = true; return render(); }
  if (t.id === 'place') {
    const legs = slip.map(s => ({ mid: s.mid, k: s.k, sid: s.sid }));
    if (await api('POST', '/api/bets', { stake, legs })) { slip = []; slipOpen = false; tab = 'b'; toast('¡Apuesta realizada!'); }
    render();
  }
});

fetch('/api/state').then(r => r.json()).then(d => { S = d; render(); });