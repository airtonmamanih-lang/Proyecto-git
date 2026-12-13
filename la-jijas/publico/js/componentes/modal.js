export function abrirModal(titulo, htmlCuerpo) {
  const fondo = document.getElementById('modalFondo');
  const elTitulo = document.getElementById('modalTitulo');
  const elCuerpo = document.getElementById('modalCuerpo');
  if (!fondo || !elTitulo || !elCuerpo) return;

  elTitulo.textContent = titulo;
  elCuerpo.innerHTML = htmlCuerpo;
  fondo.hidden = false;
  document.body.style.overflow = 'hidden';
}

export function cerrarModal() {
  const fondo = document.getElementById('modalFondo');
  if (!fondo) return;
  fondo.hidden = true;
  document.body.style.overflow = '';
}

export function iniciarEventosModal() {
  const fondo = document.getElementById('modalFondo');
  if (!fondo) return;

  fondo.addEventListener('click', e => {
    if (e.target === fondo || e.target.closest('[data-cerrar-modal]')) {
      cerrarModal();
    }
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !fondo.hidden) {
      cerrarModal();
    }
  });
}
