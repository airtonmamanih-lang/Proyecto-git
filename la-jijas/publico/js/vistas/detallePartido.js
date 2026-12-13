import { estado, esc, avatarEquipo, formatearFecha } from '../estado.js';
import { botonCuota, etiquetaEstadoPartido } from './partidos.js';

export const GRUPOS_MERCADOS = [
  ['pop', 'Populares'],
  ['goals', 'Goles'],
  ['corners', 'Córners'],
  ['cards', 'Tarjetas'],
  ['stats', 'Tiros y estadísticas'],
  ['fh', 'Primer Tiempo'],
  ['hcp', 'Hándicap'],
  ['all', 'Todo']
];

export const COMBINADAS_SUGERIDAS = [
  ['goals:o2.5', 'corners:o9.5', 'shots:o7.5'],
  ['x12:1', 'cards:o3.5', 'shots:o9.5'],
  ['btts:y', 'corners:o10.5', 'fhgoals:o0.5'],
  ['dc:1x', 'goals:o1.5', 'cards:o2.5']
];

function tarjetaMercado(partido, mercado, idx) {
  const clave = `${partido.id}:${mercado.id}`;
  const abiertoDefecto = idx < 3;
  const abierto = clave in estado.mercadosPlegados ? estado.mercadosPlegados[clave] : abiertoDefecto;
  const esAdmin = estado.usuario && estado.usuario.rol === 'admin';
  const editable = esAdmin && partido.estado !== 'finalizado' && partido.estado !== 'anulado';

  let html = `<div class="mc">
    <div class="mh" data-plegar="${clave}|${abiertoDefecto ? 1 : 0}">
      <span>${esc(mercado.nombre)} ${mercado.estado === 'suspendido' ? '<span class="tag warn">SUSPENDIDO</span>' : ''}</span>
      ${editable ? `<button class="btn s" data-toggle-mercado="${mercado.id}|${mercado.estado === 'abierto' ? 'suspendido' : 'abierto'}">${mercado.estado === 'abierto' ? 'Suspender' : 'Reabrir'}</button>` : ''}
      <span class="bbb">BB</span>
      <span class="chev">${abierto ? '⌃' : '⌄'}</span>
    </div>`;

  if (abierto) {
    const sels = mercado.esLineas && !estado.mostrarTodasLineas[clave]
      ? mercado.selecciones.slice(0, 6)
      : mercado.selecciones;
    html += `<div class="grid c${mercado.columnas}">${sels.map(s => botonCuota(partido, mercado, s)).join('')}</div>`;
    if (mercado.esLineas && mercado.selecciones.length > 6) {
      html += `<button class="all" data-ver-todas="${clave}">${estado.mostrarTodasLineas[clave] ? 'MOSTRAR MENOS' : 'MOSTRAR TODO'}</button>`;
    }
  }
  return html + '</div>';
}

function vistaCombinadas(partido) {
  const tarjetas = COMBINADAS_SUGERIDAS.map((claves, idx) => {
    const filas = claves.map(cl => {
      const [claveMk] = cl.split(':');
      const mk = partido.mercados.find(m => m.claveMercado === claveMk && m.estado === 'abierto');
      const s = mk && mk.selecciones.find(x => x.claveSeleccion === cl);
      return s ? { mk, s } : null;
    }).filter(Boolean);

    if (filas.length < 2) return '';
    const factor = Math.max(0.82, 1 - (filas.length - 1) * 0.04);
    const cuota = Math.max(1.01, Math.round(filas.reduce((a, r) => a * r.s.cuota, 1) * factor * 100) / 100);

    return `<div class="cb">
      <span class="tag pu">COMBINADA SUGERIDA</span>
      ${filas.map(r => `<div class="cr">○ ${esc(r.mk.nombre)} — <b>${esc(r.s.etiqueta)}</b></div>`).join('')}
      <button class="odd cbtn" data-combo="${partido.id}|${idx}">
        <span>AGREGAR AL CUPÓN</span><b>${cuota.toFixed(2)}</b>
      </button>
    </div>`;
  }).join('');

  if (!tarjetas.trim()) return '';
  return `<h3 class="sec">MEJORES COMBINADAS</h3><div class="combos">${tarjetas}</div>`;
}

export function vistaDetallePartido(partido) {
  const st = partido.estadisticas;
  let html = `<button class="back" data-volver-partidos>‹ Volver a partidos</button>
    <div class="hero">
      <div class="hd">${esc(partido.ligaNombre)} · ${formatearFecha(partido.fechaInicio)} · ${etiquetaEstadoPartido(partido)}</div>
      <div class="hv">
        <span class="ht">${esc(partido.equipoLocal)} ${avatarEquipo(partido.equipoLocal)}</span>
        <span class="vs">${st ? `${st.gh} - ${st.ga}` : 'vs'}</span>
        <span class="ht">${avatarEquipo(partido.equipoVisitante)} ${esc(partido.equipoVisitante)}</span>
      </div>
      ${st ? `<div class="hs">1T ${st.fhh}-${st.fha} · Córners ${st.ch}-${st.ca} (1T ${st.fhch}-${st.fhca}) · Tarjetas ${st.yh}-${st.ya} · Tiros al arco ${st.sh}-${st.sa}</div>` : ''}
    </div>
    <div class="tabs">
      ${GRUPOS_MERCADOS.map(([g, n]) => `<button class="${estado.grupoMercado === g ? 'on' : ''}" data-grupo="${g}">${n}</button>`).join('')}
      <span class="bbt">Bet Builder <button class="sw${estado.betBuilder ? ' on' : ''}" data-bet-builder aria-label="Activar Bet Builder"></button></span>
    </div>`;

  if (estado.grupoMercado === 'pop' && partido.estado === 'programado' && !partido.cerradoPorHora) {
    html += vistaCombinadas(partido);
  }

  const filtrados = partido.mercados.filter(m =>
    estado.grupoMercado === 'all' || (m.grupos && m.grupos.includes(estado.grupoMercado))
  );

  filtrados.forEach((m, i) => {
    html += tarjetaMercado(partido, m, i);
  });

  return html;
}
