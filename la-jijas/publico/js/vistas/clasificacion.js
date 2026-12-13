import { estado, esc } from '../estado.js';

export function vistaClasificacion() {
  if (!estado.clasificacion.length) {
    return '<div class="card pad mu">Aún no hay usuarios en la clasificación.</div>';
  }

  return `<div class="card pad">
    <div class="mt">🏆 Clasificación de apostadores (saldo virtual)</div>
    <div class="tabla-wrap">
      <table class="tabla">
        <thead>
          <tr><th>#</th><th>Usuario</th><th>Saldo virtual</th><th>Tickets</th><th>Ganados</th><th>Efectividad</th></tr>
        </thead>
        <tbody>
          ${estado.clasificacion.map(u => `<tr>
            <td><b>#${u.posicion}</b></td>
            <td>${esc(u.nombreUsuario)}</td>
            <td class="pos">S/ ${Number(u.saldoSoles).toFixed(2)}</td>
            <td>${u.totalApuestas}</td>
            <td>${u.ganadas}</td>
            <td>${u.efectividad}%</td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>
  </div>`;
}
