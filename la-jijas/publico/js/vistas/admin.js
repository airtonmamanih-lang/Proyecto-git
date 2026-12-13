import { estado, esc, formatearFecha } from '../estado.js';
import { etiquetaEstadoPartido } from './partidos.js';

function fechaPorDefectoInput() {
  const d = new Date(Date.now() + 2 * 3600 * 1000);
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function vistaAdmin() {
  if (!estado.usuario || estado.usuario.rol !== 'admin') {
    return '<div class="card pad mu">Acceso restringido solo para administradores.</div>';
  }

  const r = estado.adminResumen;
  const kpis = r ? `<div class="kpi-grid">
    <div class="kpi"><small>Usuarios</small><b>${r.usuarios}</b></div>
    <div class="kpi"><small>Partidos abiertos</small><b>${r.partidosProgramados}</b></div>
    <div class="kpi"><small>Apuestas pend.</small><b>${r.apuestasPendientes}</b></div>
    <div class="kpi"><small>Volumen jugado</small><b>S/ ${Number(r.volumenSoles).toFixed(2)}</b></div>
    <div class="kpi"><small>Premios pagados</small><b>S/ ${Number(r.pagadoSoles).toFixed(2)}</b></div>
  </div>` : '';

  const opcionesLigas = estado.ligas
    .map(l => `<option value="${l.id}">${esc(l.nombre)}</option>`)
    .join('');

  const crearPartidoForm = `<div class="card pad">
    <div class="mt">Crear nuevo partido</div>
    <form id="formCrearPartido">
      <div class="f2">
        <div class="campo"><label>Equipo local</label><input id="admLocal" required placeholder="Ej. FISI FC"></div>
        <div class="campo"><label>Equipo visitante</label><input id="admVisitante" required placeholder="Ej. Sistemas United"></div>
      </div>
      <div class="f3">
        <div class="campo"><label>Liga / Torneo</label><select id="admLiga">${opcionesLigas}</select></div>
        <div class="campo"><label>Fecha y hora de inicio</label><input id="admFecha" type="datetime-local" value="${fechaPorDefectoInput()}" required></div>
        <div class="campo"><label>Perfil de cuotas</label>
          <select id="admFavoritismo">
            <option value="equilibrado">Partido parejo</option>
            <option value="local">Local favorito</option>
            <option value="local_fuerte">Local muy favorito</option>
            <option value="visitante">Visitante favorito</option>
            <option value="visitante_fuerte">Visitante muy favorito</option>
          </select>
        </div>
      </div>
      <button class="btn" type="submit">Crear partido y generar mercados</button>
    </form>
  </div>`;

  const crearLigaForm = `<div class="card pad">
    <div class="mt">Agregar liga / torneo</div>
    <form id="formCrearLiga" class="f3" style="align-items:end">
      <div class="campo" style="margin:0"><label>Nombre de liga</label><input id="admNuevaLiga" required placeholder="Ej. Copa Cachimbos 2026"></div>
      <div class="campo" style="margin:0"><label>Deporte</label><input id="admDeporte" value="futbol" placeholder="futbol / futsal"></div>
      <button class="btn" style="margin:0" type="submit">Agregar liga</button>
    </form>
  </div>`;

  const listaPartidos = `<div class="card pad">
    <div class="mt">Gestión de partidos y liquidación real</div>
    <p class="mu" style="font-size:12px;margin-top:0">Para editar cuotas individuales o suspender mercados, haz clic en el partido y usa el ícono ✎.</p>
    ${estado.partidos.length ? estado.partidos.map(p => {
      const activo = p.estado === 'programado' || p.estado === 'en_vivo';
      return `<div class="partido-admin">
        <div class="row" style="margin:0">
          <div>
            <b>${esc(p.equipoLocal)} vs ${esc(p.equipoVisitante)}</b>
            <div class="mu" style="font-size:12px">${esc(p.ligaNombre)} · ${formatearFecha(p.fechaInicio)}</div>
          </div>
          ${etiquetaEstadoPartido(p)}
        </div>
        <div class="acciones">
          <button class="btn s" data-abrir-partido="${p.id}">Ver / Editar cuotas</button>
          ${p.estado === 'programado' ? `<button class="btn s" data-estado-partido="${p.id}|en_vivo">Marcar En Vivo</button>` : ''}
          ${p.estado === 'en_vivo' ? `<button class="btn s" data-estado-partido="${p.id}|programado">Reabrir</button>` : ''}
          ${activo ? `<button class="btn ok" data-abrir-resultado="${p.id}">Cargar resultado real</button>` : ''}
          ${activo ? `<button class="btn s" data-simular-partido="${p.id}">Simular (prueba)</button>` : ''}
          ${activo ? `<button class="btn warn" data-anular-partido="${p.id}">Anular partido</button>` : ''}
          <button class="btn no" data-eliminar-partido="${p.id}">Borrar</button>
        </div>
      </div>`;
    }).join('') : '<p class="mu">No hay partidos registrados.</p>'}
  </div>`;

  const listaUsuarios = `<div class="card pad">
    <div class="mt">Usuarios registrados y saldo virtual</div>
    <div class="tabla-wrap">
      <table class="tabla">
        <thead><tr><th>Usuario</th><th>Rol</th><th>Estado</th><th>Saldo</th><th>Acciones</th></tr></thead>
        <tbody>
          ${estado.adminUsuarios.map(u => `<tr>
            <td><b>${esc(u.nombreUsuario)}</b><div class="mu" style="font-size:11px">${esc(u.correo)}</div></td>
            <td><span class="tag ${u.rol === 'admin' ? 'pu' : 'end'}">${esc(u.rol)}</span></td>
            <td><span class="tag ${u.estado === 'activo' ? 'ok' : 'no'}">${esc(u.estado)}</span></td>
            <td><b>S/ ${Number(u.saldoSoles).toFixed(2)}</b></td>
            <td class="acciones">
              <button class="btn s" data-ajustar-saldo="${u.id}|${esc(u.nombreUsuario)}">Ajustar saldo</button>
              ${u.id !== estado.usuario.id ? `<button class="btn s" data-estado-usuario="${u.id}|${u.estado === 'activo' ? 'suspendido' : 'activo'}">${u.estado === 'activo' ? 'Suspender' : 'Activar'}</button>` : ''}
            </td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>
  </div>`;

  return kpis + crearPartidoForm + crearLigaForm + listaPartidos + listaUsuarios;
}
