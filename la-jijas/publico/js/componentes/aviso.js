let temporizador = null;

export function mostrarAviso(mensaje) {
  const el = document.getElementById('aviso');
  if (!el) return;
  el.textContent = mensaje;
  el.classList.add('show');
  clearTimeout(temporizador);
  temporizador = setTimeout(() => el.classList.remove('show'), 2800);
}
