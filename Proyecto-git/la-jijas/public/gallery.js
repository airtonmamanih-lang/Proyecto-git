// Edita aquí los títulos, descripciones y el encuadre (pos) de cada foto
const PHOTOS = [
  { src: 'img/foto-1.jpg',   title: 'En clase',             desc: 'Un momento en el salón',                  pos: 'center 35%' },
  { src: 'img/foto-2.jpg',   title: 'Descanso',             desc: 'Recargando energías',                     pos: 'center 30%' },
  { src: 'img/portada.jpg',  title: 'La facultad de noche', desc: 'El campus iluminado',                     pos: 'center 42%', big: true },
  { src: 'img/equipo.jpg',   title: 'El equipo',            desc: 'Futsal junto a la mascota',               pos: 'center 55%' },
  { src: 'img/facultad.jpg', title: 'Vista del campus',     desc: 'Desde el piso superior de la facultad',   pos: 'center 62%' }
];
const COVER_START = 2; // la portada empieza con la 3ra foto (índice 2)

const COVER_FIT   = 'contain';      // 'contain' = foto completa (sin zoom) | 'cover' = llena todo (recorta)
const COVER_ALIGN = 'right center'; // dónde se coloca la foto: 'center center', 'right center', 'left center'

/* ---------- Vista de la pestaña GALERÍA (la usa app.js) ---------- */
function viewGallery() {
  return `<h3 class="sec">GALERÍA</h3><div class="gal">` +
    PHOTOS.map((p, i) => `<figure class="gi${p.big ? ' big' : ''}" data-ph="${i}" tabindex="0">
      <img src="${p.src}" alt="${p.title}" loading="lazy" style="object-position:${p.pos}">
      <figcaption><b>${p.title}</b><span>${p.desc}</span></figcaption></figure>`).join('') + `</div>`;
}

/* ---------- Portada interactiva ---------- */
(() => {
  const hero = document.getElementById('hero');
  const layers = [...hero.querySelectorAll('.hl')];
  const thumbs = document.getElementById('hth');
  const cap = document.getElementById('hcap');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let cur = COVER_START, front = 0, timer;

  thumbs.innerHTML = PHOTOS.map((p, i) =>
    `<button data-hs="${i}" aria-label="${p.title}" style="background-image:url(${p.src})"></button>`).join('');

  function show(i, first) {
    cur = (i + PHOTOS.length) % PHOTOS.length;
    const p = PHOTOS[cur], next = first ? layers[0] : layers[1 - front];
    next.style.setProperty('--img', `url(${p.src})`);
    next.classList.add('on');
    if (!first) { layers[front].classList.remove('on'); front = 1 - front; }
    thumbs.querySelectorAll('button').forEach((b, k) => b.classList.toggle('on', k === cur));
    cap.textContent = p.title;
  }
  const play = () => {
    clearInterval(timer);
    if (!calm) timer = setInterval(() => { if (!hero.hidden && !document.hidden) show(cur + 1); }, 6000);
  };

  hero.style.setProperty('--fit', COVER_FIT);
  hero.style.setProperty('--align', COVER_ALIGN);
  show(COVER_START, true);
  play();

  thumbs.addEventListener('click', e => { const b = e.target.closest('[data-hs]'); if (b) { show(+b.dataset.hs); play(); } });
  hero.addEventListener('mouseenter', () => clearInterval(timer));
  hero.addEventListener('mouseleave', play);
  if (!calm) hero.addEventListener('mousemove', e => {          // efecto parallax
    const r = hero.getBoundingClientRect();
    hero.style.setProperty('--px', ((e.clientX - r.left) / r.width - 0.5) * -18 + 'px');
    hero.style.setProperty('--py', ((e.clientY - r.top) / r.height - 0.5) * -10 + 'px');
  });
  document.getElementById('heroGo').onclick = () => {
    const w = document.querySelector('.wrap'); if (w.scrollIntoView) w.scrollIntoView({ behavior: 'smooth' });
  };
})();

/* ---------- Visor de fotos (lightbox) ---------- */
(() => {
  const lb = document.getElementById('lb'), img = document.getElementById('lbImg');
  const cap = document.getElementById('lbCap'), cnt = document.getElementById('lbCount');
  let i = 0, x0 = null;

  function show(n) {
    i = (n + PHOTOS.length) % PHOTOS.length;
    const p = PHOTOS[i];
    img.classList.remove('zoom'); img.src = p.src; img.alt = p.title;
    cap.innerHTML = `<b>${p.title}</b> · ${p.desc}`;
    cnt.textContent = `${i + 1} / ${PHOTOS.length}`;
  }
  function open(n) { show(n); lb.hidden = false; document.body.style.overflow = 'hidden'; }
  function close() { lb.hidden = true; document.body.style.overflow = ''; }

  document.addEventListener('click', e => {
    const f = e.target.closest('[data-ph]'); if (f) return open(+f.dataset.ph);
    const b = e.target.closest('[data-lb]');
    if (b) { const a = b.dataset.lb; return a === 'close' ? close() : show(i + (a === 'next' ? 1 : -1)); }
    if (e.target === lb) close();                                 // clic en el fondo
  });
  document.addEventListener('keydown', e => {
    if (!lb.hidden) { if (e.key === 'Escape') close(); if (e.key === 'ArrowRight') show(i + 1); if (e.key === 'ArrowLeft') show(i - 1); }
    else if (e.key === 'Enter' && e.target.dataset && e.target.dataset.ph) open(+e.target.dataset.ph);
  });
  img.addEventListener('click', e => {                            // zoom con clic
    const r = img.getBoundingClientRect();
    img.style.transformOrigin = `${(e.clientX - r.left) / r.width * 100}% ${(e.clientY - r.top) / r.height * 100}%`;
    img.classList.toggle('zoom');
  });
  lb.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
  lb.addEventListener('touchend', e => {                          // deslizar en el celular
    if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null;
    if (Math.abs(dx) > 50) show(i + (dx < 0 ? 1 : -1));
  });
})();