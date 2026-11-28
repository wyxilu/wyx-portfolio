const home = document.querySelector('#home');
const scene = document.querySelector('#scene');
const toggle = home.querySelector('.explore-toggle');
const guide = home.querySelector('.explore-guide');
const svg = guide.querySelector('svg');
const labels = guide.querySelector('.explore-labels');
const screen = home.querySelector('#screen');
const musicPlayer = document.querySelector('.mini-music');
const namespace = 'http://www.w3.org/2000/svg';
const clamp = (n,min,max) => Math.max(min,Math.min(n,max));

const annotations = [
  ['.headphone-hotspot','点击耳机，播放音乐',[.5,.5]],
  ['.note-hotspot','点击便签，留下留言',[.5,.52]],
  ['.about-hotspot','点击人物，查看自我介绍',[.75,.27]],
  ['#screen','点击电脑屏幕，观看作品集'],
  ['.collage-hotspot','点击拼贴画，探索创意编程',[.49,.52]],
  ['.drink-hotspot','点击水杯，喝口水吧',[.61,.55]]
].map(([selector,title,anchor],index) => {
  const target = home.querySelector(selector);
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'explore-label';
  const zh = document.createElement('b');
  zh.textContent = title;
  button.append(zh);
  labels.append(button);
  const path = document.createElementNS(namespace,'path');
  path.setAttribute('pathLength','1');
  svg.append(path);
  const dot = document.createElementNS(namespace,'g');
  for (const radius of [9,4]) {
    const circle = document.createElementNS(namespace,'circle');
    circle.setAttribute('r',radius);
    dot.append(circle);
  }
  svg.append(dot);
  for (const element of [dot,path,button]) element.style.setProperty('--step',`${index*35}ms`);
  button.addEventListener('click',() => {
    close();
    target.click();
  });
  return {target,button,zh,path,dot,anchor};
});

function pointOf({target,anchor}) {
  if (target === screen) {
    const vertices = screen.style.clipPath.match(/-?[\d.]+(?=px)/g)?.map(Number);
    if (vertices?.length !== 8) return null;
    return [0,1].map(offset => vertices.filter((_,i) => i%2===offset).reduce((sum,n) => sum+n,0)/4);
  }
  const bounds = target.getBoundingClientRect();
  const [x,y] = target.hasAttribute('data-worn') ? [.30,.78] : anchor;
  return [bounds.left+bounds.width*x,bounds.top+bounds.height*y];
}

function layout() {
  if (!home.hasAttribute('data-explore')) return;
  const bounds = scene.getBoundingClientRect();
  const width = guide.clientWidth;
  const height = guide.clientHeight;
  const compact = width < 730 || height < 370 || Math.min(bounds.left,width-bounds.right)<184;
  guide.toggleAttribute('data-compact',compact);
  svg.setAttribute('viewBox',`0 0 ${width} ${height}`);
  const worn = annotations[0].target.hasAttribute('data-worn');
  annotations[0].zh.textContent = worn ? '点击耳机，停止音乐' : '点击耳机，播放音乐';
  if (compact) {
    const controlsTop = toggle.getBoundingClientRect().top;
    const bottomSpace = controlsTop-bounds.bottom;
    const labelHeight = labels.offsetHeight;
    const introBottom = home.querySelector('.home-intro').getBoundingClientRect().bottom;
    const above = bottomSpace < labelHeight+35 && bounds.top-labelHeight-13 > introBottom+8;
    const top = above ? bounds.top-labelHeight-13 : bounds.bottom+14;
    guide.style.setProperty('--labels-top',`${clamp(top,65,Math.max(65,controlsTop-labelHeight-13))}px`);
  }
  annotations.forEach(({button,path,dot,...annotation},i) => {
    const point = pointOf(annotation);
    dot.toggleAttribute('data-unavailable',!point);
    if (!point) return;
    const [x,y] = point;
    dot.setAttribute('transform',`translate(${x},${y})`);
    if (compact) {
      button.style.removeProperty('left');
      button.style.removeProperty('top');
      return;
    }
    const left = i === 3 || i === 4 || (i === 0 && !worn);
    const farY = [worn ? y-12 : y-40, y-94, y+62, y+30, y+105, y-45][i];
    const labelY = clamp(farY,82,height-105);
    const labelWidth = button.offsetWidth;
    const margin = clamp(width*.036,20,64);
    const labelX = left ? Math.max(16,bounds.left-margin-labelWidth) :
      Math.min(width-labelWidth-16,bounds.right+margin);
    button.style.left = `${labelX}px`;
    button.style.top = `${labelY}px`;
    const edge = left ? labelX+labelWidth+3 : labelX-3;
    const endY = labelY+11;
    const approach = edge+(left ? 19 : -19);
    // Route the pegboard line above the cup and worn-headset labels.
    const middle = left ? Math.min(x-14,bounds.left-11) :
      i === 1 ? Math.min(bounds.right-18,x+62) : Math.max(x+18,bounds.right+11);
    path.setAttribute('d',`M ${x} ${y} L ${middle} ${endY} L ${approach} ${endY} H ${edge}`);
  });
}

function close(restoreFocus = false) {
  if (!home.hasAttribute('data-explore')) return;
  home.removeAttribute('data-explore');
  guide.inert = true;
  toggle.setAttribute('aria-expanded','false');
  if (restoreFocus) toggle.focus({preventScroll:true});
}

toggle.addEventListener('click',() => {
  if (home.hasAttribute('data-explore')) { close(); return; }
  home.dataset.explore = '';
  guide.inert = false;
  toggle.setAttribute('aria-expanded','true');
  layout();
});

document.addEventListener('click',(event) => {
  if (!home.hasAttribute('data-explore')) return;
  const element = event.target;
  if (element.closest('.explore-toggle,.explore-label,.mini-music')) return;
  close();
},true);

document.addEventListener('keydown',(event) => {
  if (event.key === 'Escape' && home.hasAttribute('data-explore')) {
    event.preventDefault();
    close(true);
  }
},true);

const observer = new MutationObserver(() => {
  if (home.hidden || home.hasAttribute('data-about') || home.hasAttribute('data-note') || home.hasAttribute('data-lab') ||
      home.hasAttribute('data-music-panel') || screen.getAttribute('aria-expanded') === 'true') close();
  else layout();
});
observer.observe(home,{attributes:true,attributeFilter:['hidden','data-about','data-note','data-music-panel','data-lab']});
observer.observe(screen,{attributes:true,attributeFilter:['style','aria-expanded']});
observer.observe(annotations[0].target,{attributes:true,attributeFilter:['data-worn']});
observer.observe(musicPlayer,{attributes:true,attributeFilter:['hidden']});
new ResizeObserver(layout).observe(scene);
window.addEventListener('resize',layout);
