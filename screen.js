const scene = document.querySelector('#scene');
const sceneLayer = document.querySelector('#scene-layer');
const screen = document.querySelector('#screen');
const cover = document.querySelector('#cover');
const preview = document.querySelector('#preview');
const previewDismiss = document.querySelector('#preview-dismiss');
const home = document.querySelector('#home');
const work = document.querySelector('#work');
const workCover = document.querySelector('#work-cover');
const touchInput = matchMedia('(hover: none) and (pointer: coarse)');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

// Inside the display bezel, clockwise from the upper-left corner of the image.
const screenPixels = [[319, 399], [524, 325], [564, 481], [365, 561]];
const coverWidth = 1000;
const coverHeight = 562.5;
const mix = (a, b, t) => a + (b - a) * t;
const clamp = (value) => Math.max(0, Math.min(1, value));
const ease = (t) => t < .5 ? 8 * t ** 4 : 1 - 8 * (1 - t) ** 4;

let origin;
let destination;
let progress = 0;
let travel = 0;
let hoverScale = 0;
let state = 'idle';
let frame = 0;
let enterTimer;
let leaveTimer;
let pointer = null;
let focusInside = false;
let artworkReady = false;
let closeFromPreview = false;
let pinnedPreview = false;

function rectangle(x, y, width, height) {
  return [[x, y], [x + width, y], [x + width, y + height], [x, y + height]];
}

function project(quad) {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = quad;
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  const determinant = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / determinant;
  const h = (dx1 * dy3 - dx3 * dy1) / determinant;
  return `matrix3d(${[
    (x1 - x0 + g * x1) / coverWidth, (y1 - y0 + g * y1) / coverWidth, 0, g / coverWidth,
    (x3 - x0 + h * x3) / coverHeight, (y3 - y0 + h * y3) / coverHeight, 0, h / coverHeight,
    0, 0, 1, 0, x0, y0, 0, 1
  ].join(',')})`;
}

function measure() {
  const width = home.clientWidth;
  const height = home.clientHeight;
  const sceneWidth = Number(scene.getAttribute('width'));
  const sceneHeight = Number(scene.getAttribute('height'));
  const scale = scene.clientWidth / sceneWidth;
  const left = (width - sceneWidth * scale) / 2;
  const top = (height - sceneHeight * scale) / 2;
  origin = screenPixels.map(([x, y]) => [left + x * scale, top + y * scale]);
  screen.style.clipPath = `polygon(${origin.map(([x, y]) => `${x}px ${y}px`).join(',')})`;

  const w = Math.min(width * .7, Math.max(1, height - 112) * coverWidth / coverHeight);
  const h = w * coverHeight / coverWidth;
  const x = (width - w) / 2;
  const y = (height - h) / 2;
  destination = rectangle(x, y, w, h);
  Object.assign(preview.style, {left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px'});
  paint();
}

function paint() {
  if (!origin) return;
  let quad = origin.map(([x, y], i) => [
    mix(x, destination[i][0], progress), mix(y, destination[i][1], progress)
  ]);
  if (travel) {
    const box = workCover.getBoundingClientRect();
    const target = rectangle(box.left, box.top, box.width, box.height);
    quad = quad.map(([x, y], i) => [
      mix(x, target[i][0], travel), mix(y, target[i][1], travel)
    ]);
  }
  const centerX = (quad[0][0] + quad[2][0]) / 2;
  const centerY = (quad[0][1] + quad[2][1]) / 2;
  const scale = 1 + hoverScale * .015;
  cover.style.transform = project(quad.map(([x, y]) => [
    centerX + (x - centerX) * scale, centerY + (y - centerY) * scale
  ]));
  cover.style.opacity = clamp(progress / .07);
  cover.style.boxShadow = `0 28px 65px rgb(20 16 22 / ${progress * (1 - travel) * .22})`;
  sceneLayer.style.filter = progress ? `blur(${progress * 12}px)` : '';
  home.style.filter = `brightness(${1 - progress * .15})`;
  sceneLayer.style.transform = `scale(${1 + progress * .02})`;
  home.style.opacity = 1 - travel;
  preview.style.opacity = clamp((progress - .82) / .18) * (1 - travel);
}

function tween(duration, update, done, curve = ease) {
  cancelAnimationFrame(frame);
  if (reducedMotion.matches) {
    update(1);
    done();
    return;
  }
  const start = performance.now();
  function tick(now) {
    const t = clamp((now - start) / duration);
    update(curve(t));
    if (t < 1) frame = requestAnimationFrame(tick);
    else done();
  }
  frame = requestAnimationFrame(tick);
}

function pointInQuad([x, y], quad) {
  return quad.every(([ax, ay], i) => {
    const [bx, by] = quad[(i + 1) % 4];
    return (bx - ax) * (y - ay) - (by - ay) * (x - ax) >= 0;
  });
}

function overPreview() {
  if (!pointer || !destination) return false;
  const [x, y] = pointer;
  const [[left, top], , [right, bottom]] = destination;
  return x >= left && x <= right && y >= top && y <= bottom + 44;
}

function overScreen() {
  return pointer && origin && pointInQuad(pointer, origin);
}

function openPreview(keyboard = false, pinned = false) {
  if (home.hasAttribute('data-lab') || home.hasAttribute('data-note') || home.hasAttribute('data-about') || home.hasAttribute('data-music-panel') || !artworkReady || !['idle', 'closing'].includes(state)) return;
  clearTimeout(enterTimer);
  clearTimeout(leaveTimer);
  leaveTimer = undefined;
  pinnedPreview = pinned;
  previewDismiss.hidden = !pinned;
  state = 'opening';
  closeFromPreview = false;
  screen.setAttribute('aria-expanded', 'true');
  if (keyboard) focusInside = true;
  const from = progress;
  const initialScale = hoverScale;
  tween(Math.max(140, 850 * (1 - from)), (t) => {
    progress = mix(from, 1, t);
    hoverScale = mix(initialScale, 0, t);
    paint();
  }, () => {
    state = 'open';
    preview.hidden = false;
    preview.inert = false;
    if (keyboard) preview.focus({preventScroll: true});
    trackLeave();
  });
}

function closePreview(force = false) {
  if (!['opening', 'open', 'closing'].includes(state)) return;
  clearTimeout(leaveTimer);
  clearTimeout(enterTimer);
  if (state === 'closing') return;
  closeFromPreview = !force && state === 'open';
  state = 'closing';
  if (force) {
    focusInside = false;
    pointer = null;
    if (document.activeElement === preview) screen.focus({preventScroll: true});
  }
  preview.inert = true;
  screen.setAttribute('aria-expanded', 'false');
  const from = progress;
  const initialScale = hoverScale;
  tween(Math.max(120, 650 * from), (t) => {
    progress = mix(from, 0, t);
    hoverScale = mix(initialScale, 0, t);
    paint();
  }, () => {
    preview.hidden = true;
    previewDismiss.hidden = true;
    pinnedPreview = false;
    state = 'idle';
  });
}

function trackLeave() {
  if (state !== 'open' || pinnedPreview) return;
  // The initial screen remains valid while the pointer heads toward the preview.
  const inside = focusInside || overPreview() || overScreen();
  if (inside) {
    clearTimeout(leaveTimer);
    leaveTimer = undefined;
  } else if (!leaveTimer) {
    leaveTimer = setTimeout(() => {
      leaveTimer = undefined;
      closePreview();
    }, 150);
  }
}

function setHoverScale(target) {
  if (state !== 'open' || pinnedPreview) return;
  const from = hoverScale;
  tween(180, (t) => {
    hoverScale = mix(from, target, t);
    paint();
  }, () => {});
}

function showWork() {
  state = 'work';
  work.hidden = false;
  workCover.style.visibility = '';
  home.hidden = true;
  preview.hidden = true;
  previewDismiss.hidden = true;
  pinnedPreview = false;
  cover.style.opacity = 0;
  work.querySelector('.back').focus({preventScroll: true});
}

function enterWork(event) {
  event.preventDefault();
  if (state !== 'open') return;
  clearTimeout(leaveTimer);
  state = 'navigating';
  preview.hidden = true;
  work.hidden = false;
  work.style.visibility = 'hidden';
  workCover.style.visibility = 'hidden';
  window.scrollTo(0, 0);
  const initialScale = hoverScale;
  tween(560, (t) => {
    travel = t;
    hoverScale = mix(initialScale, 0, t);
    paint();
  }, () => {
    history.pushState(null, '', '#work');
    work.style.visibility = '';
    showWork();
  });
}

function showHome() {
  cancelAnimationFrame(frame);
  clearTimeout(enterTimer);
  clearTimeout(leaveTimer);
  leaveTimer = undefined;
  state = 'idle';
  focusInside = false;
  pointer = null;
  progress = travel = hoverScale = 0;
  home.hidden = false;
  preview.hidden = true;
  previewDismiss.hidden = true;
  pinnedPreview = false;
  work.hidden = true;
  work.style.visibility = '';
  screen.setAttribute('aria-expanded', 'false');
  window.scrollTo(0, 0);
  measure();
  screen.focus({preventScroll: true});
}

screen.addEventListener('pointerenter', (event) => {
  if (event.pointerType !== 'mouse') return;
  pointer = [event.clientX, event.clientY];
  if (['idle', 'closing'].includes(state)) {
    clearTimeout(enterTimer);
    enterTimer = setTimeout(() => { if (!home.hasAttribute('data-explore') && overScreen()) openPreview(); }, 120);
  }
});
screen.addEventListener('pointerleave', () => clearTimeout(enterTimer));
screen.addEventListener('click', async (event) => {
  if (event.pointerType === 'touch' || touchInput.matches) {
    const keyboard = event.detail === 0;
    if (!artworkReady) await artwork.catch(() => {});
    if (!home.hidden) openPreview(keyboard, true);
    return;
  }
  if (state === 'open') {
    enterWork(event);
  } else {
    openPreview(event.detail === 0);
  }
});
document.addEventListener('pointermove', (event) => {
  if (event.pointerType !== 'mouse') return;
  pointer = [event.clientX, event.clientY];
  if (state === 'closing' && closeFromPreview && overPreview()) openPreview();
  trackLeave();
});
document.documentElement.addEventListener('pointerleave', (event) => {
  if (event.pointerType !== 'mouse') return;
  pointer = null;
  trackLeave();
});
preview.addEventListener('pointerenter', (event) => {
  if (event.pointerType === 'mouse') setHoverScale(1);
});
preview.addEventListener('pointerleave', (event) => {
  if (event.pointerType === 'mouse') setHoverScale(0);
});
preview.addEventListener('focus', () => {
  focusInside = true;
  trackLeave();
});
preview.addEventListener('blur', () => {
  focusInside = false;
  trackLeave();
});
preview.addEventListener('click', enterWork);
previewDismiss.addEventListener('click', () => closePreview(true));
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closePreview(true);
});
function isWorkRoute() {
  return ['#work', '#contents'].includes(location.hash) || location.hash.startsWith('#project/');
}
window.addEventListener('popstate', () => {
  if (isWorkRoute()) showWork();
  else showHome();
});
work.querySelector('.back').addEventListener('click', (event) => {
  event.preventDefault();
  history.pushState(null, '', location.pathname + location.search);
  showHome();
});
window.addEventListener('resize', () => { if (!home.hidden) measure(); });

if (isWorkRoute()) showWork();
else measure();
const sceneReady = scene.decode().then(() => { home.dataset.sceneReady = ''; });
const artwork = Promise.all([sceneReady, cover.decode()]).then(() => {
  artworkReady = true;
  if (!home.hidden) measure();
});
