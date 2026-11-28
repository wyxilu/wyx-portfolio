const home = document.querySelector('#home');
const screen = home.querySelector('#screen');
const layer = home.querySelector('.character-effects');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const overlays = '[data-about], [data-note], [data-lab], [data-music-panel]';
const symbols = ['♪', '♫', '♩', '♪'];
const paths = [
  [67, 20, -14, -34, 16, '#47424a'],
  [81, 19, 9, -44, 24, '#29262b'],
  [78, 14, 7, -38, 19, '#a694b3'],
  [84, 26, 16, -27, 15, '#c88da4']
];
let state;
let timer;
let notes;
let mood;
let pathIndex = 0;

function visible() {
  return !home.hidden && !document.hidden && !home.matches(overlays) &&
    screen.getAttribute('aria-expanded') !== 'true';
}

function group() {
  const node = document.createElement('div');
  node.className = 'character-effect-group';
  layer.append(node);
  return node;
}

function fadeGroup(node, duration) {
  if (!node) return;
  if (reduced.matches || document.hidden || home.hidden) {
    node.remove();
    return;
  }
  node.animate([{opacity:1}, {opacity:0}], {duration, fill:'forwards'})
    .finished.then(() => node.remove(), () => node.remove());
}

function particle(parent, kind, text, [x,y,dx,dy,size,color], duration, delay = 0, alpha = 1) {
  const node = document.createElement('span');
  node.className = `character-particle character-particle--${kind}`;
  node.textContent = text;
  Object.assign(node.style, {
    left:`${x}%`, top:`${y}%`, color,
    animationDuration:`${duration}ms`, animationDelay:`${delay}ms`
  });
  for (const [name,value] of Object.entries({
    '--dx':`${dx}px`, '--dy':`${dy}px`, '--size':`${size}px`,
    '--tilt':`${dx / 2}deg`, '--alpha':alpha
  })) node.style.setProperty(name,value);
  node.addEventListener('animationend', () => {
    node.remove();
    if (parent === mood && !parent.childElementCount) {
      parent.remove();
      mood = undefined;
    }
  }, {once:true});
  parent.append(node);
}

export function showDrinkFeedback() {
  if (!visible() || reduced.matches) return;
  mood?.remove();
  mood = group();
  particle(mood, 'text', '心情值 +1', [87,13,4,-33,17,'#E77C9B'], 2200);
  particle(mood, 'text', '健康值 +1', [91,21,4,-30,17,'#79A77B'], 2200, 200);
  particle(mood, 'shape', '♥', [75,15,-13,-36,18,'#EF7F9E'], 2150, 80);
  particle(mood, 'shape', '♥', [84,20,9,-26,12,'#F4ADC1'], 1850, 230);
  particle(mood, 'shape', '♥', [70,20,-12,-24,10,'#F7C3D2'], 2350, 380);
}

function emitNote() {
  const index = pathIndex++ % paths.length;
  if (notes.childElementCount < 4) {
    particle(notes, 'shape', symbols[index], paths[index],
      2500 + Math.random()*1000, 0, state.isPlaying ? .86 : .46);
  }
  timer = setTimeout(emitNote, (state.isPlaying ? 700 : 1250) + Math.random()*500);
}

function sync() {
  const onHome = visible();
  if ((!onHome || reduced.matches) && mood) {
    fadeGroup(mood, 220);
    mood = undefined;
  }
  const wearing = state?.headphonesOn &&
    !['puttingOnHeadphones','takingOffHeadphones'].includes(state.characterAction);
  if (onHome && wearing && !reduced.matches) {
    if (!notes) {
      notes = group();
      emitNote();
    }
  } else if (notes) {
    clearTimeout(timer);
    fadeGroup(notes, onHome ? 500 : 250);
    notes = undefined;
  }
}

document.addEventListener('musicstatechange', ({detail}) => {
  state = detail;
  sync();
});
const observer = new MutationObserver(sync);
observer.observe(home, {attributes:true, attributeFilter:['hidden','data-about','data-note','data-lab','data-music-panel']});
observer.observe(screen, {attributes:true, attributeFilter:['aria-expanded']});
document.addEventListener('visibilitychange', sync);
reduced.addEventListener('change', sync);
