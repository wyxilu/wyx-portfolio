import {showDrinkFeedback} from './character-effects.js';
import {music} from './music.js';
import {loadAlbums, characterClips} from './music-library.js?v=2';
import {AlbumCoverFlow} from './album-coverflow.js';

const home = document.querySelector('#home');
const screen = home.querySelector('#screen');
const layer = home.querySelector('#scene-layer');
const hotspot = home.querySelector('.headphone-hotspot');
const cup = home.querySelector('.drink-hotspot');
const ordinaryLoop = home.querySelector('.typing-loop');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
function createClip(src, loop = false) {
  if (!src) return null;
  const video = document.createElement('video');
  video.className = 'headphone-clip';
  video.muted = true;
  video.playsInline = true;
  video.preload = 'none';
  video.loop = loop;
  video.setAttribute('aria-hidden','true');
  video.src = src;
  layer.insertBefore(video,hotspot);
  return video;
}
const putOn = createClip(characterClips.headphonesOn);
const wornLoop = createClip(characterClips.workingWithHeadphones,true);
const takeOff = createClip(characterClips.headphonesOff);
const drink = createClip(characterClips.drinking);
const drinkWorn = createClip(characterClips.drinkingWithHeadphones);
// Warm only the action the visitor is about to use.
function warm(video) {
  if (video) video.preload = 'auto';
}
function warmHeadphones() {
  warm(music.getState().headphonesOn ? takeOff : putOn);
}
function warmDrink() {
  warm(music.getState().headphonesOn ? drinkWorn : drink);
}
for (const event of ['pointerenter', 'pointerdown', 'focus']) {
  hotspot.addEventListener(event,warmHeadphones,{passive:true});
  cup.addEventListener(event,warmDrink,{passive:true});
}

const wornPoster = new Image();
wornPoster.className = 'headphone-clip';
wornPoster.alt = '';
wornPoster.src = 'assets/headphones-worn.webp?v=3';
layer.insertBefore(wornPoster,hotspot);
let activeClip;
let wornFrame;
let workRequested = false;
let startingWork;
ordinaryLoop.dataset.src = characterClips.workingIdle;
const delay = (ms) => reduced.matches ? Promise.resolve() : new Promise(resolve => setTimeout(resolve,ms));

let coverflow;
let loadingLibrary;

function getCoverflow() {
  loadingLibrary ??= loadAlbums().then(albums => {
    coverflow = new AlbumCoverFlow(albums,{
      simulated: !putOn,
      select: music.selectTrack,
      onClose: () => music.setMenuOpen(false)
    });
    return coverflow;
  }).catch(error => {
    loadingLibrary = undefined;
    throw error;
  });
  return loadingLibrary;
}

function sceneAvailable() {
  return !home.hidden && screen.getAttribute('aria-expanded') !== 'true';
}

function waitForScene() {
  if (!sceneAvailable()) return Promise.resolve(false);
  if (home.dataset.motionState === 'working') return Promise.resolve(true);
  return new Promise(resolve => {
    const observer = new MutationObserver(() => {
      if (sceneAvailable() && home.dataset.motionState !== 'working') return;
      observer.disconnect();
      resolve(sceneAvailable());
    });
    observer.observe(home,{attributes:true,attributeFilter:['data-motion-state','hidden']});
    observer.observe(screen,{attributes:true,attributeFilter:['aria-expanded']});
  });
}

function showClip(video, blendIn = false) {
  if (activeClip === video) return;
  const previous = activeClip;
  activeClip = video;
  activeClip?.setAttribute('data-active','');
  home.toggleAttribute('data-headphone-video',Boolean(video));
  if (!blendIn) {
    previous?.removeAttribute('data-active');
    return;
  }
  // The paused outgoing frame stays underneath until the new frame is opaque.
  const blend = video.animate(
    [{opacity:0,zIndex:1},{opacity:1,zIndex:1}],
    {duration:135,easing:'ease-out'}
  );
  const finish = () => {
    if (previous && previous !== activeClip) previous.removeAttribute('data-active');
  };
  blend.finished.then(finish,finish);
}

function waitForMedia(video, event, start) {
  return new Promise((resolve,reject) => {
    const events = new AbortController();
    const finish = (callback) => () => { events.abort(); callback(); };
    if (video.error) { reject(video.error); return; }
    video.addEventListener(event,finish(resolve),{signal:events.signal});
    video.addEventListener('error',finish(() => reject(video.error)),{signal:events.signal});
    start?.()?.catch(finish(() => reject(new Error('Video playback failed'))));
  });
}

async function playClip(video, wearing) {
  if (!video || !(await waitForScene())) return false;
  wornLoop?.pause();
  if (wearing && !reduced.matches) warm(wornLoop);
  try {
    if (!reduced.matches) {
      video.currentTime = 0;
      await waitForMedia(video,'ended',() => video.play().then(() => {
        ordinaryLoop.pause();
        showClip(video,true);
      }));
    }
    if (wearing) {
      await wornPoster.decode();
      wornFrame = wornPoster;
      showClip(wornFrame);
      await delay(400);
    } else {
      workRequested = false;
      wornFrame = null;
      showClip(null);
    }
    return true;
  } catch (error) {
    showClip(wornFrame);
    throw error;
  }
}

async function playDrink(worn) {
  const video = worn ? drinkWorn : drink;
  if (!video || !(await waitForScene()) || reduced.matches) return false;
  const previous = activeClip;
  if (video.error) video.load();
  video.currentTime = 0;
  try {
    await waitForMedia(video,'ended',() => video.play().then(() => {
      ordinaryLoop.pause();
      showClip(video,true);
    }));
    showDrinkFeedback();
    if (worn && wornLoop) workRequested = true;
    if (!worn || !wornLoop || home.hidden || document.hidden) showClip(worn ? wornFrame : null);
    return true;
  } catch (error) {
    showClip(previous);
    throw error;
  }
}

function canShowWork(state) {
  return state.headphonesOn && !state.characterAction &&
    !home.hidden && !document.hidden && !reduced.matches;
}

function syncWornLoop(state) {
  if (!wornLoop) return;
  if (!canShowWork(state)) {
    wornLoop.pause();
    if (activeClip === wornLoop && reduced.matches) showClip(wornFrame);
    return;
  }
  if (state.isPlaying) workRequested = true;
  if (!workRequested || (activeClip === wornLoop && !wornLoop.paused)) return;
  startingWork ??= wornLoop.play().then(() => {
    if (canShowWork(music.getState())) showClip(wornLoop);
  }).catch(() => {
    if (activeClip !== wornLoop) showClip(wornFrame);
  }).finally(() => { startingWork = null; });
  return startingWork;
}

function reflect(state) {
  hotspot.toggleAttribute('data-worn',state.headphonesOn);
  hotspot.setAttribute('aria-disabled',String(state.headphonesOn && !takeOff && !state.isPlaying));
  hotspot.setAttribute('aria-busy',String(state.busy));
  cup.setAttribute('aria-disabled',String(state.busy));
  cup.toggleAttribute('data-drinking',['drinking','drinkingWithHeadphones'].includes(state.characterAction));
  hotspot.setAttribute('aria-label',state.headphonesOn ?
    (takeOff ? '摘下耳机' : (state.isPlaying ? '暂停音乐（摘下动作待接入）' : '已佩戴耳机，摘下动作待接入')) : '打开耳机音乐');
  hotspot.title = state.headphonesOn ? (takeOff ? 'Take off headphones' : '暂停音乐 / 摘下动作待接入') : '听点音乐 / Listen to music';
  home.toggleAttribute('data-headphone-action',Boolean(state.characterAction));
  home.toggleAttribute('data-music-panel',state.isMusicMenuOpen);
  syncWornLoop(state);
}

music.connect({
  drink:playDrink,
  putOnHeadphones:() => playClip(putOn,true),
  takeOffHeadphones:takeOff ? () => playClip(takeOff,false) : undefined,
  async openMusicMenu(state) {
    if (document.querySelector('.about-overlay[open], .note-dialog[open], .creative-lab[open]')) return false;
    if (home.hidden) document.querySelector('#work .back').click();
    if (!sceneAvailable()) return false;
    const flow = await getCoverflow();
    if (!sceneAvailable() || document.querySelector('.about-overlay[open], .note-dialog[open], .creative-lab[open]')) return false;
    return flow.open(state);
  },
  async closeMusicMenu() {
    workRequested = true;
    await coverflow?.close(() => syncWornLoop(music.getState()));
  }
});
hotspot.addEventListener('click',() => {
  if (hotspot.getAttribute('aria-disabled') === 'true' || music.getState().busy) return;
  if (music.getState().headphonesOn && !takeOff) music.pause();
  else music.headphoneClick();
});
const cupHint = home.querySelector('.drink-hint');
cup.addEventListener('click',() => {
  cupHint.hidden = true;
  if (!music.getState().busy && sceneAvailable() && !document.querySelector('dialog[open]')) music.drink();
});
cup.addEventListener('pointermove',event => {
  if (event.pointerType !== 'mouse' || music.getState().busy) return;
  cupHint.style.left = `${Math.min(event.clientX+13,innerWidth-75)}px`;
  cupHint.style.top = `${Math.min(event.clientY+13,innerHeight-31)}px`;
  cupHint.hidden = false;
});
cup.addEventListener('pointerleave',()=>{ cupHint.hidden = true; });
document.addEventListener('musicstatechange',(event) => reflect(event.detail));
new MutationObserver(() => syncWornLoop(music.getState())).observe(home,{
  attributes:true, attributeFilter:['hidden']
});
document.addEventListener('visibilitychange',() => syncWornLoop(music.getState()));
reduced.addEventListener('change',() => syncWornLoop(music.getState()));
reflect(music.getState());

if (['localhost','127.0.0.1','[::1]'].includes(location.hostname) &&
    new URLSearchParams(location.search).has('music-debug')) {
  Promise.all([import('./music-debug.js'),getCoverflow()]).then(([{mountMusicDebug},flow]) => mountMusicDebug(music,flow,flow.albums));
}
