// Scene director for the opening: one subject (the ceiling) carried through the hero and the
// three process beats. Nothing swaps like a slide: the camera (the plan's four corners) moves,
// the drawing becomes the built room, and the room's light becomes the day of the page below.

import { CeilingGL, A, COF_X, COF_Y, LIGHTS, PHOTO_QUAD, PHOTO_SIZE, TRAY } from './ceiling.js';
import {
  clamp, lerp, range, smooth, doubleSmooth, easeOut, windowed, Follower,
  homography, invert3, apply3, lerpPts, blackbody, hexToRgb,
} from './util.js';

const NIGHT = hexToRgb('#0b1322');
const STONE = hexToRgb('#f3eee5');
const IVORY_LINE = hexToRgb('#e9dfcc');
const GOLD_LINE = hexToRgb('#d9a957');
const PLAN = [[0, 0], [1, 0], [1, A], [0, A]];
const SVGNS = 'http://www.w3.org/2000/svg';

const rectPts = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];

export class Scene {
  constructor(root, { onTone } = {}) {
    this.root = root;
    this.stage = root.querySelector('.scene__stage');
    this.canvas = root.querySelector('.scene__gl');
    this.notes = root.querySelector('.scene__notes');
    this.hero = root.querySelector('.hero');
    this.beats = [...root.querySelectorAll('.beat')];
    this.process = root.querySelector('.process');
    this.plate = root.querySelector('.plate');
    this.cue = root.querySelector('.cue');
    this.dimmerEl = root.querySelector('.dimmer');
    this.dimInput = root.querySelector('#dimmer');
    this.dimOut = root.querySelector('.dimmer__out');
    this.onTone = onTone || (() => {});

    this.gl = new CeilingGL(this.canvas);
    this.p = new Follower(0, 0.16);
    this.dim = new Follower(this.dimValue(), 0.18);
    this.intro = 0;
    this.introStart = null;
    this.dirty = true;
    this.visible = true;
    this.tone = 'night';

    const img = new Image();
    img.decoding = 'async';
    img.src = 'assets/img/coffered-ceiling.webp';
    img.onload = () => { this.gl.setImage(img); this.dirty = true; };

    this.buildNotes();
    this.layout();
    this.readScroll(true);

    this.dimInput.addEventListener('input', () => {
      this.dim.set(this.dimValue());
      this.dimInput.setAttribute('aria-valuetext', `${this.dimInput.value} percent`);
    });
    new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; if (this.visible) this.dirty = true; }).observe(this.stage);
  }

  dimValue() { return Number(this.dimInput.value) / 100; }

  start() {
    this.stage.classList.add('is-pre');
    requestAnimationFrame(() => {
      this.introStart = performance.now();
      setTimeout(() => this.stage.classList.remove('is-pre'), 900);
    });
  }

  skipIntro() { this.intro = 1; this.introStart = -1e9; this.stage.classList.remove('is-pre'); }

  // ---------- layout targets (screen px within the stage) ----------
  layout() {
    const w = this.stage.clientWidth;
    const h = this.stage.clientHeight;
    this.w = w; this.h = h;
    // phones held sideways (wide but short) keep the side-by-side arrangement, scaled down; the stacked
    // phone layout needs height it does not have
    const short = w < 960 && w > h && h <= 600;
    const mobile = w < 960 && !short;
    this.mobile = mobile;
    this.narrow = w < 960;
    const nav = 64;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.gl.resize(w, h, dpr);
    this.notes.setAttribute('viewBox', `0 0 ${w} ${h}`);

    // Hero: the plan sits to the right of the headline, as a drawing pinned to the wall
    let hh, cx, cy;
    if (mobile) {
      // fit the plan into the space the headline leaves above it
      const heroTop = this.hero.offsetTop;
      // keep 56px above the plan for the dimension line, centre the plan in what is left
      const top = nav + 56;
      const room = heroTop - 24 - top;
      hh = Math.max(84, Math.min(h * 0.42, (w * 0.5) * A, room));
      cx = w * 0.5; cy = top + Math.max(hh, room) / 2;
    } else if (short) {
      hh = Math.min((h - nav) * 0.74, w * 0.3 * A);
      cx = w * 0.72; cy = nav + (h - nav) * 0.54;
    } else {
      hh = Math.min(h * 0.72, w * 0.3 * A);
      cx = w * 0.7; cy = h * 0.53;
    }
    const hw = hh / A;
    this.hero0 = rectPts(cx - hw / 2, cy - hh / 2, hw, hh);

    // Photo of the built ceiling
    const ar = PHOTO_SIZE[0] / PHOTO_SIZE[1];
    let ph, pw, px, py;
    if (mobile) {
      ph = Math.min(h * 0.58, (w * 0.86) / ar);
      // centred in the space above the beat text, which sits at the bottom of the screen
      pw = ph * ar; px = (w - pw) / 2; py = nav + Math.max(16, (h - nav - 240 - ph) / 2);
    } else {
      ph = Math.min(h - nav - (short ? 24 : 48), (w * 0.4) / ar);
      pw = ph * ar; px = w * 0.62 - pw / 2; py = nav + (h - nav - ph) / 2;
    }
    this.photo = [px, py, pw, ph];
    const s = pw / PHOTO_SIZE[0];
    this.quad = PHOTO_QUAD.map(([x, y]) => [px + x * s, py + y * s]);

    // Flat plan centred on the photographed ceiling (studio drawing at the same scale)
    const qTop = this.quad[0][1], qBot = this.quad[2][1];
    const fh = (qBot - qTop) * 0.9;
    const fw = fh / A;
    const fcx = (this.quad[0][0] + this.quad[1][0] + this.quad[2][0] + this.quad[3][0]) / 4;
    const fcy = (qTop + qBot) / 2 + (qBot - qTop) * 0.05;
    this.flat = rectPts(fcx - fw / 2, fcy - fh / 2, fw, fh);

    const sc = this.root;
    this.scrollStart = sc.getBoundingClientRect().top + window.scrollY;
    this.scrollLen = Math.max(1, sc.offsetHeight - h);
    this.dirty = true;
  }

  readScroll(jump = false) {
    const v = clamp((window.scrollY - this.scrollStart) / this.scrollLen, 0, 1);
    if (jump) this.p.jump(v); else this.p.set(v);
  }

  // scroll position for a beat (used by nav)
  scrollFor(p) { return this.scrollStart + p * this.scrollLen; }

  // ---------- annotation layer (SVG, drawn in screen space from the same homography) ----------
  buildNotes() {
    const g = document.createElementNS(SVGNS, 'g');
    this.notes.appendChild(g);
    this.noteG = g;
    const mk = (tag, attrs, text) => {
      const el = document.createElementNS(SVGNS, tag);
      for (const k in attrs) el.setAttribute(k, attrs[k]);
      if (text) el.textContent = text;
      g.appendChild(el);
      return el;
    };
    this.n = {
      axes: ['A', 'B', 'C'].map((t) => mk('text', { 'text-anchor': 'middle' }, t)),
      rows: ['1', '2', '3', '4', '5'].map((t) => mk('text', { 'text-anchor': 'end', 'dominant-baseline': 'middle' }, t)),
      dim: mk('path', { class: 'n-line' }),
      ext: mk('path', { class: 'n-line' }),
      leaders: [
        { at: () => LIGHTS[1], label: 'Downlight' },
        { at: () => [1, A * 0.3], label: 'Cove light' },
        { at: () => [TRAY.c[0] + TRAY.h[0], A * 0.62], label: 'Lit tray' },
        { at: () => [COF_X[2] + 0.1, COF_Y[4]], label: 'Coffer' },
      ].map((l) => ({ ...l, path: mk('path', { class: 'n-line' }), text: mk('text', { 'dominant-baseline': 'middle' }, l.label), dot: mk('circle', { r: 2, class: 'n-gold' }) })),
      title: mk('text', {}, 'Reflected ceiling plan'),
      sub: mk('text', {}, 'Sheet 03 · Coffered ceiling'),
    };
  }

  drawNotes(H, o) {
    this.notes.style.opacity = o.toFixed(3);
    if (o <= 0.001) return;
    const P = (x, y) => apply3(H, x, y);
    const n = this.n;
    const f = (v) => v.toFixed(1);
    COF_X.forEach((x, i) => { const [sx, sy] = P(x, -0.07); n.axes[i].setAttribute('x', f(sx)); n.axes[i].setAttribute('y', f(sy)); });
    COF_Y.forEach((y, i) => { const [sx, sy] = P(-0.06, y); n.rows[i].setAttribute('x', f(sx)); n.rows[i].setAttribute('y', f(sy)); });
    // dimension line across the top with 45° ticks and extension lines
    const a = P(0, -0.16), b = P(1, -0.16), a0 = P(0, -0.02), b0 = P(1, -0.02), a1 = P(0, -0.19), b1 = P(1, -0.19);
    const t = 5;
    n.dim.setAttribute('d', `M${f(a[0])} ${f(a[1])}L${f(b[0])} ${f(b[1])}M${f(a[0] - t)} ${f(a[1] + t)}L${f(a[0] + t)} ${f(a[1] - t)}M${f(b[0] - t)} ${f(b[1] + t)}L${f(b[0] + t)} ${f(b[1] - t)}`);
    n.ext.setAttribute('d', `M${f(a0[0])} ${f(a0[1])}L${f(a1[0])} ${f(a1[1])}M${f(b0[0])} ${f(b0[1])}L${f(b1[0])} ${f(b1[1])}`);
    const right = P(1, 0)[0];
    const showLeaders = !this.narrow;
    n.leaders.forEach((l, i) => {
      const [x, y] = l.at();
      const [sx, sy] = P(x, y);
      const ex = right + 28;
      const ly = sy;
      const vis = showLeaders ? '1' : '0';
      l.path.setAttribute('d', `M${f(sx)} ${f(sy)}L${f(ex)} ${f(ly)}L${f(ex + 14)} ${f(ly)}`);
      l.text.setAttribute('x', f(ex + 20)); l.text.setAttribute('y', f(ly));
      l.dot.setAttribute('cx', f(sx)); l.dot.setAttribute('cy', f(sy));
      l.path.style.opacity = l.text.style.opacity = l.dot.style.opacity = vis;
    });
    n.title.style.opacity = n.sub.style.opacity = this.narrow ? '0' : '1';
    const tb = P(0, A + 0.1);
    n.title.setAttribute('x', f(tb[0])); n.title.setAttribute('y', f(tb[1]));
    const tb2 = P(0, A + 0.1);
    n.sub.setAttribute('x', f(tb2[0])); n.sub.setAttribute('y', f(tb2[1] + 18));
  }

  // ---------- one frame ----------
  frame(now, dt) {
    // intro clock (time based, plays once)
    if (this.introStart !== null && this.intro < 1) {
      this.intro = clamp((now - this.introStart) / 3800);
      this.dirty = true;
    }
    const pPrev = this.p.value;
    const p = this.p.step(dt);
    const dimPrev = this.dim.value;
    const dimv = this.dim.step(dt);
    if (p !== pPrev || dimv !== dimPrev) this.dirty = true;
    if (!this.dirty || !this.visible) return;
    this.dirty = false;

    const I = this.intro;

    // --- camera: the four corners of the plan on screen ---
    const t1 = doubleSmooth(range(p, 0.02, 0.15));
    const t2 = doubleSmooth(range(p, 0.32, 0.55));
    let corners = lerpPts(lerpPts(this.hero0, this.flat, t1), this.quad, t2);
    let photo = [...this.photo];
    // slow push-in while the turnkey beat holds (the camera moves, not the text)
    const pushIn = smooth(range(p, 0.75, 0.88));
    const push = (1 + 0.05 * smooth(range(p, 0.58, 0.75))) * Math.exp(Math.log(4.2) * pushIn);
    if (push !== 1) {
      // anchor on the centre coffers and carry them to the middle of the screen while pushing in,
      // so the lit plaster fills the frame and becomes the stone page below
      const tx = photo[0] + photo[2] * 0.5, ty = photo[1] + photo[3] * (0.5 - 0.08 * pushIn);
      const cx = lerp(tx, this.w / 2, pushIn), cy = lerp(ty, this.h / 2, pushIn);
      corners = corners.map(([x, y]) => [cx + (x - tx) * push, cy + (y - ty) * push]);
      photo = [cx + (photo[0] - tx) * push, cy + (photo[1] - ty) * push, photo[2] * push, photo[3] * push];
    }
    const H = homography(PLAN, corners);
    const Hinv = invert3(H);

    // --- drawing first, then light (manim's DrawBorderThenFill, on a ceiling) ---
    const draw = doubleSmooth(range(I, 0.0, 0.5));
    const studio = range(p, 0.05, 0.15) * (1 - range(p, 0.33, 0.47)); // beat 01: lights down, drawing up
    const photoMix = smooth(range(p, 0.47, 0.6));
    const lightsOn = 1 - 0.85 * studio;
    const dimK = 0.12 + 0.88 * Math.pow(this.dim.value, 1.3);
    const kelvin = lerp(1900, 3000, this.dim.value); // dim-to-warm, like a real dimmable LED
    const cove = smooth(range(I, 0.55, 0.63)) * lightsOn * dimK * (1 - photoMix);
    const tray = smooth(range(I, 0.63, 0.71)) * lightsOn * dimK * (1 - photoMix);
    const lights = LIGHTS.map((_, i) => smooth(range(I, 0.72 + i * 0.035, 0.78 + i * 0.035)) * lightsOn * dimK * (1 - photoMix));
    const afterLight = range(I, 0.58, 0.86);
    let line = lerp(0.95, 0.34, afterLight);
    line = lerp(line, 0.95, studio);
    line = lerp(line, 0.9, range(p, 0.36, 0.46));
    line *= 1 - range(p, 0.58, 0.66);
    const gold = range(p, 0.42, 0.52);
    const lineCol = IVORY_LINE.map((c, i) => lerp(c, GOLD_LINE[i], gold));

    const day = smooth(range(p, 0.82, 0.88));
    const bg = NIGHT.map((c, i) => lerp(c, STONE[i], day));
    this.stage.style.backgroundColor = `rgb(${bg.map((v) => Math.round(v * 255)).join(',')})`;

    this.gl.render({
      Hinv, draw, line, lineCol,
      cove, tray, lights,
      temp: blackbody(kelvin).map((v) => lerp(1, v, 0.82)),
      exposure: 1.6,
      bg, photo: photoMix * (1 - smooth(range(p, 0.85, 0.9))), photoRect: photo,
      fill: 0.012 * smooth(range(I, 0.3, 0.55)) * (1 - photoMix),
    });

    // --- text: enter slowly, leave quickly ---
    const heroOut = range(p, 0.0, 0.055);
    this.hero.style.opacity = (1 - easeOut(heroOut)).toFixed(3);
    this.hero.style.transform = this.mobile ? `translateY(${(-16 * heroOut).toFixed(1)}px)` : `translateY(calc(-46% - ${(16 * heroOut).toFixed(1)}px))`;
    this.hero.style.visibility = heroOut >= 1 ? 'hidden' : 'visible';
    const chrome = (1 - range(p, 0, 0.04)) * range(I, 0.75, 0.95);
    this.dimmerEl.style.opacity = chrome.toFixed(3);
    this.dimmerEl.style.visibility = chrome < 0.02 ? 'hidden' : 'visible';
    this.cue.style.opacity = chrome.toFixed(3);

    const wins = [[0.12, 0.34], [0.37, 0.58], [0.6, 0.77]];
    this.beats.forEach((el, i) => {
      const o = windowed(p, wins[i][0], wins[i][1], 0.06, 0.03);
      el.style.setProperty('--o', o.toFixed(3));
      const enter = range(p, wins[i][0], wins[i][0] + 0.06);
      el.style.setProperty('--y', `${((1 - easeOut(enter)) * 14 - range(p, wins[i][1] - 0.03, wins[i][1]) * 10).toFixed(1)}px`);
    });
    this.process.style.setProperty('--title-o', windowed(p, 0.1, 0.77, 0.05, 0.03).toFixed(3));
    this.process.style.setProperty('--plate-o', windowed(p, 0.58, 0.76, 0.05, 0.03).toFixed(3));

    // annotations: faint in the hero once drawn, full in the studio beat, gone once built
    const notesHero = range(I, 0.4, 0.6) * 0.7 * (1 - range(p, 0, 0.05));
    const notesStudio = windowed(p, 0.11, 0.33, 0.05, 0.04);
    this.drawNotes(H, Math.max(notesHero, notesStudio));

    // dimmer readout
    this.dimOut.textContent = `${Math.round(kelvin / 50) * 50} K`;

    const tone = pushIn > 0.72 ? 'day' : 'night';
    if (tone !== this.tone) { this.tone = tone; this.onTone(tone); }
  }
}
