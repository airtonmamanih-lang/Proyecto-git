const CLAVE_CUPON = 'lajijas_cupon_v2';

function leerCuponGuardado() {
  try {
    const crudo = localStorage.getItem(CLAVE_CUPON);
    const arr = JSON.parse(crudo || '[]');
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export const estado = {
  usuario: null,
  ligas: [],
  partidos: [],
  apuestas: [],
  billetera: { saldoSoles: 0, reglasRecarga: { montoSoles: 500, umbralSoles: 50 }, movimientos: [] },
  clasificacion: [],
  fotos: [],
  adminResumen: null,
  adminUsuarios: [],

  vista: 'partidos',
  partidoAbiertoId: null,
  grupoMercado: 'pop',
  betBuilder: true,
  filtroLiga: '',
  filtroEstadoPartido: 'todos',
  busquedaPartido: '',
  filtroEstadoApuesta: 'todas',

  cupon: leerCuponGuardado(),
  montoApuesta: 10,
  cuponAbiertoMovil: false,
  mercadosPlegados: {},
  mostrarTodasLineas: {}
};

export function guardarCupon() {
  try {
    localStorage.setItem(CLAVE_CUPON, JSON.stringify(estado.cupon));
  } catch {
    // ignorar si localStorage no está disponible
  }
}

export function esc(texto) {
  return String(texto ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));
}

export function colorEquipo(nombre) {
  const suma = [...String(nombre || 'X')].reduce((a, c) => a + c.charCodeAt(0), 0);
  return `hsl(${(suma * 37) % 360} 55% 42%)`;
}

export function avatarEquipo(nombre) {
  const inicial = String(nombre || '?').trim().charAt(0).toUpperCase() || '?';
  return `<span class="av" style="background:${colorEquipo(nombre)}">${esc(inicial)}</span>`;
}

export function formatearFecha(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const txt = d.toLocaleString('es-PE', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });
  return txt.charAt(0).toUpperCase() + txt.slice(1);
}

export function calcularCuotaCupon() {
  if (!estado.cupon.length) return 1;
  const porPartido = new Map();
  let prod = 1;
  for (const item of estado.cupon) {
    porPartido.set(item.partidoId, (porPartido.get(item.partidoId) || 0) + 1);
    prod *= Number(item.cuota);
  }
  for (const cant of porPartido.values()) {
    if (cant > 1) {
      prod *= Math.max(0.82, 1 - (cant - 1) * 0.04);
    }
  }
  return Math.max(1.01, Math.round(prod * 100) / 100);
}

export function sincronizarCuponConPartidos() {
  if (!estado.cupon.length) return;
  const validos = [];
  for (const item of estado.cupon) {
    const partido = estado.partidos.find(p => p.id === item.partidoId);
    if (!partido || partido.estado !== 'programado' || partido.cerradoPorHora) continue;
    const mercado = partido.mercados.find(m => m.id === item.mercadoId && m.estado === 'abierto');
    if (!mercado) continue;
    const sel = mercado.selecciones.find(s => s.id === item.seleccionId && s.resultado === 'pendiente');
    if (!sel) continue;
    validos.push({
      ...item,
      cuota: sel.cuota,
      etiqueta: sel.etiqueta,
      mercadoNombre: mercado.nombre,
      partidoEtiqueta: `${partido.equipoLocal} vs ${partido.equipoVisitante}`
    });
  }
  estado.cupon = validos;
  guardarCupon();
}
