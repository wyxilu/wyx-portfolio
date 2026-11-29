import {hintOnce} from './guide-state.js';
const stage = document.querySelector('.portfolio-stage');
const backdrop = stage.querySelector('.portfolio-backdrop');
const title = stage.querySelector('.portfolio-title');
const piecesLayer = stage.querySelector('.puzzle-pieces');
const assembled = stage.querySelector('.puzzle-assembled');
const contactsLayer = stage.querySelector('.portfolio-contacts');
const entry = stage.querySelector('.puzzle-entry');
const enterButton = document.querySelector('.portfolio-enter');
const coverGuide = stage.querySelector('.cover-puzzle-guide');
let dismissCover = () => {};
const contentsGuide = document.querySelector('.portfolio-contents-guide');
let dismissContents = () => {};
const back = stage.querySelector('.portfolio-return');
const feedback = stage.querySelector('.portfolio-feedback');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const touch = matchMedia('(hover: none)');
const asset = (name) => `assets/interactive/${name}.png`;
const ease = 'cubic-bezier(.76,0,.24,1)';
const out = 'cubic-bezier(.22,.61,.36,1)';

// Positions are measured in the PDF's 1200 × 675 reference coordinate space.
export const contacts = [
  { id: 'email', box: [81, 413, 173, 173.6], zoom: 1.5, move: [0, -30],
    value: '74151799a@gmail.com', hint: '点击复制邮箱', english: '', copied: '邮箱已复制' },
  { id: 'phone', box: [906.8, 464.2, 153.9, 61.1], zoom: 1.5, move: [-15, -16],
    value: '15064693541', hint: '点击复制手机号', english: '', copied: '手机号已复制' },
  { id: 'wechat', box: [908, 50, 220, 146.25], zoom: 1.6, move: [-32, 30],
    value: 'wyxcjwddmn23333', hint: '点击查看微信二维码', english: '', copied: '微信号已复制' }
];
const assembledBox = [280, 58, 634, 634 * 717 / 950];
const focusScale = 1.055;
const focusLift = 8;
// Coordinates registered against the original 1592 × 681 scatter and 950 × 717 assembly.
const pieces = [
  { id: 'ip', scattered: [303,59], size: [349,315], fitted: [4,0,1.16], name: 'IP设计', page: 4 },
  { id: 'brand', scattered: [0,287], size: [370,394], fitted: [11,268,1.20], name: '品牌设计', page: 40 },
  { id: 'ui', scattered: [870,16], size: [376,420], fitted: [301,6,1.19], name: 'UI/UX设计', page: 31 },
  { id: 'culture', scattered: [1231,183], size: [361,494], fitted: [550,103,1.18], name: '文创设计', page: 14 },
  { id: 'folder', scattered: [625,387], size: [151,148], fitted: [224,352,1.24] },
  { id: 'profile', scattered: [798,480], size: [208,191], fitted: [405,463,1.14] },
  { id: 'cursor', scattered: [1300,0], size: [142,125], fitted: [680,33,1.13] }
].map((piece) => {
  const [x,y] = piece.scattered;
  const [w,h] = piece.size;
  const [ax,ay,scale] = piece.fitted;
  const unit = assembledBox[2] / 950;
  return {
    ...piece,
    box: [100 + x * .625, 126 + y * .625, w * .625, h * .625],
    near: [assembledBox[0] + ax * unit, assembledBox[1] + ay * unit, scale * unit / .625]
  };
});
const paintOrder = ['brand','culture','profile','cursor','folder','ip','ui'];
const pdf = 'assets/portfolio.pdf';
let mode = 'idle';
let activeContact;
let enterTimer;
let exitTimer;
let noticeTimer;
let titleAnimation;
let holdTouch = false;
let transitionId = 0;
let suppressHoverUntil = 0;

function place(node, [x,y,w]) {
  node.style.left = `${x / 12}%`;
  node.style.top = `${y / 6.75}%`;
  node.style.width = `${w / 12}%`;
}

function setMode(next) {
  mode = next;
  stage.dataset.mode = next;
  const inContents = next === 'contents';
  if (next !== 'idle') dismissCover();
  enterButton.hidden = inContents || next === 'moving';
  if (inContents) dismissContents = hintOnce(contentsGuide,'contents',{duration:4200});
  else dismissContents();
  back.hidden = !inContents && !holdTouch;
  for (const piece of pieces) {
    if (piece.page || piece.id === 'profile') piece.node.tabIndex = inContents ? 0 : -1;
  }
}

function transform(piece, position, extra = 1) {
  const [x,y,w,h] = piece.box;
  if (position === 'scattered') return 'translate(0, 0) scale(1)';
  const [nx,ny,zoom] = piece.near;
  const focused = position === 'focused';
  const scale = (focused ? focusScale : 1) * extra;
  const centerX = assembledBox[0] + assembledBox[2] / 2;
  const centerY = assembledBox[1] + assembledBox[3] / 2;
  const px = centerX + (nx - centerX) * scale;
  const py = centerY + (ny - centerY) * scale - (focused ? focusLift : 0);
  return `translate(${(px-x)/w*100}%,${(py-y)/h*100}%) scale(${zoom*scale})`;
}

function picture(id, alt = '') {
  const image = new Image();
  image.loading = 'lazy';
  image.decoding = 'async';
  image.src = asset(id);
  image.alt = alt;
  return image;
}

place(assembled, assembledBox);
assembled.style.setProperty('--focus-scale', focusScale);
assembled.style.setProperty('--focus-lift', `${focusLift / assembledBox[3] * 100}%`);

for (const id of paintOrder) {
  const piece = pieces.find((item) => item.id === id);
  const profile = id === 'profile';
  const node = document.createElement(piece.page ? 'a' : profile ? 'button' : 'div');
  node.className = piece.page || profile ? 'piece piece-link' : 'piece';
  if (profile) {
    node.type = 'button';
    node.dataset.aboutEntry = '';
    node.tabIndex = -1;
    node.setAttribute('aria-label','关于我');
  }
  if (piece.page) {
    node.href = `${pdf}#page=${piece.page}`;
    node.target = '_blank';
    node.rel = 'noopener';
    node.tabIndex = -1;
    node.setAttribute('aria-label', `${piece.name}，PDF 第 ${piece.page} 页`);
  }
  node.append(picture(id));
  place(node, piece.box);
  piece.node = node;
  node.style.transform = transform(piece,'assembled');
  piecesLayer.append(node);
}

function defaultCaption(contact) {
  contact.caption.replaceChildren();
  const label = document.createElement('span');
  label.textContent = contact.hint;
  contact.caption.append(label);
  const detail = document.createElement('small');
  detail.textContent = contact.id === 'wechat' ? contact.value : contact.english;
  contact.caption.append(detail);
  if (contact.id === 'email') {
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.textContent = '复制邮箱';
    copy.addEventListener('click', () => copyContact(contact));
    contact.caption.append(copy);
  }
}

function restore() {
  clearTimeout(enterTimer);
  clearTimeout(exitTimer);
  clearTimeout(noticeTimer);
  if (mode === 'moving' || mode === 'contents') return;
  clearTimeout(exitTimer);
  const fromPuzzle = mode === 'puzzle';
  if (activeContact) {
    activeContact.group.classList.remove('is-active');
    activeContact.caption.hidden = true;
    activeContact = undefined;
  }
  holdTouch = false;
  setMode('idle');
  if (fromPuzzle) {
    animateTitle(false);
    for (const piece of pieces) piece.node.style.transform = transform(piece, 'assembled');
  }
}

function showContact(contact) {
  if (mode === 'moving' || mode === 'contents' || activeContact === contact) return;
  clearTimeout(exitTimer);
  const fromPuzzle = mode === 'puzzle';
  if (activeContact) {
    activeContact.group.classList.remove('is-active');
    activeContact.caption.hidden = true;
  }
  if (fromPuzzle) {
    titleAnimation?.cancel();
    title.style.opacity = '0';
  }
  clearTimeout(noticeTimer);
  activeContact = contact;
  defaultCaption(contact);
  contact.group.classList.add('is-active');
  contact.caption.hidden = false;
  backdrop.style.backgroundImage = `url(${asset(`without-${contact.id}`)})`;
  setMode('contact');
}

function schedule(action, delay) {
  clearTimeout(enterTimer);
  clearTimeout(exitTimer);
  enterTimer = setTimeout(action, delay);
}

function scheduleExit() {
  clearTimeout(enterTimer);
  clearTimeout(exitTimer);
  if (!holdTouch) exitTimer = setTimeout(() => { if (!holdTouch) restore(); }, 140);
}

export async function writeContact(value) {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    return false;
  }
}

export function manualContact(value) {
  const input = document.createElement('input');
  input.value = value;
  input.readOnly = true;
  input.setAttribute('aria-label','手动复制联系方式');
  return input;
}

async function copyContact(contact) {
  clearTimeout(noticeTimer);
  const copied = await writeContact(contact.value);
  if (activeContact !== contact) return;
  contact.caption.replaceChildren();
  if (copied) {
    const message = `✓ ${contact.copied} / Copied!`;
    contact.caption.textContent = message;
    feedback.textContent = message;
    if (!reducedMotion.matches) {
      contact.image.animate([{scale:.96},{scale:1}], {duration:180,easing:out});
    }
    noticeTimer = setTimeout(() => {
      feedback.textContent = '';
      if (activeContact === contact) defaultCaption(contact);
    }, 1800);
  } else {
    const input = manualContact(contact.value);
    contact.caption.append('无法自动复制，请手动复制 ', input);
    feedback.textContent = '无法自动复制，请手动复制。';
    input.focus();
    input.select();
  }
}

for (const contact of contacts) {
  const group = document.createElement('div');
  group.className = 'contact-group';
  group.dataset.contact = contact.id;
  place(group, contact.box);
  group.style.setProperty('--zoom', contact.zoom);
  group.style.setProperty('--dx', `${contact.move[0]/contact.box[2]*100}%`);
  group.style.setProperty('--dy', `${contact.move[1]/contact.box[3]*100}%`);
  group.style.setProperty('--caption-top', contact.id === 'wechat' ? '150%' : '104%');
  const button = document.createElement('button');
  button.type = 'button';
  button.setAttribute('aria-label', `${contact.hint}，${contact.value}`);
  const image = picture(contact.id);
  button.append(image);
  const caption = document.createElement('div');
  caption.className = 'contact-caption';
  caption.hidden = true;
  const label = document.createElement('span');
  label.className = 'cover-contact-label';
  label.textContent = contact.hint;
  group.append(button,caption,label);
  contactsLayer.append(group);
  Object.assign(contact, {group,caption,image,button});
  group.addEventListener('pointerenter', (event) => {
    if (event.pointerType === 'mouse' && performance.now() >= suppressHoverUntil) schedule(() => showContact(contact), 100);
  });
  group.addEventListener('pointerleave', (event) => {
    if (event.pointerType === 'mouse') scheduleExit();
  });
  group.addEventListener('focusin', () => {
    if (group.matches(':focus-visible, :has(:focus-visible)')) showContact(contact);
  });
  group.addEventListener('focusout', (event) => {
    if (!group.contains(event.relatedTarget)) scheduleExit();
  });
  button.addEventListener('click', () => {
    const wasActive = activeContact === contact;
    if (touch.matches) holdTouch = true;
    showContact(contact);
    setMode('contact');
    if (contact.id === 'wechat' && !wasActive) return;
    copyContact(contact);
  });
}

function animateTitle(leavingCover) {
  titleAnimation?.cancel();
  const normal = {opacity:1,transform:'translateY(0) scale(1)'};
  const gone = {opacity:0,transform:'translateY(-12px) scale(1.08)'};
  title.style.opacity = '0';
  if (reducedMotion.matches) return;
  titleAnimation = title.animate(leavingCover ? [normal,gone] : [gone,normal,gone], {
    duration: leavingCover ? 300 : 260, easing: out
  });
}

function showPuzzle() {
  if (mode === 'moving' || mode === 'contents' || mode === 'puzzle') return;
  clearTimeout(exitTimer);
  if (activeContact) {
    activeContact.group.classList.remove('is-active');
    activeContact.caption.hidden = true;
    activeContact = undefined;
  }
  backdrop.style.backgroundImage = `url(${asset('surround')})`;
  setMode('puzzle');
  animateTitle(true);
  for (const piece of pieces) piece.node.style.transform = transform(piece,'focused');
}

async function movePieces(toContents) {
  const run = ++transitionId;
  clearTimeout(enterTimer);
  clearTimeout(exitTimer);
  holdTouch = false;
  if (toContents) showPuzzle();
  titleAnimation?.cancel();
  const previewTransform = getComputedStyle(assembled).transform;
  setMode('moving');
  const ordering = toContents ? pieces : [...pieces].reverse();
  const duration = toContents ? 870 : 650;
  const stagger = toContents ? 32 : 24;
  const animations = ordering.map((piece,i) => {
    const source = transform(piece,toContents ? 'focused' : 'scattered');
    const target = transform(piece,toContents ? 'scattered' : 'assembled');
    piece.node.getAnimations().forEach((animation) => animation.cancel());
    piece.node.style.transform = target;
    if (reducedMotion.matches) return Promise.resolve();
    return piece.node.animate([
      { transform:source }, { transform:target }
    ], {duration, delay:toContents ? 80+i*stagger : i*stagger, fill:'backwards', easing:ease})
      .finished.catch(() => {});
  });
  if (!reducedMotion.matches) {
    const blend = toContents
      ? [{opacity:1,transform:previewTransform},{opacity:0}]
      : [{opacity:0},{opacity:1}];
    const handoff = assembled.animate(blend,{
      duration:toContents ? 180 : 190,
      delay:toContents ? 65 : duration + (ordering.length - 1)*stagger - 155,
      fill:'both',
      easing:out
    });
    const piecesBlend = piecesLayer.animate(toContents ? [{opacity:0},{opacity:1}] : [{opacity:1},{opacity:0}], {
      duration:toContents ? 160 : 145,
      delay:toContents ? 70 : duration + (ordering.length - 1)*stagger - 110,
      fill:'both'
    });
    animations.push(handoff.finished.catch(() => {}), piecesBlend.finished.catch(() => {}));
    await Promise.all(animations);
    handoff.cancel();
    piecesBlend.cancel();
  }
  if (run !== transitionId) return;
  suppressHoverUntil = performance.now() + 240;
  setMode(toContents ? 'contents' : 'idle');
  if (!toContents && location.hash === '#contents') history.replaceState(null,'','#work');
  (toContents ? back : entry).focus({preventScroll:true});
}

entry.addEventListener('pointerenter', (event) => {
  if (event.pointerType === 'mouse' && performance.now() >= suppressHoverUntil) schedule(showPuzzle,120);
});
entry.addEventListener('pointerleave', (event) => {
  if (event.pointerType === 'mouse') scheduleExit();
});
entry.addEventListener('focus', () => {
  if (entry.matches(':focus-visible') && mode === 'contact') restore();
});
function enterContents() {
  if (mode === 'moving' || mode === 'contents') return;
  movePieces(true);
}
entry.addEventListener('click', enterContents);
enterButton.addEventListener('click', enterContents);
piecesLayer.addEventListener('click', () => dismissContents());
document.addEventListener('click', event => {
  if (!event.target.closest('.contact-group,.puzzle-entry,.portfolio-enter')) dismissCover();
  if (!stage.contains(event.target) && !enterButton.contains(event.target)) dismissContents();
});
back.addEventListener('click', () => {
  if (mode === 'contents') movePieces(false);
  else restore();
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !document.querySelector('#work').hidden) {
    if (mode === 'contents') movePieces(false);
    else {
      const previous = activeContact;
      restore();
      if (previous?.group.contains(document.activeElement)) entry.focus({preventScroll:true});
    }
  }
});
new MutationObserver(() => {
  if (!document.querySelector('#work').hidden) {
    if (mode === 'idle' && !location.hash.startsWith('#project/')) dismissCover = hintOnce(coverGuide,'cover',{duration:3500});
    return;
  }
  dismissCover();
  transitionId++;
  if (mode === 'moving' || mode === 'contents') setMode('idle');
  restore();
  for (const piece of pieces) {
    piece.node.getAnimations().forEach((animation) => animation.cancel());
    piece.node.style.transform = transform(piece,'assembled');
  }
}).observe(document.querySelector('#work'), {attributes:true, attributeFilter:['hidden']});

export function showPortfolioContents({reveal = false, focus = false} = {}) {
  transitionId++;
  clearTimeout(enterTimer);
  clearTimeout(exitTimer);
  holdTouch = false;
  if (mode !== 'contents') restore();
  titleAnimation?.cancel();
  title.style.opacity = '0';
  setMode('contents');
  for (const piece of pieces) {
    piece.node.getAnimations().forEach((animation) => animation.cancel());
    piece.node.style.transform = transform(piece,'scattered');
  }
  const animations = [];
  if (reveal && !reducedMotion.matches) {
    for (const [index,piece] of pieces.entries()) {
      animations.push(piece.node.animate([
        {opacity:0,transform:'translateY(10px) scale(.98)'}, {opacity:1,transform:'none'}
      ], {duration:260, delay:480 + index*30, easing:out, fill:'backwards'}).finished.catch(() => {}));
    }
    stage.querySelector('.contents-heading').animate([
      {opacity:0,transform:'translateY(10px)'},{opacity:1,transform:'none'}
    ], {duration:270,delay:390,easing:out,fill:'backwards'});
    stage.querySelector('.portfolio-bands').animate([{opacity:0},{opacity:1}],
      {duration:270,delay:370,easing:out,fill:'backwards'});
  }
  if (focus) back.focus({preventScroll:true});
  return Promise.all(animations);
}
