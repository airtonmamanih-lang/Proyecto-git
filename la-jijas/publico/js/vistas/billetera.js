import { estado, esc, formatearFecha } from '../estado.js';

export function vistaBilletera() {
  if (!estado.usuario) {
    return `<div class="card pad">
      <div class="mt">Tu billetera virtual</div>
      <p class="mu">Inicia sesión o regístrate para recibir tu bono virtual de bienvenida y ver el libro mayor de tus movimientos.</p>
      <button class="btn" style="width:auto" data-abrir-auth="registro">Crear cuenta gratis</button>
    </div>`;
  }

  const { saldoSoles, reglasRecarga, movimientos } = estado.billetera;
  const puedeRecargar = Number(saldoSoles) < Number(reglasRecarga.umbralSoles);

  const filas = movimientos.length
    ? `<div class="tabla-wrap"><table class="tabla">
        <thead><tr><th>Fecha</th><th>Tipo</th><th>Detalle</th><th>Monto</th><th>Saldo</th></tr></thead>
        <tbody>
          ${movimientos.map(m => `<tr>
            <td>${formatearFecha(m.creadoEn)}</td>
            <td><span class="tag end">${esc(m.tipo)}</span></td>
            <td>${esc(m.detalle)}</td>
            <td class="${m.montoSoles >= 0 ? 'pos' : 'neg'}">${m.montoSoles >= 0 ? '+' : ''}S/ ${Number(m.montoSoles).toFixed(2)}</td>
            <td><b>S/ ${Number(m.saldoPosteriorSoles).toFixed(2)}</b></td>
          </tr>`).join('')}
        </tbody>
      </table></div>`
    : '<p class="mu">Aún no registras movimientos.</p>';

  return `<div class="card pad">
      <div class="row">
        <div>
          <div class="mu" style="font-size:12px">SALDO VIRTUAL DISPONIBLE</div>
          <div style="font-size:28px;font-weight:900">S/ ${Number(saldoSoles).toFixed(2)}</div>
        </div>
        <button class="btn ok" id="btnRecargaDemo" ${puedeRecargar ? '' : 'disabled'}>
          Recargar +S/ ${Number(reglasRecarga.montoSoles).toFixed(0)} demo
        </button>
      </div>
      <p class="mu" style="margin:6px 0 0;font-size:12px">
        La recarga virtual se habilita cuando tu saldo baja de S/ ${Number(reglasRecarga.umbralSoles).toFixed(2)} y no tienes apuestas pendientes.
      </p>
    </div>
    <div class="card pad">
      <div class="mt">Libro mayor de movimientos</div>
      ${filas}
    </div>`;
}
