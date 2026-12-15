// Selected spaces as a material sample shelf.
// Each sample is a region of its project photo, cut to a shape that suits the material. Opening a sample
// grows that exact region into the whole room (a shared-element transition, as in motion's layout projection,
// done with clip-path so nothing is stretched). Moving between rooms crossfades on motion's timing:
// the new room arrives in the first half, the old one leaves in the second.

const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
const CIRC_OUT = 'cubic-bezier(0, 0.55, 0.45, 1)';
const pad2 = (n) => String(n + 1).padStart(2, '0');

export class Shelf {
  constructor(el, dialog, { reduced = false } = {}) {
    this.el = el;
    this.dlg = dialog;
    this.reduced = reduced;
    this.busy = false;
    this.cur = 0;
    this.layer = null;

    this.items = [...el.querySelectorAll('.spec')].map((li) => {
      const v = (k) => parseFloat(li.style.getPropertyValue(k));
      const img = li.querySelector('img');
      const shape = [...li.classList].find((c) => c.startsWith('spec--'))?.slice(6) || 'tile';
      return {
        li, shape,
        chip: li.querySelector('.spec__chip'),
        src: img.getAttribute('src'),
        iw: v('--iw'), ih: v('--ih'), sx: v('--sx'), sy: v('--sy'), sw: v('--sw'),
        mat: li.querySelector('.spec__name').textContent.trim(),
        title: li.querySelector('.spec__title').textContent.trim(),
        cat: li.querySelector('.spec__cat').textContent.trim(),
        cap: li.querySelector('.spec__cap').textContent.trim(),
        alt: li.dataset.alt || '',
      };
    });

    const q = (s) => dialog.querySelector(s);
    this.ui = {
      bg: q('.room__bg'), layers: q('.room__layers'), grid: q('.room__grid'), slot: q('.room__slot'),
      text: q('.room__text'), now: q('.room__now'), mat: q('.room__mat'), title: q('.room__title'),
      cat: q('.room__cat'), cap: q('.room__cap'), strip: q('.room__strip'),
      prev: q('.room__prev'), next: q('.room__next'), close: q('.room__close'),
    };
    this.ui.layers.removeAttribute('aria-hidden'); // the room photo carries the alt text
    this.ui.text.classList.add('room__fade');

    this.buildStrip();
    this.bind();
    this.entrance();
  }

  // ---------- shelf ----------
  entrance() {
    if (this.reduced || !('IntersectionObserver' in window)) return;
    this.el.classList.add('is-armed');
    let left = this.items.length;
    const io = new IntersectionObserver((entries) => {
      const now = entries.filter((e) => e.isIntersecting).map((e) => e.target)
        .sort((a, b) => a.style.getPropertyValue('--i') - b.style.getPropertyValue('--i'));
      now.forEach((li, n) => {
        io.unobserve(li);
        li.style.setProperty('--d', n);
        li.classList.add('is-in');
        if (--left === 0) {
          io.disconnect();
          setTimeout(() => {
            this.el.classList.remove('is-armed');
            this.items.forEach((it) => { it.li.classList.remove('is-in'); it.li.style.removeProperty('--d'); });
          }, 240 + n * 90 + 1100);
        }
      });
    }, { threshold: 0.3, rootMargin: '0px 0px -6% 0px' });
    this.items.forEach((it) => io.observe(it.li));
  }

  buildStrip() {
    this.strip = this.items.map((it, i) => {
      const li = document.createElement('li');
      li.className = `spec spec--${it.shape}`;
      li.setAttribute('style', it.li.getAttribute('style'));
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'spec__chip';
      b.setAttribute('aria-label', `${it.mat}, ${it.title}`);
      const img = document.createElement('img');
      img.src = it.src; img.alt = ''; img.width = it.iw; img.height = it.ih; img.decoding = 'async';
      b.appendChild(img);
      b.addEventListener('click', () => this.go(i));
      li.appendChild(b);
      this.ui.strip.appendChild(li);
      return b;
    });
  }

  bind() {
    this.items.forEach((it, i) => {
      it.chip.addEventListener('click', () => this.open(i));
      it.chip.addEventListener('pointermove', (e) => {
        const r = it.chip.getBoundingClientRect();
        it.chip.style.setProperty('--mx', `${(((e.clientX - r.left) / r.width) * 100).toFixed(1)}%`);
        it.chip.style.setProperty('--my', `${(((e.clientY - r.top) / r.height) * 100).toFixed(1)}%`);
      });
    });
    const n = this.items.length;
    this.ui.close.addEventListener('click', () => this.close());
    this.ui.prev.addEventListener('click', () => this.go((this.cur - 1 + n) % n));
    this.ui.next.addEventListener('click', () => this.go((this.cur + 1) % n));
    this.dlg.addEventListener('cancel', (e) => { e.preventDefault(); this.close(); });
    this.dlg.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') { e.preventDefault(); this.go((this.cur + 1) % n); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); this.go((this.cur - 1 + n) % n); }
    });
    // swipe between rooms on touch
    let sx = 0, sy = 0, down = false;
    this.ui.slot.addEventListener('pointerdown', (e) => { down = true; sx = e.clientX; sy = e.clientY; });
    this.ui.slot.addEventListener('pointerup', (e) => {
      if (!down) return;
      down = false;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) this.go(dx < 0 ? (this.cur + 1) % n : (this.cur - 1 + n) % n);
    });
    window.addEventListener('resize', () => {
      if (!this.dlg.open || this.busy || !this.layer) return;
      this.apply(this.layer, this.fitState(this.cur));
    });
  }

  // ---------- geometry ----------
  // A state is where the image sits (origin and scale, in viewport px) and the window it is seen through.
  radii(shape, w, h) {
    if (shape === 'disc') return [w / 2, w / 2, w / 2, w / 2];
    if (shape === 'rib') { const r = Math.min(w, h) / 2; return [r, r, r, r]; }
    if (shape === 'arch') return [w / 2, w / 2, 2, 2];
    return [2, 2, 2, 2];
  }

  chipState(i) {
    const it = this.items[i];
    const r = it.chip.getBoundingClientRect();
    const k = r.width / it.sw;
    return { k, ox: r.left - it.sx * k, oy: r.top - it.sy * k, x: r.left, y: r.top, w: r.width, h: r.height, rad: this.radii(it.shape, r.width, r.height) };
  }

  fitState(i) {
    const it = this.items[i];
    const s = this.ui.slot.getBoundingClientRect();
    const k = Math.min(s.width / it.iw, s.height / it.ih);
    const w = it.iw * k, h = it.ih * k;
    // on narrow screens the photo sits on the caption, so the two read as one block
    const x = s.left + (s.width - w) / 2;
    const stacked = window.innerWidth <= 960 && !(window.innerWidth > window.innerHeight && window.innerHeight <= 600);
    const y = stacked ? s.top + s.height - h : s.top + (s.height - h) / 2;
    return { k, ox: x, oy: y, x, y, w, h, rad: [2, 2, 2, 2] };
  }

  clip(st) {
    const W = this.dlg.clientWidth, H = this.dlg.clientHeight;
    const f = (v) => `${v.toFixed(2)}px`;
    return `inset(${f(st.y)} ${f(W - st.x - st.w)} ${f(H - st.y - st.h)} ${f(st.x)} round ${st.rad.map(f).join(' ')})`;
  }

  xf(st, grow = 1) {
    // grow > 1 scales the image about the centre of its window (a slight settle for the incoming room)
    const k = st.k * grow;
    const ox = st.ox - (st.x + st.w / 2 - st.ox) * (grow - 1);
    const oy = st.oy - (st.y + st.h / 2 - st.oy) * (grow - 1);
    return `translate(${ox.toFixed(2)}px, ${oy.toFixed(2)}px) scale(${k.toFixed(5)})`;
  }

  makeLayer(i) {
    const it = this.items[i];
    const layer = document.createElement('div');
    layer.className = 'room__layer';
    const img = document.createElement('img');
    img.src = it.src; img.alt = it.alt;
    img.style.width = `${it.iw}px`; img.style.height = `${it.ih}px`;
    layer.appendChild(img);
    this.ui.layers.appendChild(layer);
    return layer;
  }

  apply(layer, st) {
    layer.style.clipPath = this.clip(st);
    layer.firstChild.style.transform = this.xf(st);
  }

  run(el, keyframes, opts) {
    const a = el.animate(keyframes, { fill: 'forwards', easing: EASE, ...opts, duration: this.reduced ? 0 : opts.duration });
    return a.finished.then(() => { try { a.commitStyles(); } catch (_) { /* detached */ } a.cancel(); });
  }

  morph(layer, from, to, duration, extra = {}) {
    return Promise.all([
      this.run(layer, [{ clipPath: this.clip(from) }, { clipPath: this.clip(to) }], { duration, ...extra }),
      this.run(layer.firstChild, [{ transform: this.xf(from, from.grow || 1) }, { transform: this.xf(to) }], { duration, ...extra }),
    ]);
  }

  // ---------- room ----------
  fill(i) {
    const it = this.items[i];
    this.ui.now.textContent = pad2(i);
    this.ui.mat.textContent = it.mat;
    this.ui.title.textContent = it.title;
    this.ui.cat.textContent = it.cat;
    this.ui.cap.textContent = it.cap;
    this.strip.forEach((b, j) => b.setAttribute('aria-current', j === i ? 'true' : 'false'));
  }

  async open(i) {
    if (this.busy || this.dlg.open) return;
    this.busy = true;
    this.cur = i;
    this.fill(i);
    document.documentElement.style.overflow = 'hidden';
    this.dlg.showModal();
    const from = this.chipState(i);
    const to = this.fitState(i);
    const layer = (this.layer = this.makeLayer(i));
    this.apply(layer, from);
    this.items[i].chip.style.visibility = 'hidden';
    await Promise.all([
      this.morph(layer, from, to, 880),
      this.run(this.ui.bg, [{ opacity: 0 }, { opacity: 1 }], { duration: 460 }),
      this.run(this.ui.grid, [{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], { duration: 560, delay: 300 }),
    ]);
    this.busy = false;
  }

  async close() {
    if (this.busy || !this.dlg.open) return;
    this.busy = true;
    const i = this.cur;
    this.items.forEach((it, j) => { it.chip.style.visibility = j === i ? 'hidden' : ''; });
    const from = this.fitState(i);
    const to = this.chipState(i);
    await Promise.all([
      this.run(this.ui.grid, [{ opacity: 1 }, { opacity: 0 }], { duration: 160 }),
      this.morph(this.layer, from, to, 720),
      this.run(this.ui.bg, [{ opacity: 1 }, { opacity: 0 }], { duration: 420, delay: 240 }),
    ]);
    this.items[i].chip.style.visibility = '';
    this.dlg.close();
    this.ui.layers.replaceChildren();
    this.layer = null;
    document.documentElement.style.overflow = '';
    this.items[i].chip.focus({ preventScroll: true });
    this.busy = false;
  }

  // One room at a time: the old photo is gone before the new one shows, so two photos (and two frame
  // shapes) are never on screen together. Enter slow, exit fast.
  async go(j) {
    if (this.busy || !this.dlg.open || j === this.cur) return;
    this.busy = true;
    const old = this.layer;
    const to = this.fitState(j);
    const layer = (this.layer = this.makeLayer(j));
    layer.style.opacity = '0';
    layer.style.visibility = 'hidden';
    this.apply(layer, to);
    const ready = layer.firstChild.decode ? layer.firstChild.decode().catch(() => {}) : Promise.resolve();
    this.ui.text.classList.add('is-out');
    this.cur = j;
    // exit: the current room leaves quickly and is removed
    await Promise.all([this.run(old, [{ opacity: 1 }, { opacity: 0 }], { duration: 120, easing: 'linear' }), ready]);
    old.remove();
    // enter: the next room appears alone in its own frame, with a slight settle
    this.fill(j);
    this.ui.text.classList.remove('is-out');
    layer.style.visibility = '';
    const settle = { ...to, grow: 1.025 };
    await Promise.all([
      this.run(layer, [{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: CIRC_OUT }),
      this.run(layer.firstChild, [{ transform: this.xf(settle, 1.025) }, { transform: this.xf(to) }], { duration: 520 }),
    ]);
    this.busy = false;
  }
}
