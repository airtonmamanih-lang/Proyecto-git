import { estado, esc, formatearFecha } from '../estado.js';

const ESTADOS_APUESTA = {
  pendiente: ['PENDIENTE', ''],
  ganada: ['GANADA', ' ok'],
  perdida: ['PERDIDA', ' no'],
  anulada: ['ANULADA (REEMBOLSO)', ' warn'],
  retirada: ['RETIRADA (CASHOUT)', ' pu']
};

export function vistaMisApuestas() {
  if (!estado.usuario) {
    return `<div class="card pad">
      <div class="mt">Inicia sesión para ver tus apuestas</div>
      <p class="mu">Cada usuario tiene su propio historial de tickets, cuotas congeladas y seguimiento de liquidación.</p>
      <button class="btn" style="width:auto" data-abrir-auth="login">Iniciar sesión / Registrarse</button>
    </div>`;
  }

  const filtros = ['todas', 'pendiente', 'ganada', 'perdida', 'anulada', 'retirada'];
  const barra = `<div class="tabs">
    ${filtros.map(f => `<button class="${estado.filtroEstadoApuesta === f ? 'on' : ''}" data-filtro-apuesta="${f}">${f.toUpperCase()}</button>`).join('')}
  </div>`;

  if (!estado.apuestas.length) {
    return barra + '<div class="card pad mu">Todavía no tienes apuestas en esta categoría.</div>';
  }

  const tarjetas = estado.apuestas.map(a => {
    const [etiqueta, clase] = ESTADOS_APUESTA[a.estado] || ['PENDIENTE', ''];
    return `<div class="card">
      <div class="ch">
        <span>Ticket #${a.id} · ${esc(a.tipoApuesta.replace('_', ' ').toUpperCase())} · Cuota ${Number(a.cuotaTotal).toFixed(2)}</span>
        <span class="tag${clase}">${etiqueta}</span>
      </div>
      <div class="pad">
        <div class="mu" style="font-size:12px;margin-bottom:6px">${formatearFecha(a.creadoEn)}</div>
        ${a.lineas.map(l => {
          const [etL, clL] = ESTADOS_APUESTA[l.estado] || ['PENDIENTE', ''];
          return `<div class="leg">
            <div>
              <b>${esc(l.partidoEtiqueta)}</b>
              <span>${esc(l.mercadoNombre)}: ${esc(l.seleccionEtiqueta)} @ ${Number(l.cuotaCongelada).toFixed(2)}</span>
            </div>
            <span class="tag${clL}">${etL.split(' ')[0]}</span>
          </div>`;
        }).join('')}
        <div class="row" style="margin-top:10px">
          <span>Apostado: <b>S/ ${Number(a.montoSoles).toFixed(2)}</b></span>
          <b>${a.estado === 'ganada' || a.estado === 'anulada' || a.estado === 'retirada'
            ? `Cobrado: S/ ${Number(a.pagoFinalSoles).toFixed(2)}`
            : `Pago potencial: S/ ${Number(a.pagoPotencialSoles).toFixed(2)}`}</b>
        </div>
        ${a.puedeRetirar ? `<div class="row"><span class="mu" style="font-size:12px">Retiro anticipado disponible antes del inicio</span><button class="btn warn" data-retirar-apuesta="${a.id}|${a.montoRetiroSoles}">Retirar S/ ${Number(a.montoRetiroSoles).toFixed(2)}</button></div>` : ''}
      </div>
    </div>`;
  }).join('');

  return barra + tarjetas;
}
