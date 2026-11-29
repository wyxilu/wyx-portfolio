import {hasSeen, markSeen} from './guide-state.js';

const home = document.querySelector('#home');
const guide = home.querySelector('.explore-guide');
const toggle = home.querySelector('.explore-toggle');
const screen = home.querySelector('#screen');
const scene = home.querySelector('#scene');
const video = home.querySelector('.typing-loop');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const steps = [
  ['.about-hotspot','点击人物，查看自我介绍','了解我的设计经历与AI创作理念。'],
  ['#screen','点击电脑屏幕，观看作品集','探索我的品牌、IP、文创及UI设计作品。'],
  ['.headphone-hotspot','点击耳机，播放音乐','选择喜欢的唱片，开启音乐陪伴。'],
  ['.note-hotspot','点击便签，留下留言','写下你想对我说的话。'],
  ['.collage-hotspot','点击拼贴画，探索创意编程','体验我通过AI辅助编程创作的交互网页。'],
  ['.drink-hotspot','点击水杯，让我喝口水','触发人物的生活化互动。']
].map(([selector,title,description])=>({target:home.querySelector(selector),title,description}));
guide.innerHTML = `
  <div class="guide-spot"></div>
  <svg class="guide-connector" aria-hidden="true"><line/><circle r="3"/></svg>
  <div class="guide-card">
    <div class="guide-copy"><h2 tabindex="-1" autofocus></h2><p></p></div>
    <div class="guide-controls">
      <button type="button" data-prev>上一步</button><span aria-live="polite"></span>
      <button type="button" data-next>下一步</button>
    </div>
  </div>
  <section class="guide-welcome" hidden>
    <h2 tabindex="-1">欢迎来到我的小小天地</h2>
    <button type="button" data-finish>结束教程</button>
  </section>`;
const spot=guide.querySelector('.guide-spot'), card=guide.querySelector('.guide-card');
const line=guide.querySelector('line'), dot=guide.querySelector('circle'), copy=guide.querySelector('.guide-copy');
const prev=guide.querySelector('[data-prev]'), next=guide.querySelector('[data-next]'), count=guide.querySelector('.guide-controls span');
const welcome=guide.querySelector('.guide-welcome');
let index=0, timer, initial, active=false, switching, interactionPaused=false;
const clamp=(value,min,max)=>Math.max(min,Math.min(value,max));
const available=()=>!home.hidden && !home.matches('[data-about],[data-note],[data-music-panel],[data-lab]') &&
  screen.getAttribute('aria-expanded')!=='true';

function bounds(target) {
  if (target===screen) {
    const points=Array.from(screen.style.clipPath.matchAll(/(-?[\d.]+)px (-?[\d.]+)px/g), m=>[+m[1],+m[2]]);
    if (points.length) {
      const x=points.map(p=>p[0]),y=points.map(p=>p[1]);
      return {left:Math.min(...x),right:Math.max(...x),top:Math.min(...y),bottom:Math.max(...y)};
    }
  }
  return target.getBoundingClientRect();
}

function layout() {
  if (!active || !welcome.hidden) return;
  const {left,right,top,bottom}=bounds(steps[index].target);
  const x=(left+right)/2,y=(top+bottom)/2;
  Object.assign(spot.style,{left:`${left-3}px`,top:`${top-3}px`,width:`${right-left+6}px`,height:`${bottom-top+6}px`});
  const w=card.offsetWidth,h=card.offsetHeight;
  let cx,cy;
  if (right+w+28<innerWidth) { cx=right+16;cy=y-h/2; }
  else if (left>w+28) { cx=left-w-16;cy=y-h/2; }
  else {cx=x-w/2;cy=bottom+h+28<innerHeight?bottom+16:top-h-16;}
  cx=clamp(cx,12,innerWidth-w-12);cy=clamp(cy,12,innerHeight-h-12);
  Object.assign(card.style,{left:`${cx}px`,top:`${cy}px`});
  line.setAttribute('x1',x);line.setAttribute('y1',y);
  line.setAttribute('x2',clamp(x,cx,cx+w));line.setAttribute('y2',clamp(y,cy,cy+h));
  dot.setAttribute('cx',x);dot.setAttribute('cy',y);
}

function schedule() {
  clearTimeout(timer);
  if (active && welcome.hidden && !interactionPaused) timer=setTimeout(()=>advance(index+1),3400);
}
function render() {
  copy.querySelector('h2').textContent=steps[index].title;
  copy.querySelector('p').textContent=steps[index].description;
  count.textContent=`${index+1} / ${steps.length}`;
  prev.disabled=index===0;
  next.textContent=index===steps.length-1?'查看欢迎页':'下一步';
  layout();
  guide.classList.remove('guide-switching');
  schedule();
}
function close(focus=false) {
  clearTimeout(timer);clearTimeout(switching);clearTimeout(initial);
  if (!active) return;
  active=false;interactionPaused=false;markSeen('home-v2');
  guide.close();home.removeAttribute('data-explore');
  toggle.setAttribute('aria-expanded','false');
  if (focus) toggle.focus();
}
function advance(step) {
  clearTimeout(timer);clearTimeout(switching);
  if (step>=steps.length) {
    guide.classList.remove('guide-switching');
    guide.classList.add('guide-complete');
    card.hidden=true;
    welcome.hidden=false;
    welcome.querySelector('h2').focus();
    return;
  }
  guide.classList.add('guide-switching');
  switching=setTimeout(()=>{index=step;render();},reduced.matches?0:210);
}
function start() {
  if (active || !available()) return;
  clearTimeout(initial);
  initial=undefined;
  active=true;index=0;
  guide.classList.remove('guide-complete','guide-switching');
  welcome.hidden=true;
  card.hidden=false;
  guide.showModal();
  home.dataset.explore='';
  toggle.setAttribute('aria-expanded','true');
  render();
}
function autoStart() {
  if (!hasSeen('home-v2') && available() && home.hasAttribute('data-scene-ready') &&
      (video.hasAttribute('data-playing') || reduced.matches || video.error) && initial===undefined) {
    initial=setTimeout(()=>{initial=undefined;start();},650);
  }
}
toggle.addEventListener('click',start);
prev.addEventListener('click',()=>advance(Math.max(0,index-1)));
next.addEventListener('click',()=>advance(index+1));
guide.querySelector('[data-finish]').addEventListener('click',()=>close(true));
guide.addEventListener('cancel',event=>event.preventDefault());
guide.addEventListener('keydown',event=>event.stopPropagation());
card.addEventListener('pointerenter',event=>{if(event.pointerType==='mouse'){interactionPaused=true;clearTimeout(timer);}});
card.addEventListener('pointerleave',()=>{interactionPaused=false;schedule();});
card.addEventListener('focusin',event=>{if(event.target.matches('button')){interactionPaused=true;clearTimeout(timer);}});
card.addEventListener('focusout',event=>{if(!card.contains(event.relatedTarget)){interactionPaused=false;schedule();}});
const observer=new MutationObserver(()=>{
  if (active && !available()) close();
  else {autoStart();layout();}
});
observer.observe(home,{attributes:true,attributeFilter:['hidden','data-scene-ready','data-about','data-note','data-lab','data-music-panel']});
observer.observe(video,{attributes:true,attributeFilter:['data-playing']});
observer.observe(screen,{attributes:true,attributeFilter:['style','aria-expanded']});
observer.observe(steps[2].target,{attributes:true,attributeFilter:['data-worn']});
video.addEventListener('error',autoStart);
new ResizeObserver(layout).observe(scene);
window.addEventListener('resize',layout);
autoStart();
