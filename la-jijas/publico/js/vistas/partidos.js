import { estado, esc, avatarEquipo, formatearFecha } from '../estado.js';

export function etiquetaEstadoPartido(p) {
  if (p.estado === 'en_vivo') return '<span class="tag live">EN VIVO</span>';
  if (p.estado === 'finalizado') return '<span class="tag end">FINALIZADO</span>';
  if (p.estado === 'anulado') return '<span class="tag warn">ANULADO</span>';
  if (p.cerradoPorHora) return '<span class="tag warn">CERRADO</span>';
  return '<span class="tag">PRÓXIMO</span>';
}

export function botonCuota(partido, mercado, sel) {
  const seleccionada = estado.cupon.some(c => c.seleccionId === sel.id);
  const cerrada =
    partido.estado !== 'programado' ||
    partido.cerradoPorHora ||
    mercado.estado !== 'abierto' ||
    sel.resultado !== 'pendiente';

  const claseExtra =
    sel.resultado === 'ganada'
      ? ' win'
      : sel.resultado === 'anulada'
        ? ' void'
        : '';

  const puedeEditar =
    estado.usuario &&
    estado.usuario.rol === 'admin' &&
    partido.estado !== 'finalizado' &&
    partido.estado !== 'anulado';

  const btn = `<button class="odd${seleccionada ? ' sel' : ''}${claseExtra}" ${cerrada ? 'disabled' : ''} data-elegir="${partido.id}|${mercado.id}|${sel.id}">
    <span>${esc(sel.etiqueta)}</span><b>${Number(sel.cuota).toFixed(2)}</b>
  </button>`;

  if (puedeEditar && estado.partidoAbiertoId === partido.id) {
    return `<div class="sel-wrap">${btn}<button class="btn-edit-cuota" data-editar-cuota="${sel.id}|${esc(sel.etiqueta)}|${sel.cuota}" title="Editar cuota">✎</button></div>`;
  }
  return btn;
}

export function vistaListaPartidos() {
  const opcionesLigas = estado.ligas
    .map(l => `<option value="${l.id}" ${String(estado.filtroLiga) === String(l.id) ? 'selected' : ''}>${esc(l.nombre)}</option>`)
    .join('');

  const barraFiltros = `<div class="filtros">
    <input id="busquedaPartido" type="search" value="${esc(estado.busquedaPartido)}" placeholder="Buscar equipo o liga...">
    <select id="filtroLiga">
      <option value="">Todas las ligas</option>
      ${opcionesLigas}
    </select>
    <select id="filtroEstadoPartido">
      <option value="todos" ${estado.filtroEstadoPartido === 'todos' ? 'selected' : ''}>Todos los estados</option>
      <option value="programado" ${estado.filtroEstadoPartido === 'programado' ? 'selected' : ''}>Próximos</option>
      <option value="en_vivo" ${estado.filtroEstadoPartido === 'en_vivo' ? 'selected' : ''}>En vivo</option>
      <option value="finalizado" ${estado.filtroEstadoPartido === 'finalizado' ? 'selected' : ''}>Finalizados</option>
      <option value="anulado" ${estado.filtroEstadoPartido === 'anulado' ? 'selected' : ''}>Anulados</option>
    </select>
  </div>`;

  if (!estado.partidos.length) {
    return barraFiltros + `<div class="card pad mu">No hay partidos que coincidan con el filtro.${estado.usuario && estado.usuario.rol === 'admin' ? ' Puedes crear uno desde «ADMIN».' : ''}</div>`;
  }

  const tarjetas = estado.partidos.map(p => {
    const x12 = p.mercados.find(m => m.claveMercado === 'x12');
    const st = p.estadisticas;
    return `<div class="card">
      <div class="ch">
        <span>${esc(p.ligaNombre)} · ${formatearFecha(p.fechaInicio)}</span>
        ${etiquetaEstadoPartido(p)}
      </div>
      <div class="teams" data-abrir-partido="${p.id}">
        <div class="team">${avatarEquipo(p.equipoLocal)}${esc(p.equipoLocal)}${st ? `<span class="score">${st.gh}</span>` : ''}</div>
        <div class="team">${avatarEquipo(p.equipoVisitante)}${esc(p.equipoVisitante)}${st ? `<span class="score">${st.ga}</span>` : ''}</div>
      </div>
      ${x12 ? `<div class="opts3">${x12.selecciones.map(s => botonCuota(p, x12, s)).join('')}</div>` : ''}
      <button class="more" data-abrir-partido="${p.id}">+${Math.max(0, p.mercados.length - 1)} mercados disponibles ›</button>
    </div>`;
  }).join('');

  return barraFiltros + tarjetas;
}
