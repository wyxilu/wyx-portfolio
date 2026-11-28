const player = document.querySelector('.mini-music');
const toggle = player.querySelector('.mini-music-toggle');
const trackButton = player.querySelector('.mini-music-track');
const status = player.querySelector('.mini-music-state');
const notice = document.querySelector('.music-notice');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const audio = new Audio();
audio.preload = 'none';
audio.loop = true;
const baseVolume = .3;
audio.volume = baseVolume;
let galleryActive = false;
let projectVideo = null;
let wantsPlayback = false;
let volumeFrame = 0;
let finishVolume;

let adapter = {};
let headphonesOn = false;
let currentTrack;
let isPlaying = false;
let isMusicMenuOpen = false;
let characterAction = null;
let hasPlayed = false;
let busy = false;
let noticeTimer;

function showNotice(message) {
  clearTimeout(noticeTimer);
  notice.textContent = message;
  notice.hidden = false;
  noticeTimer = setTimeout(() => { notice.hidden = true; }, 3400);
}

function render() {
  player.hidden = !hasPlayed;
  const value = isPlaying ? 'Playing' : 'Paused';
  if (status.textContent !== value) {
    status.textContent = value;
    if (!reducedMotion.matches) status.animate([{opacity:.45},{opacity:1}],{duration:150});
  }
  player.dataset.playing = String(isPlaying);
  toggle.setAttribute('aria-label', wantsPlayback ? '暂停音乐' : '播放音乐');
  toggle.disabled = busy;
  trackButton.disabled = busy;
  if (currentTrack) {
    trackButton.textContent = currentTrack.title;
    trackButton.title = `${currentTrack.title} · Change Music`;
    trackButton.setAttribute('aria-label', `更换音乐，当前歌曲 ${currentTrack.title}`);
  }
  document.dispatchEvent(new CustomEvent('musicstatechange', {detail:getState()}));
}

function sceneVolume() {
  return baseVolume * (galleryActive ? .4 : 1);
}

function fadeVolume(target,duration) {
  cancelAnimationFrame(volumeFrame);
  finishVolume?.(false);
  const from = audio.volume;
  if (!duration || Math.abs(from-target)<.001) {
    audio.volume=target;
    return Promise.resolve(true);
  }
  return new Promise(resolve => {
    finishVolume=resolve;
    const start=performance.now();
    const tick=(now) => {
      const progress=Math.max(0,Math.min(1,(now-start)/duration));
      audio.volume=from+(target-from)*progress;
      if (progress<1) volumeFrame=requestAnimationFrame(tick);
      else {finishVolume=null;resolve(true);}
    };
    volumeFrame=requestAnimationFrame(tick);
  });
}

function pauseAudio() {
  wantsPlayback = false;
  fadeVolume(projectVideo ? 0 : sceneVolume(),0);
  audio.pause();
  isPlaying = false;
  render();
}

function setGallery(active) {
  if (galleryActive === active) return;
  galleryActive = active;
  if (!projectVideo && characterAction !== 'takingOffHeadphones') {
    fadeVolume(sceneVolume(),audio.paused ? 0 : 1000);
  }
}

async function suspendForProject(video,duration = 420) {
  if (projectVideo === video) return true;
  projectVideo = video;
  if (!duration) {
    fadeVolume(0,0);
    audio.pause();
    return true;
  }
  const done = await fadeVolume(0,audio.paused ? 0 : duration);
  if (!done || projectVideo !== video) return false;
  audio.pause();
  return true;
}

function releaseProject(video) {
  if (projectVideo !== video) return;
  projectVideo = null;
  if (!wantsPlayback || !headphonesOn || characterAction === 'takingOffHeadphones') return;
  if (audio.paused) {
    audio.volume=0;
    startAudio(1000);
  } else fadeVolume(sceneVolume(),1000);
}

async function wearHeadphones() {
  if (headphonesOn) return true;
  if (typeof adapter.putOnHeadphones !== 'function') {
    showNotice('耳机动作尚未接入，无法开始播放。');
    return false;
  }
  characterAction = 'puttingOnHeadphones';
  render();
  try {
    if (await adapter.putOnHeadphones() === false) return false;
    headphonesOn = true;
    return true;
  } catch {
    showNotice('耳机动作未能完成，请重试。');
    return false;
  } finally {
    characterAction = null;
  }
}

async function exclusive(action) {
  if (busy) return false;
  busy = true;
  render();
  try {
    return await action();
  } finally {
    busy = false;
    render();
  }
}

function startAudio(duration = 0) {
  if (!headphonesOn) return Promise.resolve(false);
  wantsPlayback = true;
  if (projectVideo) {render();return Promise.resolve(true);}
  fadeVolume(sceneVolume(),duration);
  return audio.play().then(() => {
    if (isPlaying) closeAfterPlayback();
    return true;
  }).catch(() => {
    pauseAudio();
    showNotice('音乐未能播放，请再点一次播放。');
    return false;
  });
}

async function selectTrack(track) {
  if (typeof track?.src !== 'string' || !track.src.trim() || typeof track.title !== 'string' || !track.title.trim()) {
    showNotice('这首歌暂无可播放的音频。');
    return false;
  }
  return exclusive(async () => {
    if (!(await wearHeadphones())) return false;
    if (currentTrack?.src !== track.src || currentTrack?.id !== track.id) {
      pauseAudio();
      audio.src = track.src;
    }
    currentTrack = {...track};
    render();
    return startAudio();
  });
}

async function takeOffHeadphones() {
  if (!headphonesOn) return false;
  return exclusive(async () => {
    if (typeof adapter.takeOffHeadphones !== 'function') {
      showNotice('摘耳机动作尚未接入。');
      return false;
    }
    characterAction = 'takingOffHeadphones';
    wantsPlayback = false;
    render();
    try {
      const fading = fadeVolume(0,audio.paused ? 0 : 700).then(() => audio.pause());
      const [removed] = await Promise.all([adapter.takeOffHeadphones(),fading]);
      if (removed === false) return false;
      headphonesOn = false;
      return true;
    } catch {
      showNotice('摘耳机动作未能完成，请重试。');
      return false;
    } finally {
      pauseAudio();
      characterAction = null;
    }
  });
}

async function drink() {
  if (typeof adapter.drink !== 'function') return false;
  return exclusive(async () => {
    const worn = headphonesOn;
    characterAction = worn ? 'drinkingWithHeadphones' : 'drinking';
    render();
    try {
      return await adapter.drink(worn);
    } catch {
      showNotice('喝水动作未能播放，请重试。');
      return false;
    } finally {
      characterAction = null;
    }
  });
}

function getState() {
  return {
    headphonesOn,
    isPlaying,
    currentTrack: currentTrack ? {...currentTrack} : null,
    currentAlbum: currentTrack?.album ?? null,
    currentTime: currentTrack ? audio.currentTime : 0,
    isMusicMenuOpen,
    characterAction,
    busy,
    volume:audio.volume
  };
}

toggle.addEventListener('click', () => {
  if (wantsPlayback) {
    pauseAudio();
    return;
  }
  if (!currentTrack) return;
  exclusive(async () => {
    if (!headphonesOn && !(await wearHeadphones())) return false;
    return startAudio();
  });
});

async function openMusicMenu() {
  if (isMusicMenuOpen) return true;
  if (typeof adapter.openMusicMenu !== 'function') {
    showNotice('黑胶选歌界面尚未接入。');
    return false;
  }
  isMusicMenuOpen = true;
  render();
  try {
    if (await adapter.openMusicMenu(getState()) === false) {
      isMusicMenuOpen = false;
      render();
      return false;
    }
    return true;
  } catch {
    isMusicMenuOpen = false;
    render();
    showNotice('选歌界面未能打开，请重试。');
    return false;
  }
}
trackButton.addEventListener('click', openMusicMenu);

async function headphoneClick() {
  if (headphonesOn) return takeOffHeadphones();
  return exclusive(async () => {
    if (!(await wearHeadphones())) return false;
    return openMusicMenu();
  });
}

audio.addEventListener('playing', () => {
  if (!headphonesOn) {
    pauseAudio();
    return;
  }
  isPlaying = true;
  hasPlayed = true;
  notice.hidden = true;
  closeAfterPlayback();
  render();
});

function closeAfterPlayback() {
  if (!isMusicMenuOpen) return;
  isMusicMenuOpen = false;
  Promise.resolve().then(() => adapter.closeMusicMenu?.()).catch(() => {
    showNotice('音乐已开始播放，选歌界面未能收起。');
  });
  render();
}
audio.addEventListener('ended',() => {wantsPlayback=false;});
for (const event of ['pause','ended','waiting','emptied']) {
  audio.addEventListener(event, () => {
    isPlaying = false;
    render();
  });
}
audio.addEventListener('error', () => {
  pauseAudio();
  showNotice('音频加载失败。');
});

// The existing scene and album menu can register their own animations and artwork here.
export const music = {
  connect(nextAdapter) { adapter = nextAdapter ?? {}; },
  setHeadphones(on) {
    headphonesOn = Boolean(on);
    if (!headphonesOn) pauseAudio();
    else render();
  },
  setMenuOpen(open) { isMusicMenuOpen = Boolean(open); render(); },
  pause: pauseAudio,
  setGallery,
  suspendForProject,
  releaseProject,
  openMusicMenu,
  selectTrack,
  headphoneClick,
  drink,
  takeOffHeadphones,
  getState
};
