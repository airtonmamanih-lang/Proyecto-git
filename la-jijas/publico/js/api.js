import { mostrarAviso } from './componentes/aviso.js';

export async function peticionApi(metodo, url, cuerpo, { silencioso = false } = {}) {
  try {
    const opciones = {
      method: metodo,
      credentials: 'same-origin',
      headers: {}
    };
    if (cuerpo !== undefined) {
      opciones.headers['Content-Type'] = 'application/json';
      opciones.body = JSON.stringify(cuerpo);
    }

    const respuesta = await fetch(url, opciones);
    const datos = await respuesta.json().catch(() => ({}));

    if (!respuesta.ok) {
      if (!silencioso) {
        mostrarAviso(datos.error || `Error ${respuesta.status}`);
      }
      return { ok: false, estado: respuesta.status, error: datos.error || 'Error inesperado', datos };
    }

    return { ok: true, estado: respuesta.status, datos };
  } catch {
    if (!silencioso) {
      mostrarAviso('No se pudo conectar con el servidor.');
    }
    return { ok: false, estado: 0, error: 'Sin conexión' };
  }
}
