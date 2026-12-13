import { estado, esc, calcularCuotaCupon } from '../estado.js';

export function renderizarCupon() {
  const cuota = calcularCuotaCupon();
  let html = `<div class="slip">
    <div class="sh">
      Cupón de apuestas
      <span class="badge">${estado.cupon.length}</span>
      <button class="sx" data-cerrar-cupon aria-label="Cerrar cupón">✕</button>
    </div>`;

  if (!estado.cupon.length) {
    return html + '<div class="empty">Elige una o más cuotas para armar tu apuesta simple, combinada o Bet Builder.</div></div>';
  }

  const partidosUnicos = [...new Set(estado.cupon.map(s => s.partidoId))];
  let esBetBuilder = false;

  for (const pid of partidosUnicos) {
    const lineas = estado.cupon.filter(s => s.partidoId === pid);
    if (lineas.length > 1) esBetBuilder = true;
    html += `<div class="sg">
      <div class="sgh">
        <span>${esc(lineas[0].partidoEtiqueta)}</span>
        ${lineas.length > 1 ? '<span class="tag pu">BET BUILDER</span>' : ''}
      </div>
      ${lineas.map(s => `
        <div class="sl">
          <div class="t"><b>${esc(s.etiqueta)}</b><span>${esc(s.mercadoNombre)}</span></div>
          <span class="o">${Number(s.cuota).toFixed(2)}</span>
          <button class="rm" data-quitar-sel="${s.seleccionId}" aria-label="Quitar">✕</button>
        </div>`).join('')}
    </div>`;
  }

  const tipoEtiqueta = estado.cupon.length === 1
    ? 'Simple'
    : esBetBuilder
      ? 'Bet Builder'
      : 'Combinada';

  const monto = Number(estado.montoApuesta) || 0;
  const textoBoton = estado.usuario
    ? `APOSTAR S/ ${monto.toFixed(2)}`
    : 'INICIAR SESIÓN PARA APOSTAR';

  html += `<div class="sb">
    <div class="row"><span class="mu">Tipo</span><b>${tipoEtiqueta}</b></div>
    <div class="row"><span class="mu">Cuota total</span><b>${cuota.toFixed(2)}</b></div>
    <input id="inputMonto" type="number" min="1" max="500" step="0.5" value="${monto}" placeholder="Monto a apostar (S/)">
    <div class="quick">
      <button data-sumar-monto="5">+5</button>
      <button data-sumar-monto="20">+20</button>
      <button data-sumar-monto="50">+50</button>
      <button data-sumar-monto="100">+100</button>
    </div>
    <div class="row"><span class="mu">Ganancia potencial</span><b id="gananciaPotencial">S/ ${(monto * cuota).toFixed(2)}</b></div>
    <button class="btn" id="btnConfirmarApuesta">${textoBoton}</button>
    <button class="btn s" style="width:100%;margin-top:6px" id="btnVaciarCupon">Vaciar cupón</button>
  </div></div>`;

  return html;
}

export function actualizarTotalesCupon() {
  const gp = document.getElementById('gananciaPotencial');
  const btn = document.getElementById('btnConfirmarApuesta');
  if (!gp || !btn) return;
  const monto = Math.max(0, Number(estado.montoApuesta) || 0);
  const cuota = calcularCuotaCupon();
  gp.textContent = `S/ ${(monto * cuota).toFixed(2)}`;
  if (estado.usuario) {
    btn.textContent = `APOSTAR S/ ${monto.toFixed(2)}`;
  }
}
