import {contacts, manualContact, writeContact} from './portfolio.js';
import {profile} from './about-data.js';

const home = document.querySelector('#home');
const intro = home.querySelector('.home-intro');
const bar = home.querySelector('.home-contacts');
const screen = home.querySelector('#screen');
const status = bar.querySelector('.home-contact-status');
const card = bar.querySelector('.home-contact-qr');
const qr = bar.querySelector('[data-contact="qr"]');
const mail = contacts.find(({id})=>id==='email');
bar.querySelector('[data-contact="email"]').href = `mailto:${mail.value}`;
card.querySelector('img').src = profile.qr;

let timer;
let copyAttempt = 0;
function clearFeedback() {
  copyAttempt++;
  clearTimeout(timer);
  status.replaceChildren();
  delete status.dataset.success;
  for (const button of bar.querySelectorAll('[data-copied]')) button.removeAttribute('data-copied');
}

function setQr(open,focus = false) {
  qr.setAttribute('aria-expanded',String(open));
  card.inert = !open;
  if (focus) qr.focus({preventScroll:true});
}

for (const id of ['phone','wechat']) {
  const contact = contacts.find(item=>item.id===id);
  const button = bar.querySelector(`[data-contact="${id}"]`);
  button.addEventListener('click',async ()=>{
    setQr(false);
    clearFeedback();
    const attempt = copyAttempt;
    const copied = await writeContact(contact.value);
    if (attempt !== copyAttempt) return;
    if (copied) {
      button.dataset.copied='';
      status.style.setProperty('--contact-feedback-x',`${button.offsetLeft+button.offsetWidth/2}px`);
      status.dataset.success='';
      status.textContent=contact.copied;
      timer=setTimeout(clearFeedback,1500);
    } else {
      const input = manualContact(contact.value);
      status.append('复制失败，请手动复制。',input);
      input.focus();
      input.select();
    }
  });
  // The selectable value is useful when a mobile browser offers touch selection.
  button.addEventListener('contextmenu',event=>{
    event.preventDefault();
    setQr(false);
    clearFeedback();
    const input=manualContact(contact.value);
    status.append('长按号码或微信号即可复制。',input);
    input.focus();
    input.select();
  });
}

qr.addEventListener('click',()=>{
  clearFeedback();
  setQr(qr.getAttribute('aria-expanded')!=='true');
});
document.addEventListener('click',event=>{
  if (!bar.contains(event.target)) { setQr(false); clearFeedback(); }
},true);
document.addEventListener('keydown',event=>{
  if (event.key==='Escape' && qr.getAttribute('aria-expanded')==='true') {
    event.preventDefault();
    setQr(false,true);
  }
});
const observer = new MutationObserver(()=>{
  if (home.hidden || ['data-about','data-note','data-lab','data-music-panel'].some(name=>home.hasAttribute(name)) ||
      screen.getAttribute('aria-expanded')==='true') { setQr(false); clearFeedback(); }
});
observer.observe(home,{attributes:true,attributeFilter:['hidden','data-about','data-note','data-lab','data-music-panel']});
observer.observe(screen,{attributes:true,attributeFilter:['aria-expanded']});

function place() {
  const bounds = intro.getBoundingClientRect();
  bar.style.setProperty('--contact-intro-top',`${bounds.top}px`);
  bar.style.setProperty('--contact-mobile-top',`${Math.ceil(bounds.bottom)+9}px`);
}
new ResizeObserver(place).observe(intro);
window.addEventListener('resize',place);
