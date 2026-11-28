import {labProjects} from './lab-projects.js';
import {music} from './music.js';

const home = document.querySelector('#home');
const image = document.querySelector('#scene');
const hotspot = home.querySelector('.collage-hotspot');
const screen = home.querySelector('#screen');
const reduced = matchMedia('(prefers-reduced-motion:reduce)');
const corners = [[154,682],[350,602],[488,738],[290,810]];
const paperWidth = 430;
const paperHeight = 610;

function measure() {
  const scene = image.getBoundingClientRect();
  const polygon = corners.map(([x,y]) => [scene.x+x*scene.width/1108,scene.y+y*scene.height/1420]);
  const left = Math.min(...polygon.map(([x])=>x));
  const top = Math.min(...polygon.map(([,y])=>y));
  Object.assign(hotspot.style,{
    left:`${left}px`,top:`${top}px`,
    width:`${Math.max(...polygon.map(([x])=>x))-left}px`,
    height:`${Math.max(...polygon.map(([,y])=>y))-top}px`,
    clipPath:`polygon(${polygon.map(([x,y])=>`${x-left}px ${y-top}px`).join(',')})`
  });
  return polygon;
}

function paperTransform(points) {
  const [[x0,y0],[x1,y1],[x2,y2],[x3,y3]] = points;
  const dx1=x1-x2,dx2=x3-x2,dx3=x0-x1+x2-x3;
  const dy1=y1-y2,dy2=y3-y2,dy3=y0-y1+y2-y3;
  const determinant=dx1*dy2-dx2*dy1;
  const g=(dx3*dy2-dx2*dy3)/determinant;
  const h=(dx1*dy3-dx3*dy1)/determinant;
  return `matrix3d(${[(x1-x0+g*x1)/paperWidth,(y1-y0+g*y1)/paperWidth,0,g/paperWidth,
    (x3-x0+h*x3)/paperHeight,(y3-y0+h*y3)/paperHeight,0,h/paperHeight,
    0,0,1,0,x0,y0,0,1].join(',')})`;
}

const lab = document.createElement('dialog');
lab.className = 'creative-lab';
lab.id = 'creative-lab';
lab.setAttribute('aria-labelledby','lab-title');
lab.innerHTML = `
  <img class="lab-paper" src="assets/lab/collage.webp" alt="" aria-hidden="true">
  <section class="lab-content">
    <button class="lab-close" type="button" aria-label="关闭创意实验室">关闭 ×</button>
    <header class="lab-header">
      <h1 id="lab-title" lang="en">Creative Lab.</h1>
      <p class="lab-subtitle">AI 创意编程与交互实验</p>
      <p>通过生成式 AI、创意编程与交互设计，探索从视觉创意到真实数字体验的更多可能性。每个网页都是一次独立的设计实验，也是人机协同创作的一次实践。</p>
    </header>
    <div class="lab-strip" tabindex="0" aria-label="横向浏览创意编程项目"><div class="lab-track"></div></div>
    <nav class="lab-nav" aria-label="项目位置"><button class="lab-prev" type="button" aria-label="上一个项目">←</button><div></div><button class="lab-next" type="button" aria-label="下一个项目">→</button></nav>
    <p class="lab-hint">横向滑动探索项目 <span aria-hidden="true">↔</span></p>
  </section>
  <section class="lab-viewer" hidden aria-label="网页项目体验">
    <button type="button">返回实验室</button>
    <button class="lab-retry" type="button" hidden>重新加载</button>
    <div></div>
    <p role="status"></p>
  </section>
  <span class="lab-pointer" aria-hidden="true"></span>`;
document.body.append(lab);
const paper = lab.querySelector('.lab-paper');
const content = lab.querySelector('.lab-content');
const strip = lab.querySelector('.lab-strip');
const track = lab.querySelector('.lab-track');
const nav = lab.querySelector('.lab-nav');
const previous = nav.querySelector('.lab-prev');
const next = nav.querySelector('.lab-next');
const viewer = lab.querySelector('.lab-viewer');
const pointer = lab.querySelector('.lab-pointer');
const closeButton = lab.querySelector('.lab-close');
let active = 0;
let project;
let opening;
let closing = false;
let drag;
let suppressClick = false;
let momentum;
let wheelTarget;
let frameTimer;

const cards = labProjects.map((data,index)=>{
  const link = document.createElement('a');
  link.className = 'lab-card';
  link.href = data.projectUrl;
  const preview = document.createElement('div');
  preview.className = 'lab-preview';
  if (data.cover) {
    const cover = new Image();
    cover.alt = `${data.title}的项目预览`;
    cover.src = data.cover;
    cover.loading = 'lazy';
    cover.decoding = 'async';
    cover.draggable = false;
    preview.append(cover);
  } else preview.textContent = `${data.title} · 待补项目截图`;
  const copy = document.createElement('div');
  copy.className = 'lab-card-copy';
  const meta = document.createElement('p');
  meta.textContent = `${String(index+1).padStart(2,'0')} / ${data.category} · ${data.tags.join(' / ')}`;
  const title = document.createElement('h2');
  title.textContent = data.title;
  const description = document.createElement('p');
  description.textContent = data.description;
  const arrow = document.createElement('span');
  arrow.textContent = '↗';
  arrow.setAttribute('aria-hidden','true');
  copy.append(meta,title,description,arrow);
  link.append(preview,copy);
  link.addEventListener('click',event=>{
    event.preventDefault();
    if (suppressClick || closing) return;
    finishProject();
    project = data;
    openViewer(data,link);
  });
  track.append(link);
  return link;
});

const dots = cards.map((_,i)=>{
  const button = document.createElement('button');
  button.type = 'button';
  button.setAttribute('aria-label',`浏览项目 ${i+1}`);
  button.addEventListener('click',() => goTo(i));
  nav.querySelector('div').append(button);
  return button;
});

function center(i) {
  return cards[i].offsetLeft + cards[i].offsetWidth/2 - track.offsetLeft;
}

function updateScroll() {
  const focus = strip.scrollLeft + strip.clientWidth/2;
  active = cards.reduce((closest,_,i) => Math.abs(center(i)-focus)<Math.abs(center(closest)-focus) ? i : closest,0);
  if (strip.scrollLeft<2) active=0;
  else if (strip.scrollLeft>=strip.scrollWidth-strip.clientWidth-2) active=cards.length-1;
  dots.forEach((dot,i)=>{
    if (i===active) dot.setAttribute('aria-current','true');
    else dot.removeAttribute('aria-current');
  });
  previous.disabled=active===0;
  next.disabled=active===cards.length-1;
}

function goTo(index) {
  const i=Math.max(0,Math.min(cards.length-1,index));
  strip.scrollTo({left:center(i)-strip.clientWidth/2,behavior:reduced.matches?'instant':'smooth'});
}

function finishProject() {
  if (project) music.releaseProject(project);
  project = undefined;
  clearTimeout(frameTimer);
  viewer.querySelector('div').replaceChildren();
  viewer.hidden = true;
  content.inert = false;
}

function openViewer(data,card) {
  const from = card.getBoundingClientRect();
  viewer.hidden=false;
  content.inert=true;
  viewer.querySelector('button').focus();
  const retry=viewer.querySelector('.lab-retry');
  const status=viewer.querySelector('p');
  const container=viewer.querySelector('div');
  function mount() {
    if (project!==data) return;
    clearTimeout(frameTimer);
    retry.hidden=true;
    status.textContent='正在打开作品…';
    const frame=document.createElement('iframe');
    frame.title=data.title;
    frame.setAttribute('sandbox','allow-scripts');
    const fallback=()=>{
      status.textContent='作品加载较慢，可尝试重新加载。';
      retry.hidden=false;
    };
    frame.addEventListener('load',()=>{
      clearTimeout(frameTimer);
      status.textContent='';
      retry.hidden=true;
    },{once:true});
    frame.addEventListener('error',fallback,{once:true});
    frame.src=data.projectUrl;
    frameTimer=setTimeout(fallback,6500);
    container.replaceChildren(frame);
  }
  retry.onclick=mount;
  music.suspendForProject(data).then(mount);
  if (!reduced.matches) viewer.animate([
    {clipPath:`inset(${from.top}px ${innerWidth-from.right}px ${innerHeight-from.bottom}px ${from.left}px)`},
    {clipPath:'inset(0)'}
  ],{duration:420,easing:'cubic-bezier(.2,.7,.2,1)'});
}

function returnToLab() {
  const current = cards.find((_,i)=>labProjects[i]===project);
  const fromViewer = !viewer.hidden;
  finishProject();
  if (fromViewer && current && !reduced.matches) {
    current.animate([{opacity:.5,transform:'scale(1.025)'},{opacity:1,transform:'none'}],
      {duration:310,easing:'cubic-bezier(.2,.7,.2,1)'});
  }
  current?.focus({preventScroll:true});
}

function flatPaper() {
  const height=Math.min(innerHeight*.70,580);
  const width=height*paperWidth/paperHeight;
  const x=(innerWidth-width)/2,y=(innerHeight-height)/2;
  return paperTransform([[x,y],[x+width,y],[x+width,y+height],[x,y+height]]);
}

function openLab() {
  if (home.hidden || home.hasAttribute('data-music-panel') || screen.getAttribute('aria-expanded')==='true' ||
      document.querySelector('dialog[open]')) return;
  const start=paperTransform(measure());
  lab.showModal();
  home.dataset.lab='';
  music.setGallery(true);
  closeButton.focus({preventScroll:true});
  updateScroll();
  requestAnimationFrame(()=>{
    if (lab.open && !closing) lab.dataset.visible='';
  });
  if (reduced.matches) return;
  opening=paper.animate([
    {transform:start,opacity:1},
    {transform:flatPaper(),opacity:1,offset:.69},
    {transform:flatPaper(),opacity:0}
  ],{duration:790,easing:'cubic-bezier(.18,.65,.25,1)'});
}

async function closeLab() {
  if (!lab.open || closing) return;
  if (!viewer.hidden) {returnToLab();return;}
  closing=true;
  finishProject();
  opening?.cancel();
  delete lab.dataset.visible;
  if (!reduced.matches) {
    await paper.animate([
      {transform:flatPaper(),opacity:0},
      {transform:flatPaper(),opacity:1,offset:.27},
      {transform:paperTransform(measure()),opacity:1}
    ],{duration:680,easing:'cubic-bezier(.35,.1,.3,1)'}).finished.catch(()=>{});
  }
  lab.close();
  home.removeAttribute('data-lab');
  music.setGallery(false);
  closing=false;
  hotspot.focus({preventScroll:true});
}

hotspot.addEventListener('click',openLab);
closeButton.addEventListener('click',closeLab);
viewer.querySelector('button').addEventListener('click',returnToLab);
lab.addEventListener('cancel',event=>{event.preventDefault();closeLab();});
lab.addEventListener('click',event=>{if(event.target===lab) closeLab();});
lab.addEventListener('keydown',event=>{
  if (event.key==='Escape') {
    event.preventDefault();event.stopPropagation();closeLab();
  } else if (viewer.hidden && ['ArrowLeft','ArrowRight'].includes(event.key)) {
    event.preventDefault();event.stopPropagation();goTo(active+(event.key==='ArrowRight'?1:-1));
  }
});
previous.addEventListener('click',()=>goTo(active-1));
next.addEventListener('click',()=>goTo(active+1));
strip.addEventListener('scroll',updateScroll,{passive:true});
strip.addEventListener('wheel',event=>{
  if (event.ctrlKey || Math.abs(event.deltaX)>Math.abs(event.deltaY)) return;
  event.preventDefault();
  const now=performance.now();
  const base=now-(wheelTarget?.time ?? 0)<170 ? wheelTarget.x : strip.scrollLeft;
  const x=Math.max(0,Math.min(strip.scrollWidth-strip.clientWidth,base+event.deltaY*(event.deltaMode===1?16:1)));
  wheelTarget={time:now,x};
  strip.scrollTo({left:x,behavior:reduced.matches?'instant':'smooth'});
},{passive:false});
strip.addEventListener('pointerdown',event=>{
  if (event.pointerType!=='mouse' || event.button!==0) return;
  cancelAnimationFrame(momentum);
  const now=performance.now();
  drag={id:event.pointerId,start:event.clientX,scroll:strip.scrollLeft,last:event.clientX,time:now,velocity:0};
  suppressClick=false;
});
strip.addEventListener('pointermove',event=>{
  if (drag?.id!==event.pointerId) return;
  const distance=event.clientX-drag.start;
  if (!suppressClick && Math.abs(distance)<7) return;
  suppressClick=true;
  if (!strip.hasPointerCapture(event.pointerId)) strip.setPointerCapture(event.pointerId);
  strip.scrollLeft=drag.scroll-distance;
  const now=performance.now();
  drag.velocity=(drag.last-event.clientX)/Math.max(10,now-drag.time);
  drag.last=event.clientX;
  drag.time=now;
});
function endDrag(event) {
  if (drag?.id!==event.pointerId) return;
  let velocity=Math.max(-2.2,Math.min(2.2,drag.velocity));
  const coast=suppressClick && !reduced.matches && event.type==='pointerup' && performance.now()-drag.time<90;
  drag=null;
  setTimeout(()=>{suppressClick=false;},0);
  if (!coast) return;
  let previousTime=performance.now();
  const tick=now=>{
    const delta=Math.max(0,Math.min(32,now-previousTime));
    previousTime=now;
    const before=strip.scrollLeft;
    strip.scrollLeft+=velocity*delta;
    velocity*=Math.pow(.91,delta/16.67);
    if (Math.abs(velocity)>.045 && strip.scrollLeft!==before) momentum=requestAnimationFrame(tick);
  };
  momentum=requestAnimationFrame(tick);
}
strip.addEventListener('pointerup',endDrag);
strip.addEventListener('pointercancel',endDrag);
strip.addEventListener('dragstart',event=>event.preventDefault());

function showPointer(element,event,label) {
  if (event.pointerType!=='mouse') return;
  element.textContent=label;
  element.style.left=`${Math.min(event.clientX+12,innerWidth-112)}px`;
  element.style.top=`${Math.min(event.clientY+14,innerHeight-31)}px`;
  element.hidden=false;
}
const homePointer=document.createElement('span');
homePointer.className='lab-pointer';
homePointer.hidden=true;
homePointer.setAttribute('aria-hidden','true');
home.append(homePointer);
hotspot.addEventListener('pointermove',event=>showPointer(homePointer,event,'探索创意实验'));
hotspot.addEventListener('pointerleave',()=>{homePointer.hidden=true;});
hotspot.addEventListener('click',()=>{homePointer.hidden=true;});
pointer.hidden=true;
track.addEventListener('pointermove',event=>{
  if (event.target.closest('.lab-card') && !suppressClick) showPointer(pointer,event,'进入体验 ↗');
  else pointer.hidden=true;
});
track.addEventListener('pointerleave',()=>{pointer.hidden=true;});
new ResizeObserver(()=>{measure();if(lab.open) updateScroll();}).observe(image);
window.addEventListener('resize',measure);
