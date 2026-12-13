import { estado, esc } from '../estado.js';

let portadaIniciada = false;
let lightboxIniciado = false;

export function vistaGaleria() {
  if (!estado.fotos.length) {
    return '<div class="card pad mu">No hay fotos en la galería.</div>';
  }
  return `<h3 class="sec">GALERÍA</h3><div class="gal">` +
    estado.fotos.map((p, i) => `
      <figure class="gi${p.destacada ? ' big' : ''}" data-ph="${i}" tabindex="0">
        <img src="${esc(p.src)}" alt="${esc(p.titulo)}" loading="lazy" style="object-position:${esc(p.posicion)}">
        <figcaption><b>${esc(p.titulo)}</b><span>${esc(p.descripcion)}</span></figcaption>
      </figure>`).join('') + `</div>`;
}

export function iniciarPortadaYLightbox() {
  const fotos = estado.fotos;
  if (!fotos.length) return;

  if (!portadaIniciada) {
    portadaIniciada = true;
    const hero = document.getElementById('portada');
    const layers = [...hero.querySelectorAll('.hl')];
    const thumbs = document.getElementById('hth');
    const cap = document.getElementById('hcap');
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const inicioIdx = Math.max(0, fotos.findIndex(f => f.destacada));
    let cur = inicioIdx;
    let front = 0;
    let timer;

    thumbs.innerHTML = fotos.map((p, i) =>
      `<button data-hs="${i}" aria-label="${esc(p.titulo)}" style="background-image:url(${esc(p.src)})"></button>`
    ).join('');

    function mostrar(i, primero) {
      cur = (i + fotos.length) % fotos.length;
      const p = fotos[cur];
      const next = primero ? layers[0] : layers[1 - front];
      next.style.setProperty('--img', `url(${p.src})`);
      next.classList.add('on');
      if (!primero) {
        layers[front].classList.remove('on');
        front = 1 - front;
      }
      thumbs.querySelectorAll('button').forEach((b, k) => b.classList.toggle('on', k === cur));
      cap.textContent = p.titulo;
    }

    const reproducir = () => {
      clearInterval(timer);
      if (!calm) {
        timer = setInterval(() => {
          if (!hero.hidden && !document.hidden) mostrar(cur + 1, false);
        }, 6000);
      }
    };

    hero.style.setProperty('--fit', 'contain');
    hero.style.setProperty('--align', 'right center');
    mostrar(inicioIdx, true);
    reproducir();

    thumbs.addEventListener('click', e => {
      const b = e.target.closest('[data-hs]');
      if (b) { mostrar(+b.dataset.hs, false); reproducir(); }
    });
    hero.addEventListener('mouseenter', () => clearInterval(timer));
    hero.addEventListener('mouseleave', reproducir);

    if (!calm) {
      hero.addEventListener('mousemove', e => {
        const r = hero.getBoundingClientRect();
        hero.style.setProperty('--px', `${((e.clientX - r.left) / r.width - 0.5) * -18}px`);
        hero.style.setProperty('--py', `${((e.clientY - r.top) / r.height - 0.5) * -10}px`);
      });
    }

    const irBtn = document.getElementById('irPartidos');
    if (irBtn) {
      irBtn.onclick = () => {
        const w = document.querySelector('.wrap');
        if (w && w.scrollIntoView) w.scrollIntoView({ behavior: 'smooth' });
      };
    }
  }

  if (!lightboxIniciado) {
    lightboxIniciado = true;
    const lb = document.getElementById('lb');
    const img = document.getElementById('lbImg');
    const cap = document.getElementById('lbCap');
    const cnt = document.getElementById('lbCount');
    let idx = 0;
    let x0 = null;

    function mostrarLb(n) {
      const lista = estado.fotos;
      if (!lista.length) return;
      idx = (n + lista.length) % lista.length;
      const p = lista[idx];
      img.classList.remove('zoom');
      img.src = p.src;
      img.alt = p.titulo;
      cap.innerHTML = `<b>${esc(p.titulo)}</b> · ${esc(p.descripcion)}`;
      cnt.textContent = `${idx + 1} / ${lista.length}`;
    }

    function abrirLb(n) {
      mostrarLb(n);
      lb.hidden = false;
      document.body.style.overflow = 'hidden';
    }

    function cerrarLb() {
      lb.hidden = true;
      document.body.style.overflow = '';
    }

    document.addEventListener('click', e => {
      const fig = e.target.closest('[data-ph]');
      if (fig) return abrirLb(+fig.dataset.ph);
      const b = e.target.closest('[data-lb]');
      if (b) {
        const a = b.dataset.lb;
        return a === 'close' ? cerrarLb() : mostrarLb(idx + (a === 'next' ? 1 : -1));
      }
      if (e.target === lb) cerrarLb();
    });

    document.addEventListener('keydown', e => {
      if (!lb.hidden) {
        if (e.key === 'Escape') cerrarLb();
        if (e.key === 'ArrowRight') mostrarLb(idx + 1);
        if (e.key === 'ArrowLeft') mostrarLb(idx - 1);
      } else if (e.key === 'Enter' && e.target.dataset && e.target.dataset.ph) {
        abrirLb(+e.target.dataset.ph);
      }
    });

    img.addEventListener('click', e => {
      const r = img.getBoundingClientRect();
      img.style.transformOrigin = `${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`;
      img.classList.toggle('zoom');
    });

    lb.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
    lb.addEventListener('touchend', e => {
      if (x0 === null) return;
      const dx = e.changedTouches[0].clientX - x0;
      x0 = null;
      if (Math.abs(dx) > 50) mostrarLb(idx + (dx < 0 ? 1 : -1));
    });
  }
}
