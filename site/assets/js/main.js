import { Scene } from './scene.js';
import { Shelf } from './shelf.js';
import { prefersReducedMotion } from './util.js';

const WA_NUMBER = '919561456593'; // TODO(client): phone is …55693, WhatsApp link is …56593. Confirm.
const root = document.documentElement;
const nav = document.querySelector('.nav');
const year = document.getElementById('year');
if (year) year.textContent = String(new Date().getFullYear());

// ---------- Navigation ----------
const menuBtn = document.querySelector('.nav__menu');
const drawer = document.getElementById('drawer');
const setMenu = (open) => {
  menuBtn.setAttribute('aria-expanded', String(open));
  menuBtn.textContent = open ? 'Close' : 'Menu';
  drawer.hidden = !open;
  document.body.style.overflow = open ? 'hidden' : '';
  if (open) { setTone('day', true); drawer.querySelector('a')?.focus(); }
  else updateTone();
};
menuBtn.addEventListener('click', () => setMenu(menuBtn.getAttribute('aria-expanded') !== 'true'));
drawer.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
document.addEventListener('keydown', (e) => {
  if (drawer.hidden) return;
  if (e.key === 'Escape') { setMenu(false); menuBtn.focus(); return; }
  if (e.key !== 'Tab') return;
  // keep focus inside the open menu: the close button and the drawer's links
  const items = [menuBtn, ...drawer.querySelectorAll('a[href]')];
  const i = items.indexOf(document.activeElement);
  const next = e.shiftKey ? (i <= 0 ? items.length - 1 : i - 1) : (i === items.length - 1 ? 0 : i + 1);
  e.preventDefault();
  items[next].focus();
});

let sceneTone = 'night';
function setTone(t, force = false) {
  if (!force && !drawer.hidden) return;
  if (nav.dataset.tone !== t) nav.dataset.tone = t;
}
function updateTone() {
  const scene = document.querySelector('.scene');
  const inScene = scene && window.scrollY < scene.offsetTop + scene.offsetHeight - 64;
  setTone(inScene ? sceneTone : 'day');
}

// ---------- Enquiry composer (front end only: builds a WhatsApp message) ----------
const form = document.getElementById('composer');
const bubble = document.getElementById('bubble-text');
const send = document.getElementById('send');
function compose() {
  const fd = new FormData(form);
  const kind = fd.get('kind');
  const size = fd.get('size');
  const area = String(fd.get('area') || '').trim();
  const name = String(fd.get('name') || '').trim();
  let line = `It is ${kind}`;
  if (size) line += `, ${size}`;
  if (area) line += `, in ${area}`;
  line += '.';
  const msg = ['Hello Whitestone Interior, I would like to discuss a project.', line, name ? `This is ${name}.` : ''].filter(Boolean).join('\n');
  bubble.textContent = msg;
  send.href = `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(msg)}`;
}
form.addEventListener('input', compose);
form.addEventListener('change', compose);
form.addEventListener('submit', (e) => { e.preventDefault(); send.click(); });
compose();

// ---------- Motion ----------
const reduced = prefersReducedMotion();
let scene = null;

function makeStatic() {
  root.classList.add('is-static');
}

if (reduced) {
  makeStatic();
} else {
  try {
    scene = new Scene(document.querySelector('.scene'), { onTone: (t) => { sceneTone = t; updateTone(); } });
  } catch (err) {
    console.warn('Ceiling scene unavailable, showing the static version.', err);
    scene = null;
    makeStatic();
  }
  window.__ws = { scene };
}

if (scene) {
  const fontsReady = document.fonts ? document.fonts.ready : Promise.resolve();
  Promise.race([fontsReady, new Promise((r) => setTimeout(r, 1200))]).then(() => {
    if (window.scrollY > scene.scrollStart + 40) scene.skipIntro(); else scene.start();
  });

  let last = performance.now();
  const loop = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    scene.frame(now, dt);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  const onScroll = () => { scene.readScroll(); updateTone(); };
  window.addEventListener('scroll', onScroll, { passive: true });
  let rt = 0;
  const onResize = () => {
    cancelAnimationFrame(rt);
    rt = requestAnimationFrame(() => { scene.layout(); scene.readScroll(true); });
  };
  window.addEventListener('resize', onResize);
  new ResizeObserver(onResize).observe(document.body);

  // "Process" lands on the first beat of the pinned scene, not on the hero
  document.querySelectorAll('a[href="#process"]').forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault();
    window.scrollTo({ top: scene.scrollFor(0.2), behavior: 'smooth' });
    history.replaceState(null, '', '#process');
  }));
  if (location.hash === '#process') requestAnimationFrame(() => window.scrollTo({ top: scene.scrollFor(0.2) }));
} else {
  window.addEventListener('scroll', updateTone, { passive: true });
}
updateTone();

// ---------- Selected spaces: the sample shelf ----------
const shelfEl = document.querySelector('.shelf');
if (shelfEl) window.__shelf = new Shelf(shelfEl, document.getElementById('room'), { reduced });

// ---------- Live-camera room preview ----------
const roomAr = document.getElementById('room-ar');
if (roomAr) {
  const arVideo = roomAr.querySelector('.room-ar__video');
  const arProject = roomAr.querySelector('.room-ar__project');
  const arScale = roomAr.querySelector('.room-ar__scale');
  const arRotate = roomAr.querySelector('.room-ar__rotate');
  let arStream = null;
  let arX = 0;
  let arY = 0;
  let arScaleValue = 1;
  let arPointers = new Map();
  let arPinchStart = null;

  const drawArProject = () => {
    arProject.style.transform = `translate(calc(-50% + ${arX}px), calc(-50% + ${arY}px)) scale(${arScaleValue}) rotate(${arRotate.value}deg)`;
  };
  const resetAr = () => {
    arX = 0;
    arY = 0;
    arScaleValue = 1;
    arScale.value = '100';
    arRotate.value = '0';
    drawArProject();
  };
  const stopAr = () => {
    if (arStream) arStream.getTracks().forEach((track) => track.stop());
    arStream = null;
    arVideo.srcObject = null;
  };

  document.querySelector('.room__ar')?.addEventListener('click', async () => {
    const shelf = window.__shelf;
    if (!shelf || !roomAr) return;
    const item = shelf.items[shelf.cur];
    arProject.src = item.src;
    arProject.alt = item.alt;
    resetAr();
    roomAr.showModal();
    try {
      arStream = await navigator.mediaDevices?.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      });
      if (!arStream) throw new Error('Camera preview is unavailable.');
      arVideo.srcObject = arStream;
      await arVideo.play();
    } catch (error) {
      roomAr.querySelector('.room-ar__hint').textContent = 'Camera unavailable. Allow camera access or open this page on HTTPS.';
    }
  });

  roomAr.querySelector('.room-ar__close').addEventListener('click', () => {
    roomAr.close();
  });
  roomAr.addEventListener('cancel', () => stopAr());
  roomAr.addEventListener('close', stopAr);
  arScale.addEventListener('input', () => {
    arScaleValue = Number(arScale.value) / 100;
    drawArProject();
  });
  arRotate.addEventListener('input', drawArProject);
  roomAr.querySelector('.room-ar__reset').addEventListener('click', resetAr);

  arProject.addEventListener('pointerdown', (event) => {
    arProject.setPointerCapture(event.pointerId);
    arPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (arPointers.size === 2) {
      const points = [...arPointers.values()];
      arPinchStart = {
        distance: Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y),
        scale: arScaleValue,
      };
    }
  });
  arProject.addEventListener('pointermove', (event) => {
    if (!arPointers.has(event.pointerId)) return;
    const previous = arPointers.get(event.pointerId);
    arPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (arPointers.size === 1) {
      arX += event.clientX - previous.x;
      arY += event.clientY - previous.y;
    } else if (arPointers.size === 2 && arPinchStart) {
      const points = [...arPointers.values()];
      const distance = Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y);
      arScaleValue = Math.max(0.3, Math.min(1.8, arPinchStart.scale * distance / arPinchStart.distance));
      arScale.value = String(Math.round(arScaleValue * 100));
    }
    drawArProject();
  });
  const endArPointer = (event) => {
    arPointers.delete(event.pointerId);
    if (arPointers.size < 2) arPinchStart = null;
  };
  arProject.addEventListener('pointerup', endArPointer);
  arProject.addEventListener('pointercancel', endArPointer);

  roomAr.querySelector('.room-ar__capture').addEventListener('click', () => {
    if (!arStream || arVideo.readyState < 2) return;
    const canvas = document.createElement('canvas');
    canvas.width = arVideo.videoWidth;
    canvas.height = arVideo.videoHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(arVideo, 0, 0, canvas.width, canvas.height);
    const rect = arVideo.getBoundingClientRect();
    const projectRect = arProject.getBoundingClientRect();
    const sx = canvas.width / rect.width;
    const sy = canvas.height / rect.height;
    ctx.save();
    ctx.translate((projectRect.left - rect.left + projectRect.width / 2) * sx, (projectRect.top - rect.top + projectRect.height / 2) * sy);
    ctx.rotate(Number(arRotate.value) * Math.PI / 180);
    ctx.drawImage(arProject, -projectRect.width * sx / 2, -projectRect.height * sy / 2, projectRect.width * sx, projectRect.height * sy);
    ctx.restore();
    const link = document.createElement('a');
    link.download = 'whitestone-room-preview.png';
    link.href = canvas.toDataURL('image/png');
    link.click();
  });
}

// ---------- Uploaded project gallery: subtle product-card depth ----------
document.querySelectorAll('.project-card').forEach((card) => {
  const chip = card.querySelector('.spec__chip');
  card.addEventListener('pointermove', (event) => {
    if (reduced) return;
    const rect = card.getBoundingClientRect();
    const px = (event.clientX - rect.left) / rect.width;
    const py = (event.clientY - rect.top) / rect.height;
    const rx = (0.5 - py) * 7;
    const ry = (px - 0.5) * 9;
    card.classList.add('is-tilted');
    card.style.transform = `rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateY(-4px)`;
    chip.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
    chip.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
  });
  card.addEventListener('pointerleave', () => {
    card.classList.remove('is-tilted');
    card.style.transform = '';
  });
});

const openingVideo = document.querySelector('.scene__video-wrap');
if (openingVideo && !reduced) {
  const updateOpeningDepth = () => {
    const rect = document.querySelector('.scene').getBoundingClientRect();
    const progress = Math.max(0, Math.min(1, -rect.top / Math.max(1, rect.height - window.innerHeight)));
    const videoFade = Math.max(0, Math.min(1, 1 - progress / 0.18));
    openingVideo.style.transform = `translateY(-50%) perspective(1400px) rotateY(${-4 + progress * 8}deg) rotateX(${1 - progress * 2}deg) scale(${1 - progress * 0.025})`;
    openingVideo.style.opacity = videoFade.toFixed(3);
    openingVideo.style.pointerEvents = videoFade > 0.05 ? 'auto' : 'none';
    openingVideo.style.visibility = videoFade > 0.01 ? 'visible' : 'hidden';
  };
  window.addEventListener('scroll', updateOpeningDepth, { passive: true });
  updateOpeningDepth();
}

// current section in the nav
const links = [...document.querySelectorAll('.nav__links a')];
const sections = ['work', 'studio'].map((id) => document.getElementById(id));
window.addEventListener('scroll', () => {
  const y = window.scrollY + window.innerHeight * 0.4;
  let cur = null;
  sections.forEach((s) => { if (s && y >= s.offsetTop) cur = s.id; });
  links.forEach((a) => a.setAttribute('aria-current', a.getAttribute('href') === `#${cur}` ? 'true' : 'false'));
}, { passive: true });
