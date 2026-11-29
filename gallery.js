import {hasSeen, hintOnce, markSeen} from './guide-state.js';
import {music} from './music.js';
import {categories, projects} from './projects.js';
import {showPortfolioContents} from './portfolio.js';

const verticalGallery = matchMedia('(hover: none) and (pointer: coarse) and (max-width: 950px)');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

function animate(element, frames, duration, delay = 0, fill = 'backwards') {
  if (reducedMotion.matches) return Promise.resolve();
  return element.animate(frames, {
    duration, delay, fill, easing: 'cubic-bezier(.2,.65,.25,1)'
  }).finished.catch(() => {});
}

class HorizontalProjectGallery {
  constructor(project, prepareContents, returnToContents) {
    this.project = project;
    this.prepareContents = prepareContents;
    this.returnToContents = returnToContents;
    this.target = 0;
    this.frame = 0;
    this.active = -1;
    this.closing = false;
    this.dialog = document.createElement('dialog');
    this.dialog.className = 'project-gallery';
    this.dialog.style.setProperty('--theme', project.theme);
    this.dialog.setAttribute('aria-labelledby', 'film-title');
    this.dialog.innerHTML = `
      <h1 class="film-title" id="film-title"></h1>
      <button class="film-close" type="button" autofocus>关闭 ×</button>
      <div class="film-window" aria-label="横向作品画廊">
        <div class="film-track">
          <article class="film-intro" tabindex="0" aria-label="项目介绍">
            <header class="film-intro-heading">
              <p class="film-intro-meta"><span class="film-category"></span><time></time></p>
              <h2></h2>
              <p class="film-english" lang="en"></p>
            </header>
            <p class="film-description"></p>
            <p class="film-summary" lang="en"></p>
            <section class="film-method">
              <h3>AI 协作流程 <span lang="en">AI WORKFLOW</span></h3>
              <p>项目方法示例 <span lang="en">Proposed workflow</span></p>
              <ol></ol>
            </section>
          </article>
        </div>
      </div>
      <p class="film-gesture flow-hint" role="status" hidden></p>
      <nav class="film-progress" aria-label="作品进度"></nav>
      <span class="film-pointer" aria-hidden="true"></span>`;
    document.body.append(this.dialog);
    const select = (selector) => this.dialog.querySelector(selector);
    this.title = select('.film-title');
    this.closeButton = select('.film-close');
    this.viewport = select('.film-window');
    this.labelViewport();
    this.track = select('.film-track');
    this.intro = select('.film-intro');
    this.progress = select('.film-progress');
    this.gesture = select('.film-gesture');
    this.pointer = select('.film-pointer');
    this.title.textContent = project.title;
    select('.film-intro h2').textContent = project.title;
    select('.film-english').textContent = project.english;
    select('.film-description').textContent = project.introduction;
    select('.film-summary').textContent = project.designNote.summary;
    const steps = select('.film-method ol');
    for (const step of project.designNote.steps) {
      const item = document.createElement('li');
      item.textContent = step;
      steps.append(item);
    }
    select('.film-category').textContent = project.category;
    const year = select('time');
    year.hidden = !project.year;
    year.textContent = year.dateTime = project.year;
    const ending = document.createElement('section');
    ending.className = 'film-ending';
    ending.innerHTML = '<p lang="en">THANKS FOR WATCHING</p><button type="button">返回作品目录 <span aria-hidden="true">↗</span><small lang="en">BACK TO CONTENTS</small></button>';

    this.images = project.images.map((asset) => {
      const image = new Image(asset.width, asset.height);
      image.alt = asset.alt;
      image.className = 'film-image';
      image.style.aspectRatio = `${asset.width} / ${asset.height}`;
      image.decoding = 'async';
      this.track.append(image);
      return image;
    });
    if (project.video) this.track.append(this.videoCard(project.video));
    this.track.append(ending);
    ending.querySelector('button').addEventListener('click', () => this.close());
    this.dots = project.images.map((asset, index) => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.setAttribute('aria-label', `浏览作品 ${index + 1}`);
      dot.addEventListener('click', () => this.goTo(this.center(index) - this.viewportExtent() / 2));
      this.progress.append(dot);
      return dot;
    });

    this.preload(0, 1);
    this.dialog.addEventListener('wheel', (event) => this.wheel(event), {passive:false});
    this.viewport.addEventListener('scroll', () => this.update(), {passive:true});
    this.viewport.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'touch') this.stop();
    });
    this.dialog.addEventListener('pointermove', (event) => this.updatePointer(event));
    this.dialog.addEventListener('pointerleave', () => this.pointer.classList.remove('visible'));
    this.dialog.addEventListener('click', (event) => this.click(event));
    this.dialog.addEventListener('keydown', (event) => this.keyboard(event));
    this.dialog.addEventListener('cancel', (event) => { event.preventDefault(); this.close(); });
    this.closeButton.addEventListener('click', () => this.close());
    this.resizeObserver = new ResizeObserver(() => {
      if (!this.dialog.open) return;
      this.labelViewport();
      this.target = this.clamp(this.target);
      this.update();
    });
    this.resizeObserver.observe(this.viewport);
  }

  videoCard(asset) {
    const card = document.createElement('div');
    card.className = 'film-video';
    card.style.aspectRatio = `${asset.width} / ${asset.height}`;
    const video = document.createElement('video');
    this.video = video;
    video.poster = asset.poster;
    video.preload = 'none';
    video.playsInline = true;
    video.setAttribute('aria-label', `${this.project.title}视频`);
    const play = document.createElement('button');
    play.type = 'button';
    play.className = 'film-video-play';
    play.setAttribute('aria-label', `播放${this.project.title}视频`);
    const label = document.createElement('span');
    label.textContent = '▶ 播放项目视频';
    play.append(label);
    card.append(video, play);
    function retry() {
      video.controls = false;
      play.hidden = false;
      play.disabled = false;
      label.textContent = '视频加载失败 · 重试';
    }
    video.addEventListener('error', () => { music.releaseProject(video); retry(); });
    video.addEventListener('pause', () => music.releaseProject(video));
    video.addEventListener('ended', () => music.releaseProject(video));
    video.addEventListener('play', async () => {
      if (this.closing) return;
      const muted = video.muted;
      video.muted = true;
      await music.suspendForProject(video);
      video.muted = muted;
    });
    play.addEventListener('click', async () => {
      play.disabled = true;
      label.textContent = '正在加载…';
      if (!video.hasAttribute('src')) video.src = asset.url;
      else if (video.error) video.load();
      try {
        const isolated = await music.suspendForProject(video);
        if (!isolated || this.closing || !this.dialog.open) {
          if (!this.closing) retry();
          return;
        }
        await video.play();
        if (this.closing || !this.dialog.open) {
          video.pause();
          return;
        }
        video.controls = true;
        play.hidden = true;
        video.focus({preventScroll:true});
      } catch {
        music.releaseProject(video);
        retry();
      } finally {
        play.disabled = false;
      }
    });
    return card;
  }

  preload(first, last) {
    for (let i = first; i <= last; i++) {
      const image = this.images[i];
      if (image && !image.hasAttribute('src')) {
        image.fetchPriority = i < 2 ? 'high' : 'low';
        image.src = this.project.images[i].url;
      }
    }
  }

  async open() {
    if (this.dialog.open) return;
    this.stop();
    this.dots[this.active]?.removeAttribute('aria-current');
    this.active = -1;
    this.dialog.showModal();
    music.setGallery(true);
    this.viewport.scrollLeft = this.viewport.scrollTop = this.target = 0;
    this.preload(0, 4);
    this.update();
    const reveal = [
      animate(this.dialog, [{opacity:0},{opacity:1}], 300, 150),
      animate(this.viewport, [{opacity:0,transform:verticalGallery.matches ? 'translateY(24px)' : 'translateX(80px)'},{opacity:1,transform:'none'}], 450, 410),
      animate(this.title, [{opacity:0},{opacity:1}], 300, 410),
      animate(this.progress, [{opacity:0},{opacity:1}], 260, 615)
    ];
    await Promise.all(reveal);
    if (this.dialog.open && !this.closing && this.position() < 1) {
      this.dismissGesture = hintOnce(this.gesture,verticalGallery.matches?'gallery-vertical':'gallery-horizontal',
        {text:()=>this.gestureText(),interactive:this.viewport});
    }
  }

  gestureText() {
    return verticalGallery.matches ? '↕　上下滑动，浏览完整作品' : '↔　滚动鼠标，横向浏览作品';
  }

  labelViewport() {
    if (this.gesture && !this.gesture.hidden) this.gesture.textContent = this.gestureText();
    this.viewport.setAttribute('aria-label',verticalGallery.matches ? '纵向作品画廊' : '横向作品画廊');
  }

  viewportExtent() { return verticalGallery.matches ? this.viewport.clientHeight : this.viewport.clientWidth; }
  position() { return verticalGallery.matches ? this.viewport.scrollTop : this.viewport.scrollLeft; }
  max() { return (verticalGallery.matches ? this.viewport.scrollHeight : this.viewport.scrollWidth) - this.viewportExtent(); }
  clamp(x) { return Math.max(0, Math.min(this.max(), x)); }
  center(i) {
    const image = this.images[i];
    return verticalGallery.matches ? image.offsetTop + image.offsetHeight / 2 : image.offsetLeft + image.offsetWidth / 2;
  }

  update() {
    const focus = this.position() + this.viewportExtent() / 2;
    const closest = this.images.reduce((best, image, i) =>
      Math.abs(this.center(i) - focus) < Math.abs(this.center(best) - focus) ? i : best, 0);
    this.preload(closest - 1, closest + 3);
    if (closest === this.active) return;
    this.dots[this.active]?.removeAttribute('aria-current');
    this.active = closest;
    this.dots[closest].setAttribute('aria-current', 'true');
  }

  stop() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.motion = null;
    this.target = this.viewport.scrollLeft;
  }

  wheel(event) {
    if (verticalGallery.matches || event.ctrlKey || this.closing) return;
    const horizontal = Math.abs(event.deltaX) > Math.abs(event.deltaY);
    if (!horizontal && this.intro.contains(event.target)) {
      const remaining = this.intro.scrollHeight - this.intro.clientHeight - this.intro.scrollTop;
      if (event.deltaY > 0 ? remaining > 1 : this.intro.scrollTop > 0) return;
    }
    event.preventDefault();
    const units = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? this.viewport.clientWidth : 1;
    const delta = (horizontal ? event.deltaX : event.deltaY) * units * (horizontal ? 1 : 1.12);
    if (this.motion !== 'wheel') this.stop();
    this.target = this.clamp(this.target + delta);
    if (reducedMotion.matches) {
      this.viewport.scrollLeft = this.target;
      return;
    }
    if (this.frame) return;
    this.motion = 'wheel';
    let position = this.viewport.scrollLeft;
    let last = performance.now();
    const step = (now) => {
      position += (this.target - position) * (1 - Math.pow(.89, Math.max(0, now - last) / 16.67));
      this.viewport.scrollLeft = position;
      last = now;
      if (Math.abs(this.target - position) < .55) {
        this.viewport.scrollLeft = this.target;
        this.frame = 0;
        this.motion = null;
      } else this.frame = requestAnimationFrame(step);
    };
    this.frame = requestAnimationFrame(step);
  }

  goTo(x) {
    if (this.closing) return;
    this.stop();
    this.target = this.clamp(x);
    if (verticalGallery.matches) {
      this.viewport.scrollTo({top:this.target,behavior:reducedMotion.matches ? 'instant' : 'smooth'});
      return;
    }
    const from = this.viewport.scrollLeft;
    if (reducedMotion.matches) {
      this.viewport.scrollLeft = this.target;
      return;
    }
    this.motion = 'click';
    const start = performance.now();
    const step = (now) => {
      const progress = Math.min(1, (now - start) / 650);
      this.viewport.scrollLeft = from + (this.target - from) * (1 - (1 - progress) ** 3);
      if (progress < 1) this.frame = requestAnimationFrame(step);
      else {
        this.frame = 0;
        this.motion = null;
      }
    };
    this.frame = requestAnimationFrame(step);
  }

  step(direction) {
    this.goTo(this.position() + direction * this.viewportExtent() * .75);
  }

  zone(event) {
    if (event.target.closest('.film-title, .film-progress, .film-close, .film-ending button, .film-video, .film-intro')) return 'control';
    if (!this.viewport.contains(event.target)) return 'close';
    if (verticalGallery.matches) return 'control';
    return event.clientX < this.viewport.clientWidth / 2 ? 'previous' : 'next';
  }

  updatePointer(event) {
    const zone = this.zone(event);
    if (event.pointerType !== 'mouse' || zone === 'control' || this.closing) {
      this.pointer.classList.remove('visible');
      return;
    }
    const previous = zone === 'previous';
    const edge = zone !== 'close' && (previous ? this.viewport.scrollLeft < 1 :
      this.viewport.scrollLeft >= this.max() - 1);
    this.pointer.textContent = zone === 'close' ? 'CLOSE ×' :
      edge ? (previous ? 'START' : 'END') : previous ? '← PREV' : 'NEXT →';
    this.pointer.dataset.edge = String(edge);
    this.pointer.style.transform = `translate3d(${Math.min(event.clientX + 12, innerWidth - this.pointer.offsetWidth - 4)}px,${Math.min(event.clientY + 12, innerHeight - 23)}px,0)`;
    this.pointer.classList.add('visible');
  }

  click(event) {
    if (this.closing) return;
    const zone = this.zone(event);
    if (zone === 'close') this.close();
    else if (zone === 'previous') this.step(-1);
    else if (zone === 'next') this.step(1);
  }

  keyboard(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.close();
      return;
    }
    if (event.target.closest('.film-video')) return;
    const [previous,next] = verticalGallery.matches ? ['ArrowUp','ArrowDown'] : ['ArrowLeft','ArrowRight'];
    if (event.key !== previous && event.key !== next) return;
    event.preventDefault();
    this.step(event.key === previous ? -1 : 1);
  }

  async close() {
    if (this.closing || !this.dialog.open) return;
    this.closing = true;
    this.dismissGesture?.();
    this.video?.pause();
    if (this.video) music.releaseProject(this.video);
    music.setGallery(false);
    this.stop();
    this.pointer.classList.remove('visible');
    for (const element of [this.dialog, this.viewport, this.title, this.progress]) {
      element.getAnimations().forEach((animation) => animation.cancel());
    }
    const revealContents = this.prepareContents();
    const fade = [{opacity:1},{opacity:0}];
    await Promise.all([
      animate(this.dialog, fade, 330, 370, 'both'),
      animate(this.viewport, [{opacity:1,transform:'scale(1)'},{opacity:0,transform:'scale(.98)'}], 280, 120, 'both'),
      animate(this.progress, fade, 280, 120, 'both'),
      animate(this.title, fade, 280, 120, 'both'),
      animate(this.closeButton, fade, 280, 120, 'both'),
      revealContents
    ]);
    this.dialog.close();
    this.resizeObserver.disconnect();
    this.dialog.remove();
    this.returnToContents();
  }
}

const index = document.createElement('dialog');
index.className = 'project-index';
index.innerHTML = `
  <div class="index-surface">
    <div class="index-page">
      <div class="index-poster">
        <div class="index-piece-target"></div>
        <div class="index-hotspots"></div>
        <button type="button" class="index-back" autofocus>← 返回目录</button>
      </div>
      <section class="index-projects" aria-label="选择作品">
        <div class="index-projects-heading"><h2>选择作品</h2><span></span></div>
      </section>
    </div>
  </div>`;
document.body.append(index);
const indexSurface = index.querySelector('.index-surface');
const indexPage = index.querySelector('.index-page');
const poster = index.querySelector('.index-poster');
const portfolioStage = document.querySelector('.portfolio-stage');
const indexImages = new Map();
const indexBack = index.querySelector('.index-back');
const indexTarget = index.querySelector('.index-piece-target');
const hotspots = index.querySelector('.index-hotspots');
const projectList = index.querySelector('.index-projects');
const projectCount = projectList.querySelector('.index-projects-heading span');
const preloaded = new Set();
const closedEntries = new Set();
let gallery;
let galleryEntry;
let gallerySequence = 0;
let activeCategoryLink;
let openingProject = false;
let openingIndex = false;

function position(node, [x,y,w,h]) {
  Object.assign(node.style, {
    left:`${x/760*100}%`, top:`${y/428*100}%`,
    width:`${w/760*100}%`, height:`${h/428*100}%`
  });
}

function hotspot(name, box, art, kind) {
  const [x,y,w,h] = box;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `index-hotspot index-${kind}`;
  button.setAttribute('aria-label', name);
  position(button, box);
  Object.assign(button.style, {
    backgroundImage:`url("${art}")`,
    backgroundPosition:`${x/(760-w)*100}% ${y/(428-h)*100}%`,
    backgroundSize:`${760/w*100}% ${428/h*100}%`
  });
  hotspots.append(button);
  return button;
}

function preloadProject(project) {
  if (preloaded.has(project.id)) return;
  preloaded.add(project.id);
  for (const asset of project.images.slice(0,2)) {
    const image = new Image();
    image.src = asset.url;
  }
}

function ensureContentsRoute() {
  if (location.hash !== '#contents') history.pushState(null,'','#contents');
}

function openProject(project) {
  if (gallery) return;
  ensureContentsRoute();
  const entryId = `${performance.timeOrigin}-${++gallerySequence}`;
  history.pushState({galleryEntry:entryId},'',`#project/${project.id}`);
  galleryEntry = entryId;
  gallery = new HorizontalProjectGallery(project, () => {
    closedEntries.add(entryId);
    if (index.open) index.close();
    return showPortfolioContents({reveal:true});
  }, () => {
    gallery = null;
    galleryEntry = null;
    if (location.hash === `#project/${project.id}`) {
      if (history.state?.galleryEntry === entryId) history.back();
      else history.replaceState(null,'','#contents');
    }
    document.querySelector('.portfolio-return').focus({preventScroll:true});
  });
  gallery.open();
}

function prepareIndexImage(category) {
  const cached = indexImages.get(category.id);
  if (cached) return cached;
  const image = new Image(1920,1080);
  image.className = 'index-art';
  image.alt = category.title;
  image.src = category.cover;
  const ready = image.decode().then(() => image).catch(() => {
    indexImages.delete(category.id);
    return null;
  });
  indexImages.set(category.id,ready);
  return ready;
}

function preloadIndexImages() {
  if (!['moving','contents'].includes(portfolioStage.dataset.mode)) return;
  for (const category of categories) prepareIndexImage(category);
}
new MutationObserver(preloadIndexImages).observe(portfolioStage, {
  attributes:true, attributeFilter:['data-mode']
});
preloadIndexImages();

function projectEntry(project, box, order) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'index-project';
  button.setAttribute('aria-label', project.indexName);
  const [x,y,,h] = box;
  position(button, [x,y,748-x,h]);
  button.innerHTML = `
    <span class="index-project-copy">
      <span class="index-project-number"></span>
      <strong class="index-project-label"></strong>
      <span class="index-project-category"></span>
      <span class="index-project-detail">查看完整作品</span>
    </span>
    <span class="index-project-arrow" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7M7 7h10v10"/></svg>
    </span>`;
  button.querySelector('.index-project-number').textContent = 'PROJECT ' + String(order + 1).padStart(2,'0');
  button.querySelector('.index-project-label').textContent = project.title;
  const subtitle = project.indexName.startsWith(project.title + '：')
    ? project.indexName.slice(project.title.length + 1) : project.category;
  button.querySelector('.index-project-category').textContent = subtitle;
  button.addEventListener('pointerenter', () => preloadProject(project), {once:true});
  button.addEventListener('focus', () => preloadProject(project), {once:true});
  button.addEventListener('click', async () => {
    if (openingProject || gallery) return;
    openingProject = true;
    preloadProject(project);
    button.classList.add('index-project-pressed');
    await animate(button, [{scale:1},{scale:.985}], 100);
    button.classList.remove('index-project-pressed');
    openingProject = false;
    if (index.open && button.isConnected) openProject(project);
  });
  return button;
}

async function openIndex(category, link) {
  if (openingIndex || index.open || gallery) return;
  openingIndex = true;
  link.setAttribute('aria-busy','true');
  const piece = link.querySelector('img');
  const [art] = await Promise.all([
    prepareIndexImage(category),
    animate(piece, [{transform:'scale(1)'},{transform:'scale(.978)'},{transform:'scale(1)'}], 100, 0, 'none')
  ]);
  if (!art || portfolioStage.dataset.mode !== 'contents' || portfolioStage.closest('[hidden]')) {
    link.removeAttribute('aria-busy');
    openingIndex = false;
    return;
  }
  ensureContentsRoute();
  activeCategoryLink = link;
  index.setAttribute('aria-label', `${category.label}分类索引`);
  index.dataset.category = category.id;
  index.style.setProperty('--index-theme',category.theme);
  indexPage.querySelector('.index-art')?.remove();
  poster.prepend(art);
  hotspots.replaceChildren();
  position(indexTarget, category.piece);
  projectList.querySelectorAll('.index-project').forEach((button)=>button.remove());
  projectCount.textContent = `共${category.projects.length}个项目`;
  projectList.append(...category.projects.map((project,i)=>projectEntry(project,category.entries[i],i)));
  for (const code of category.codes) {
    const button = hotspot(`${code.name}（扫码查看）`,code.box,category.cover,'code');
    button.setAttribute('aria-pressed','false');
    button.addEventListener('click', () => {
      const expand = button.getAttribute('aria-pressed') === 'false';
      hotspots.querySelectorAll('.index-code').forEach((item) => item.setAttribute('aria-pressed','false'));
      button.setAttribute('aria-pressed',String(expand));
    });
  }
  if (category.projects.length === 1) preloadProject(category.projects[0]);
  const from = piece.getBoundingClientRect();
  index.showModal();
  indexSurface.scrollTop = 0;
  openingIndex = false;
  const to = indexTarget.getBoundingClientRect();
  const flight = piece.cloneNode();
  flight.className = 'index-flight';
  Object.assign(flight.style, {left:`${to.left}px`,top:`${to.top}px`,width:`${to.width}px`});
  index.append(flight);
  await Promise.all([
    animate(indexSurface, [{opacity:0},{opacity:1}], 360),
    animate(flight, [
      {transformOrigin:'top left', transform:`translate(${from.left-to.left}px,${from.top-to.top}px) scale(${from.width/to.width})`},
      {transformOrigin:'top left', transform:'none', opacity:0}
    ], 480)
  ]);
  flight.remove();
  link.removeAttribute('aria-busy');
  const cue = 'motion:index:' + category.id;
  if (index.open && index.dataset.category === category.id && !hasSeen(cue)) {
    markSeen(cue);
    const first = projectList.querySelector('.index-project');
    first?.classList.add('index-project-intro');
    first?.addEventListener('animationend', () => first.classList.remove('index-project-intro'), {once:true});
  }
}

for (const category of categories) {
  const link = document.querySelector(`.piece-link[aria-label^="${category.label}"]`);
  link.href = '#contents';
  link.removeAttribute('target');
  link.setAttribute('aria-label',category.label);
  link.addEventListener('pointerenter', () => prepareIndexImage(category));
  link.addEventListener('focus', () => prepareIndexImage(category));
  link.addEventListener('click', (event) => {
    event.preventDefault();
    openIndex(category,link);
  });
}
function dismissOtherCodes(event) {
  const selected = event.target.closest('.index-hotspot,.index-project');
  if (!selected) return;
  for (const code of hotspots.querySelectorAll('.index-code[aria-pressed="true"]')) {
    if (code !== selected) code.setAttribute('aria-pressed','false');
  }
}
indexPage.addEventListener('pointerover', dismissOtherCodes);
indexPage.addEventListener('focusin', dismissOtherCodes);
indexBack.addEventListener('click', () => index.close());
index.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  event.preventDefault();
  event.stopPropagation();
  index.close();
});
index.addEventListener('close', () => {
  if (!gallery) activeCategoryLink?.focus({preventScroll:true});
});

function projectFromRoute() {
  return location.hash.startsWith('#project/') && projects.get(location.hash.slice(9));
}

window.addEventListener('popstate', () => {
  if (gallery && history.state?.galleryEntry !== galleryEntry) {
    if (location.hash !== '#contents') history.replaceState(null,'','#contents');
    gallery.close();
    return;
  }
  if (index.open && location.hash !== '#contents') index.close();
  const project = projectFromRoute();
  if (project && closedEntries.has(history.state?.galleryEntry)) {
    history.replaceState(null,'','#contents');
    showPortfolioContents({focus:true});
  } else if (project && !gallery) {
    history.replaceState(null,'','#contents');
    showPortfolioContents();
    openProject(project);
  } else if (location.hash === '#contents' && !gallery) {
    showPortfolioContents();
  }
});

const initialProject = projectFromRoute();
if (initialProject) {
  history.replaceState(null,'','#contents');
  showPortfolioContents();
  openProject(initialProject);
} else if (location.hash === '#contents') showPortfolioContents();
