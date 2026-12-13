import { peticionApi } from './api.js';
import {
  estado,
  esc,
  guardarCupon,
  calcularCuotaCupon,
  sincronizarCuponConPartidos
} from './estado.js';
import { mostrarAviso } from './componentes/aviso.js';
import { abrirModal, cerrarModal, iniciarEventosModal } from './componentes/modal.js';
import { renderizarCupon, actualizarTotalesCupon } from './componentes/cupon.js';
import { vistaListaPartidos } from './vistas/partidos.js';
import { vistaDetallePartido, COMBINADAS_SUGERIDAS } from './vistas/detallePartido.js';
import { vistaMisApuestas } from './vistas/misApuestas.js';
import { vistaBilletera } from './vistas/billetera.js';
import { vistaClasificacion } from './vistas/clasificacion.js';
import { vistaGaleria, iniciarPortadaYLightbox } from './vistas/galeria.js';
import { vistaAdmin } from './vistas/admin.js';

/* ---------- Carga de datos desde API ---------- */
async function cargarSesion() {
  const res = await peticionApi('GET', '/api/autenticacion/yo', undefined, { silencioso: true });
  estado.usuario = res.ok ? res.datos.usuario : null;
}

async function cargarLigas() {
  const res = await peticionApi('GET', '/api/partidos/ligas', undefined, { silencioso: true });
  if (res.ok) estado.ligas = res.datos.ligas || [];
}

async function cargarPartidos() {
  const qs = new URLSearchParams();
  if (estado.filtroLiga) qs.set('ligaId', estado.filtroLiga);
  if (estado.filtroEstadoPartido && estado.filtroEstadoPartido !== 'todos') qs.set('estado', estado.filtroEstadoPartido);
  if (estado.busquedaPartido.trim()) qs.set('busqueda', estado.busquedaPartido.trim());
  const sufijo = qs.toString() ? `?${qs.toString()}` : '';
  const res = await peticionApi('GET', `/api/partidos${sufijo}`, undefined, { silencioso: true });
  if (res.ok) {
    estado.partidos = res.datos.partidos || [];
    sincronizarCuponConPartidos();
  }
}

async function cargarGaleria() {
  const res = await peticionApi('GET', '/api/galeria', undefined, { silencioso: true });
  if (res.ok) {
    estado.fotos = res.datos.fotos || [];
    iniciarPortadaYLightbox();
  }
}

async function cargarMisApuestas() {
  if (!estado.usuario) { estado.apuestas = []; return; }
  const qs = estado.filtroEstadoApuesta !== 'todas' ? `?estado=${encodeURIComponent(estado.filtroEstadoApuesta)}` : '';
  const res = await peticionApi('GET', `/api/apuestas${qs}`);
  if (res.ok) estado.apuestas = res.datos.apuestas || [];
}

async function cargarBilletera() {
  if (!estado.usuario) return;
  const res = await peticionApi('GET', '/api/billetera/movimientos');
  if (res.ok) estado.billetera = res.datos;
}

async function cargarClasificacion() {
  const res = await peticionApi('GET', '/api/apuestas/clasificacion');
  if (res.ok) estado.clasificacion = res.datos.clasificacion || [];
}

async function cargarAdmin() {
  if (!estado.usuario || estado.usuario.rol !== 'admin') return;
  const [r1, r2] = await Promise.all([
    peticionApi('GET', '/api/admin/resumen'),
    peticionApi('GET', '/api/admin/usuarios')
  ]);
  if (r1.ok) estado.adminResumen = r1.datos.resumen;
  if (r2.ok) estado.adminUsuarios = r2.datos.usuarios || [];
}

async function refrescarVistaActiva() {
  if (estado.vista === 'partidos') await cargarPartidos();
  if (estado.vista === 'apuestas') await cargarMisApuestas();
  if (estado.vista === 'billetera') await cargarBilletera();
  if (estado.vista === 'clasificacion') await cargarClasificacion();
  if (estado.vista === 'admin') {
    await Promise.all([cargarLigas(), cargarPartidos(), cargarAdmin()]);
  }
  renderizar();
}

/* ---------- Cupón ---------- */
function agregarAlCupon(partido, mercado, sel) {
  estado.cupon = estado.cupon.filter(c => !(c.partidoId === partido.id && c.mercadoId === mercado.id));
  estado.cupon.push({
    partidoId: partido.id,
    mercadoId: mercado.id,
    seleccionId: sel.id,
    claveSeleccion: sel.claveSeleccion,
    cuota: sel.cuota,
    etiqueta: sel.etiqueta,
    mercadoNombre: mercado.nombre,
    partidoEtiqueta: `${partido.equipoLocal} vs ${partido.equipoVisitante}`
  });
  guardarCupon();
}

function alternarSeleccion(partidoId, mercadoId, seleccionId) {
  const partido = estado.partidos.find(p => p.id === partidoId);
  if (!partido) return;
  const mercado = partido.mercados.find(m => m.id === mercadoId);
  const sel = mercado && mercado.selecciones.find(s => s.id === seleccionId);
  if (!sel) return;

  const existente = estado.cupon.find(c => c.seleccionId === seleccionId);
  if (existente) {
    estado.cupon = estado.cupon.filter(c => c.seleccionId !== seleccionId);
    guardarCupon();
    return renderizar();
  }

  if (!estado.betBuilder) {
    estado.cupon = estado.cupon.filter(c => c.partidoId !== partidoId);
  }
  agregarAlCupon(partido, mercado, sel);
  renderizar();
}

function agregarCombinadaSugerida(partidoId, idx) {
  const partido = estado.partidos.find(p => p.id === partidoId);
  if (!partido) return;
  estado.betBuilder = true;
  for (const claveSel of COMBINADAS_SUGERIDAS[idx] || []) {
    const [claveMk] = claveSel.split(':');
    const mk = partido.mercados.find(m => m.claveMercado === claveMk && m.estado === 'abierto');
    const sel = mk && mk.selecciones.find(s => s.claveSeleccion === claveSel);
    if (sel) agregarAlCupon(partido, mk, sel);
  }
  mostrarAviso('Combinada agregada al cupón');
  renderizar();
}

/* ---------- Modales ---------- */
function abrirModalAuth(modo = 'login') {
  const esLogin = modo === 'login';
  abrirModal(
    esLogin ? 'Iniciar sesión en La Jijas' : 'Crear cuenta (saldo virtual)',
    `<div class="tabs" style="margin-bottom:14px">
      <button type="button" class="${esLogin ? 'on' : ''}" data-abrir-auth="login">Iniciar sesión</button>
      <button type="button" class="${!esLogin ? 'on' : ''}" data-abrir-auth="registro">Registrarse</button>
    </div>
    ${esLogin ? `
      <form id="formLogin">
        <div class="campo"><label>Usuario o correo</label><input id="authId" required autocomplete="username" placeholder="tu_usuario o correo@ejemplo.com"></div>
        <div class="campo"><label>Contraseña</label><input id="authClave" type="password" required autocomplete="current-password"></div>
        <button class="btn" type="submit">Entrar</button>
      </form>
    ` : `
      <form id="formRegistro">
        <div class="campo"><label>Nombre de usuario</label><input id="regUsuario" required minlength="3" maxlength="30" placeholder="ej. airton_fisi"></div>
        <div class="campo"><label>Correo electrónico</label><input id="regCorreo" type="email" required placeholder="tu@correo.com"></div>
        <div class="campo"><label>Contraseña (mín. 6 caracteres)</label><input id="regClave" type="password" required minlength="6"></div>
        <p class="mu" style="font-size:12px">Al registrarte recibirás un bono virtual de bienvenida para apostar.</p>
        <button class="btn" type="submit">Crear cuenta</button>
      </form>
    `}`
  );
}

function abrirModalResultadoReal(partidoId) {
  const p = estado.partidos.find(x => x.id === partidoId);
  if (!p) return;
  abrirModal(
    `Cargar resultado oficial · ${p.equipoLocal} vs ${p.equipoVisitante}`,
    `<form id="formResultadoReal" data-partido-id="${p.id}">
      <p class="mu" style="margin-top:0;font-size:12px">Ingresa las estadísticas reales del partido. El sistema validará la coherencia (1T ≤ Total y Tiros al arco ≥ Goles) y liquidará automáticamente todas las apuestas.</p>
      <div class="f2">
        <div class="campo"><label>Goles ${esc(p.equipoLocal)} (FT)</label><input id="st_gh" type="number" min="0" max="99" value="0" required></div>
        <div class="campo"><label>Goles ${esc(p.equipoVisitante)} (FT)</label><input id="st_ga" type="number" min="0" max="99" value="0" required></div>
        <div class="campo"><label>Goles ${esc(p.equipoLocal)} (1T)</label><input id="st_fhh" type="number" min="0" max="99" value="0" required></div>
        <div class="campo"><label>Goles ${esc(p.equipoVisitante)} (1T)</label><input id="st_fha" type="number" min="0" max="99" value="0" required></div>
        <div class="campo"><label>Córners ${esc(p.equipoLocal)} (FT)</label><input id="st_ch" type="number" min="0" max="99" value="4" required></div>
        <div class="campo"><label>Córners ${esc(p.equipoVisitante)} (FT)</label><input id="st_ca" type="number" min="0" max="99" value="4" required></div>
        <div class="campo"><label>Córners ${esc(p.equipoLocal)} (1T)</label><input id="st_fhch" type="number" min="0" max="99" value="2" required></div>
        <div class="campo"><label>Córners ${esc(p.equipoVisitante)} (1T)</label><input id="st_fhca" type="number" min="0" max="99" value="2" required></div>
        <div class="campo"><label>Tarjetas ${esc(p.equipoLocal)} (FT)</label><input id="st_yh" type="number" min="0" max="99" value="2" required></div>
        <div class="campo"><label>Tarjetas ${esc(p.equipoVisitante)} (FT)</label><input id="st_ya" type="number" min="0" max="99" value="2" required></div>
        <div class="campo"><label>Tarjetas ${esc(p.equipoLocal)} (1T)</label><input id="st_fhyh" type="number" min="0" max="99" value="1" required></div>
        <div class="campo"><label>Tarjetas ${esc(p.equipoVisitante)} (1T)</label><input id="st_fhya" type="number" min="0" max="99" value="1" required></div>
        <div class="campo"><label>Tiros al arco ${esc(p.equipoLocal)}</label><input id="st_sh" type="number" min="0" max="99" value="4" required></div>
        <div class="campo"><label>Tiros al arco ${esc(p.equipoVisitante)}</label><input id="st_sa" type="number" min="0" max="99" value="3" required></div>
      </div>
      <button class="btn ok" style="width:100%" type="submit">Confirmar resultado y liquidar apuestas</button>
    </form>`
  );
}

/* ---------- Render principal ---------- */
function renderizarBarraUsuario() {
  const cont = document.getElementById('barraUsuario');
  const navAdmin = document.getElementById('navAdmin');
  if (estado.usuario) {
    navAdmin.hidden = estado.usuario.rol !== 'admin';
    cont.innerHTML = `
      <span class="chip-usuario">👤 ${esc(estado.usuario.nombreUsuario)}${estado.usuario.rol === 'admin' ? ' <span class="tag pu">ADMIN</span>' : ''}</span>
      <div class="bal"><small>Saldo virtual</small><b>S/ ${Number(estado.usuario.saldoSoles).toFixed(2)}</b></div>
      <button class="btn s" id="btnCerrarSesion">Salir</button>`;
  } else {
    navAdmin.hidden = true;
    cont.innerHTML = `
      <button class="btn s" data-abrir-auth="login">Iniciar sesión</button>
      <button class="btn" style="width:auto;margin:0;padding:7px 14px" data-abrir-auth="registro">Registrarse</button>`;
  }
}

function renderizar() {
  renderizarBarraUsuario();

  document.querySelectorAll('#nav button').forEach(b => {
    b.classList.toggle('on', b.dataset.vista === estado.vista);
  });

  const partidoAbierto = estado.partidos.find(p => p.id === estado.partidoAbiertoId);
  const elVista = document.getElementById('vista');

  if (estado.vista === 'partidos') {
    elVista.innerHTML = partidoAbierto ? vistaDetallePartido(partidoAbierto) : vistaListaPartidos();
  } else if (estado.vista === 'apuestas') {
    elVista.innerHTML = vistaMisApuestas();
  } else if (estado.vista === 'billetera') {
    elVista.innerHTML = vistaBilletera();
  } else if (estado.vista === 'clasificacion') {
    elVista.innerHTML = vistaClasificacion();
  } else if (estado.vista === 'galeria') {
    elVista.innerHTML = vistaGaleria();
  } else if (estado.vista === 'admin') {
    elVista.innerHTML = vistaAdmin();
  }

  document.getElementById('portada').hidden = !(estado.vista === 'partidos' && !partidoAbierto);

  const elCupon = document.getElementById('cupon');
  elCupon.innerHTML = renderizarCupon();
  elCupon.classList.toggle('open', estado.cuponAbiertoMovil && estado.cupon.length > 0);

  const fab = document.getElementById('fab');
  fab.classList.toggle('show', estado.cupon.length > 0 && !estado.cuponAbiertoMovil);
  fab.innerHTML = `<span>Cupón · ${estado.cupon.length} selección(es)</span><span>Cuota ${calcularCuotaCupon().toFixed(2)}</span>`;

  const inputMonto = document.getElementById('inputMonto');
  if (inputMonto) {
    inputMonto.oninput = () => {
      estado.montoApuesta = Math.max(0, Number(inputMonto.value) || 0);
      actualizarTotalesCupon();
    };
  }

  enlazarFiltrosPartidos();
}

let debounceBusqueda = null;
function enlazarFiltrosPartidos() {
  const b = document.getElementById('busquedaPartido');
  const fl = document.getElementById('filtroLiga');
  const fe = document.getElementById('filtroEstadoPartido');

  if (b) {
    b.oninput = () => {
      estado.busquedaPartido = b.value;
      clearTimeout(debounceBusqueda);
      debounceBusqueda = setTimeout(async () => {
        await cargarPartidos();
        renderizar();
        const b2 = document.getElementById('busquedaPartido');
        if (b2) { b2.focus(); b2.setSelectionRange(b2.value.length, b2.value.length); }
      }, 250);
    };
  }
  if (fl) {
    fl.onchange = async () => {
      estado.filtroLiga = fl.value;
      await cargarPartidos();
      renderizar();
    };
  }
  if (fe) {
    fe.onchange = async () => {
      estado.filtroEstadoPartido = fe.value;
      await cargarPartidos();
      renderizar();
    };
  }
}

/* ---------- Delegación de eventos click ---------- */
document.addEventListener('click', async e => {
  const el = e.target.closest('button, [data-abrir-partido], [data-plegar]');
  if (!el) return;
  const d = el.dataset;

  if (d.vista) {
    estado.vista = d.vista;
    estado.partidoAbiertoId = null;
    return refrescarVistaActiva();
  }
  if (d.abrirAuth) {
    return abrirModalAuth(d.abrirAuth);
  }
  if (el.id === 'btnCerrarSesion') {
    await peticionApi('POST', '/api/autenticacion/cerrar-sesion');
    estado.usuario = null;
    if (estado.vista === 'admin') estado.vista = 'partidos';
    mostrarAviso('Sesión cerrada');
    return refrescarVistaActiva();
  }
  if (d.abrirPartido) {
    estado.vista = 'partidos';
    estado.partidoAbiertoId = Number(d.abrirPartido);
    estado.grupoMercado = 'pop';
    window.scrollTo(0, 0);
    return renderizar();
  }
  if (d.volverPartidos !== undefined) {
    estado.partidoAbiertoId = null;
    return renderizar();
  }
  if (d.grupo) {
    estado.grupoMercado = d.grupo;
    return renderizar();
  }
  if (d.betBuilder !== undefined) {
    estado.betBuilder = !estado.betBuilder;
    if (!estado.betBuilder) {
      const vistos = new Set();
      estado.cupon = estado.cupon.filter(c => !vistos.has(c.partidoId) && vistos.add(c.partidoId));
      guardarCupon();
    }
    return renderizar();
  }
  if (d.plegar) {
    const [clave, def] = d.plegar.split('|');
    estado.mercadosPlegados[clave] = !(clave in estado.mercadosPlegados ? estado.mercadosPlegados[clave] : def === '1');
    return renderizar();
  }
  if (d.verTodas) {
    estado.mostrarTodasLineas[d.verTodas] = !estado.mostrarTodasLineas[d.verTodas];
    return renderizar();
  }
  if (d.elegir) {
    const [pid, mid, sid] = d.elegir.split('|').map(Number);
    return alternarSeleccion(pid, mid, sid);
  }
  if (d.combo) {
    const [pid, idx] = d.combo.split('|').map(Number);
    return agregarCombinadaSugerida(pid, idx);
  }
  if (d.quitarSel) {
    estado.cupon = estado.cupon.filter(c => c.seleccionId !== Number(d.quitarSel));
    guardarCupon();
    return renderizar();
  }
  if (d.sumarMonto) {
    estado.montoApuesta = Math.min(500, (Number(estado.montoApuesta) || 0) + Number(d.sumarMonto));
    return renderizar();
  }
  if (d.cerrarCupon !== undefined) {
    estado.cuponAbiertoMovil = false;
    return renderizar();
  }
  if (el.id === 'fab') {
    estado.cuponAbiertoMovil = true;
    return renderizar();
  }
  if (el.id === 'btnVaciarCupon') {
    estado.cupon = [];
    estado.cuponAbiertoMovil = false;
    guardarCupon();
    return renderizar();
  }
  if (el.id === 'btnConfirmarApuesta') {
    if (!estado.usuario) {
      mostrarAviso('Inicia sesión o regístrate para confirmar tu cupón.');
      return abrirModalAuth('login');
    }
    const seleccionIds = estado.cupon.map(c => c.seleccionId);
    const res = await peticionApi('POST', '/api/apuestas', {
      montoSoles: Number(estado.montoApuesta),
      seleccionIds
    });
    if (res.ok) {
      estado.cupon = [];
      estado.cuponAbiertoMovil = false;
      guardarCupon();
      estado.usuario.saldoSoles = res.datos.saldoSoles;
      estado.vista = 'apuestas';
      mostrarAviso(`¡Ticket #${res.datos.apuestaId} confirmado!`);
      return refrescarVistaActiva();
    }
    return;
  }
  if (d.filtroApuesta) {
    estado.filtroEstadoApuesta = d.filtroApuesta;
    return refrescarVistaActiva();
  }
  if (d.retirarApuesta) {
    const [aid, monto] = d.retirarApuesta.split('|');
    if (!confirm(`¿Confirmas retirar anticipadamente el ticket #${aid} por S/ ${Number(monto).toFixed(2)}?`)) return;
    const res = await peticionApi('POST', `/api/apuestas/${aid}/retiro`);
    if (res.ok) {
      estado.usuario.saldoSoles = res.datos.saldoSoles;
      mostrarAviso(`Cashout aplicado: +S/ ${Number(res.datos.montoRetiroSoles).toFixed(2)}`);
      return refrescarVistaActiva();
    }
    return;
  }
  if (el.id === 'btnRecargaDemo') {
    const res = await peticionApi('POST', '/api/billetera/recarga-demo');
    if (res.ok) {
      estado.usuario.saldoSoles = res.datos.saldoSoles;
      mostrarAviso('Saldo virtual recargado');
      return refrescarVistaActiva();
    }
    return;
  }

  /* ---- Acciones Admin ---- */
  if (d.estadoPartido) {
    const [pid, nuevoEstado] = d.estadoPartido.split('|');
    const res = await peticionApi('PATCH', `/api/admin/partidos/${pid}/estado`, { estado: nuevoEstado });
    if (res.ok) {
      mostrarAviso(`Estado actualizado a "${nuevoEstado}"`);
      return refrescarVistaActiva();
    }
  }
  if (d.abrirResultado) {
    return abrirModalResultadoReal(Number(d.abrirResultado));
  }
  if (d.simularPartido) {
    if (!confirm('¿Simular estadísticas coherentes para este partido (modo prueba) y liquidar apuestas?')) return;
    const res = await peticionApi('POST', `/api/admin/partidos/${d.simularPartido}/simular`);
    if (res.ok) {
      await cargarSesion();
      mostrarAviso(`Partido simulado (${res.datos.apuestasLiquidadas} apuesta(s) liquidada(s))`);
      return refrescarVistaActiva();
    }
  }
  if (d.anularPartido) {
    if (!confirm('¿Anular este partido? Se reembolsarán apuestas simples y se recalcularán combinadas con cuota 1.00.')) return;
    const res = await peticionApi('POST', `/api/admin/partidos/${d.anularPartido}/anular`);
    if (res.ok) {
      await cargarSesion();
      mostrarAviso(`Partido anulado (${res.datos.apuestasAfectadas} apuesta(s) recalculada(s))`);
      return refrescarVistaActiva();
    }
  }
  if (d.eliminarPartido) {
    if (!confirm('¿Borrar este partido? Solo es posible si aún no tiene apuestas registradas.')) return;
    const res = await peticionApi('DELETE', `/api/admin/partidos/${d.eliminarPartido}`);
    if (res.ok) {
      mostrarAviso('Partido eliminado');
      return refrescarVistaActiva();
    }
  }
  if (d.editarCuota) {
    const [sid, etiqueta, cuotaActual] = d.editarCuota.split('|');
    abrirModal(
      `Editar cuota · ${etiqueta}`,
      `<form id="formEditarCuota" data-sel-id="${sid}">
        <div class="campo"><label>Nueva cuota (1.01 - 500.00)</label><input id="nuevaCuotaInput" type="number" step="0.01" min="1.01" max="500" value="${Number(cuotaActual).toFixed(2)}" required></div>
        <p class="mu" style="font-size:12px">Las apuestas ya realizadas conservan su cuota congelada.</p>
        <button class="btn" type="submit">Guardar cuota</button>
      </form>`
    );
  }
  if (d.toggleMercado) {
    const [mid, nuevoEstado] = d.toggleMercado.split('|');
    const res = await peticionApi('PATCH', `/api/admin/mercados/${mid}/estado`, { estado: nuevoEstado });
    if (res.ok) {
      mostrarAviso(`Mercado ${nuevoEstado}`);
      await cargarPartidos();
      renderizar();
    }
  }
  if (d.ajustarSaldo) {
    const [uid, nombre] = d.ajustarSaldo.split('|');
    abrirModal(
      `Ajustar saldo virtual · ${nombre}`,
      `<form id="formAjustarSaldo" data-uid="${uid}">
        <div class="campo"><label>Monto en S/ (positivo para sumar, negativo para descontar)</label><input id="adjMonto" type="number" step="0.5" required placeholder="Ej. 200 o -50"></div>
        <div class="campo"><label>Motivo / nota de auditoría</label><input id="adjDetalle" required placeholder="Ej. Bono torneo facultad"></div>
        <button class="btn" type="submit">Aplicar ajuste</button>
      </form>`
    );
  }
  if (d.estadoUsuario) {
    const [uid, nuevoEstado] = d.estadoUsuario.split('|');
    if (!confirm(`¿Cambiar el estado del usuario a "${nuevoEstado}"?`)) return;
    const res = await peticionApi('PATCH', `/api/admin/usuarios/${uid}/estado`, { estado: nuevoEstado });
    if (res.ok) {
      mostrarAviso('Estado de usuario actualizado');
      return refrescarVistaActiva();
    }
  }
});

/* ---------- Delegación de formularios submit ---------- */
document.addEventListener('submit', async e => {
  const form = e.target;

  if (form.id === 'formLogin') {
    e.preventDefault();
    const res = await peticionApi('POST', '/api/autenticacion/iniciar-sesion', {
      identificador: document.getElementById('authId').value.trim(),
      clave: document.getElementById('authClave').value
    });
    if (res.ok) {
      estado.usuario = res.datos.usuario;
      cerrarModal();
      mostrarAviso(`Bienvenido, ${estado.usuario.nombreUsuario}`);
      return refrescarVistaActiva();
    }
  }

  if (form.id === 'formRegistro') {
    e.preventDefault();
    const res = await peticionApi('POST', '/api/autenticacion/registro', {
      nombreUsuario: document.getElementById('regUsuario').value.trim(),
      correo: document.getElementById('regCorreo').value.trim(),
      clave: document.getElementById('regClave').value
    });
    if (res.ok) {
      estado.usuario = res.datos.usuario;
      cerrarModal();
      mostrarAviso(`Cuenta creada · Bono S/ ${Number(estado.usuario.saldoSoles).toFixed(2)}`);
      return refrescarVistaActiva();
    }
  }

  if (form.id === 'formCrearPartido') {
    e.preventDefault();
    const res = await peticionApi('POST', '/api/admin/partidos', {
      ligaId: Number(document.getElementById('admLiga').value),
      equipoLocal: document.getElementById('admLocal').value.trim(),
      equipoVisitante: document.getElementById('admVisitante').value.trim(),
      fechaInicio: new Date(document.getElementById('admFecha').value).toISOString(),
      favoritismo: document.getElementById('admFavoritismo').value
    });
    if (res.ok) {
      mostrarAviso('Partido creado con todos sus mercados');
      return refrescarVistaActiva();
    }
  }

  if (form.id === 'formCrearLiga') {
    e.preventDefault();
    const res = await peticionApi('POST', '/api/admin/ligas', {
      nombre: document.getElementById('admNuevaLiga').value.trim(),
      deporte: document.getElementById('admDeporte').value.trim() || 'futbol'
    });
    if (res.ok) {
      mostrarAviso(`Liga "${res.datos.liga.nombre}" agregada`);
      return refrescarVistaActiva();
    }
  }

  if (form.id === 'formResultadoReal') {
    e.preventDefault();
    const pid = form.dataset.partidoId;
    const payload = {
      gh: Number(document.getElementById('st_gh').value),
      ga: Number(document.getElementById('st_ga').value),
      fhh: Number(document.getElementById('st_fhh').value),
      fha: Number(document.getElementById('st_fha').value),
      ch: Number(document.getElementById('st_ch').value),
      ca: Number(document.getElementById('st_ca').value),
      fhch: Number(document.getElementById('st_fhch').value),
      fhca: Number(document.getElementById('st_fhca').value),
      yh: Number(document.getElementById('st_yh').value),
      ya: Number(document.getElementById('st_ya').value),
      fhyh: Number(document.getElementById('st_fhyh').value),
      fhya: Number(document.getElementById('st_fhya').value),
      sh: Number(document.getElementById('st_sh').value),
      sa: Number(document.getElementById('st_sa').value)
    };
    const res = await peticionApi('POST', `/api/admin/partidos/${pid}/resultado`, payload);
    if (res.ok) {
      cerrarModal();
      await cargarSesion();
      mostrarAviso(`Resultado guardado · ${res.datos.apuestasLiquidadas} apuesta(s) liquidada(s)`);
      return refrescarVistaActiva();
    }
  }

  if (form.id === 'formEditarCuota') {
    e.preventDefault();
    const sid = form.dataset.selId;
    const cuota = Number(document.getElementById('nuevaCuotaInput').value);
    const res = await peticionApi('PATCH', `/api/admin/selecciones/${sid}/cuota`, { cuota });
    if (res.ok) {
      cerrarModal();
      mostrarAviso('Cuota actualizada');
      await cargarPartidos();
      renderizar();
    }
  }

  if (form.id === 'formAjustarSaldo') {
    e.preventDefault();
    const uid = form.dataset.uid;
    const res = await peticionApi('POST', `/api/admin/usuarios/${uid}/ajuste-saldo`, {
      montoSoles: Number(document.getElementById('adjMonto').value),
      detalle: document.getElementById('adjDetalle').value.trim()
    });
    if (res.ok) {
      cerrarModal();
      await cargarSesion();
      mostrarAviso('Saldo ajustado correctamente');
      return refrescarVistaActiva();
    }
  }
});

/* ---------- Arranque ---------- */
async function iniciar() {
  iniciarEventosModal();
  await Promise.all([cargarSesion(), cargarLigas(), cargarPartidos(), cargarGaleria()]);
  renderizar();
}

iniciar();
