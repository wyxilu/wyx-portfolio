const home = document.querySelector('#home');
const screen = home.querySelector('#screen');
const work = home.querySelector('.typing-loop');
const gesture = home.querySelector('.rest-motion');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const sources = {
  left: 'assets/neck-relax-left.mp4',
  right: 'assets/neck-relax-right.mp4'
};

let idleTimer;
let restoreTimer;
let state = 'working';
let requestedDirection;
let playingGesture = false;
let lastDirection;

function sceneIsVisible() {
  return !home.hidden && !document.hidden && !reducedMotion.matches &&
    home.hasAttribute('data-scene-ready');
}

function previewIsOpen() {
  return screen.getAttribute('aria-expanded') === 'true';
}

function canStart() {
  return sceneIsVisible() && !previewIsOpen() &&
    !home.hasAttribute('data-lab') && !home.hasAttribute('data-explore') && !home.hasAttribute('data-note') && !home.hasAttribute('data-about') && !home.hasAttribute('data-headphone-action') && !home.hasAttribute('data-music-panel') &&
    !home.hasAttribute('data-headphone-video') && state === 'working' && !requestedDirection;
}

function setState(next) {
  state = next;
  home.dataset.motionState = next;
}

function resetIdle() {
  clearTimeout(idleTimer);
  if (!canStart()) return;
  idleTimer = setTimeout(() => {
    const direction = lastDirection ? (lastDirection === 'left' ? 'right' : 'left') :
      (Math.random() < .5 ? 'left' : 'right');
    requestNeckRelax(direction);
  }, 30000 + Math.random() * 15000);
}

function playWork() {
  if (!sceneIsVisible() || home.hasAttribute('data-headphone-video')) {
    work.pause();
    return;
  }
  if (!work.hasAttribute('src')) work.src = work.dataset.src;
  work.play().catch(() => {});
}

function returnToWork() {
  if (!requestedDirection && state === 'working') return;
  requestedDirection = undefined;
  playingGesture = false;
  gesture.pause();
  gesture.removeAttribute('data-visible');
  playWork();
  setState('returningToWork');
  clearTimeout(restoreTimer);
  restoreTimer = setTimeout(() => {
    setState('working');
    resetIdle();
  }, 180);
}

export function requestNeckRelax(direction = 'left') {
  if (!canStart() || !Object.hasOwn(sources, direction)) return false;
  clearTimeout(idleTimer);
  requestedDirection = direction;
  if (gesture.getAttribute('src') !== sources[direction]) gesture.src = sources[direction];
  else if (gesture.readyState >= HTMLMediaElement.HAVE_METADATA) gesture.currentTime = 0;
  gesture.play().catch(() => {
    // A pause while loading is expected when the tab or homepage becomes hidden.
    if (requestedDirection === direction && sceneIsVisible()) returnToWork();
  });
  return true;
}

function sync() {
  if (!sceneIsVisible()) {
    work.pause();
    gesture.pause();
    clearTimeout(idleTimer);
    return;
  }
  if (requestedDirection && !playingGesture && previewIsOpen()) {
    returnToWork();
    return;
  }
  if (requestedDirection) {
    if (!playingGesture) playWork();
    gesture.play().catch(() => { if (sceneIsVisible()) returnToWork(); });
  } else playWork();
  resetIdle();
}

work.addEventListener('playing', () => { work.dataset.playing = ''; });
gesture.addEventListener('playing', () => {
  if (!requestedDirection || !sceneIsVisible()) {
    gesture.pause();
    return;
  }
  if (playingGesture) return;
  if (previewIsOpen()) {
    returnToWork();
    return;
  }
  playingGesture = true;
  lastDirection = requestedDirection;
  gesture.dataset.visible = '';
  work.pause();
  setState('neckRelaxing');
});
gesture.addEventListener('ended', returnToWork);
gesture.addEventListener('error', returnToWork);
for (const name of ['pointermove','pointerdown','wheel','touchstart','keydown']) {
  window.addEventListener(name, resetIdle, {passive:true});
}
reducedMotion.addEventListener('change', sync);
document.addEventListener('visibilitychange', sync);
const observer = new MutationObserver(sync);
observer.observe(home, {attributes:true, attributeFilter:['hidden','data-scene-ready','data-lab','data-explore','data-note','data-about','data-headphone-action','data-music-panel','data-headphone-video']});
observer.observe(screen, {attributes:true, attributeFilter:['aria-expanded']});
setState('working');
sync();

if (['localhost','127.0.0.1','[::1]'].includes(location.hostname) &&
    new URLSearchParams(location.search).has('motion-test')) {
  import('./home-motion-test.js').then(({mountMotionTest}) => mountMotionTest(home, requestNeckRelax));
}
