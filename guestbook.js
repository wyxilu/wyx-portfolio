const guestbookConfig = document.querySelector('meta[name="guestbook-api"]');
const nativeGuestbook = Boolean(document.querySelector('meta[name="guestbook-native"]'));
const guestbookRelay = guestbookConfig?.content === 'same-origin';
const guestbookOrigin = guestbookRelay ? location.origin : guestbookConfig?.content || location.origin;
const guestbookManagement = guestbookRelay ? guestbookConfig.dataset.management : guestbookOrigin;
const guestbookDisabled = guestbookConfig?.content === '';
const guestbookExternal = guestbookOrigin !== location.origin;
const guestbookUnavailable = '公开版尚未接入共享留言服务。';
const colors = {yellow:'黄色',pink:'粉色',blue:'浅蓝色',coral:'珊瑚橙色',green:'浅绿色'};
const home = document.querySelector('#home');
const screen = home.querySelector('#screen');
const hotspot = home.querySelector('.note-hotspot');
const wall = document.querySelector('.note-wall');
const grid = wall.querySelector('.note-grid');
const scroll = wall.querySelector('.note-wall-scroll');
const empty = wall.querySelector('.note-empty');
const more = wall.querySelector('.note-more');
const adminLink = wall.querySelector('.note-admin-link');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const draftKey = 'portfolio-note-draft';
const pendingKey = 'portfolio-note-pending';
const timeFormat = new Intl.DateTimeFormat('zh-CN',{dateStyle:'medium'});
let published = [];
let total = 0;
let next = null;
let busy = false;
let loaded = false;
let pending = restore(pendingKey,[]);
let toastTimer;
let canManage = false;

function restore(key,fallback) {
  try { return JSON.parse(sessionStorage.getItem(key)) ?? fallback; }
  catch { return fallback; }
}

function remember(key,value) {
  try { sessionStorage.setItem(key,JSON.stringify(value)); } catch {}
}

async function request(path, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.method ? 20000 : 15000);
  try {
    const response = await fetch(new URL(path,guestbookOrigin),{
      ...options,
      signal:controller.signal,
      credentials:guestbookExternal ? 'omit' : 'same-origin'
    });
    if (!response.headers.get('content-type')?.includes('application/json')) throw new Error('留言服务暂时不可用。');
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? '留言服务暂时不可用。');
    return data;
  } catch (error) {
    if (controller.signal.aborted) throw new Error('连接留言服务超时，请重试。');
    if (error instanceof TypeError) throw new Error('无法连接留言服务，请检查网络后重试。');
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

function send(path,method,data) {
  return request(path,{method,headers:{'content-type':'application/json'},body:JSON.stringify(data)});
}

function createSubmissionId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes,byte => byte.toString(16).padStart(2,'0')).join('');
  return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-');
}

function noteContent(note,target,showStatus = true) {
  target.dataset.color = Object.prototype.hasOwnProperty.call(colors,note.color) ? note.color : 'yellow';
  const message = document.createElement('span');
  message.className = 'note-message';
  message.textContent = note.message;
  const author = document.createElement('span');
  author.className = 'note-author';
  const date = Date.parse(note.createdAt);
  author.textContent = `— ${note.author}${Number.isFinite(date) ? ' · '+timeFormat.format(date) : ''}`;
  target.replaceChildren(message,author);
  if (showStatus && note.status !== 'published') {
    const mark = document.createElement('span');
    mark.className = 'note-mark';
    mark.textContent = note.status === 'hidden' ? '已隐藏' : '待审核 · 仅你可见';
    target.append(mark);
  }
}

function render(landingId) {
  dismissNoteMenu();
  const notes = [...new Map([...pending,...published].map(note=>[note.id,note])).values()]
    .sort((a,b)=>b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
  let landing;
  grid.replaceChildren();
  for (const note of notes) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'guest-note';
    button.style.setProperty('--tilt',`${Math.max(-3,Math.min(3,Number(note.rotation)||0))}deg`);
    noteContent(note,button);
    let held = false;
    button.addEventListener('click',event => {
      if (held && event.detail !== 0) {
        held = false;
        return;
      }
      open('read',button,note);
    });
    if (canManage) {
      button.classList.add('guest-note--manageable');
      button.title = '长按删除留言';
      let holdTimer;
      let startX, startY;
      const cancelHold = () => clearTimeout(holdTimer);
      button.addEventListener('pointerdown',event => {
        if (!event.isPrimary || event.button !== 0) return;
        held = false;
        [startX,startY] = [event.clientX,event.clientY];
        cancelHold();
        holdTimer = setTimeout(() => {
          if (!button.isConnected || mode !== 'wall' || !dialog.open) return;
          held = true;
          dismissNoteMenu();
          menuNote = note;
          menuAnchor = button;
          noteMenu.hidden = false;
          noteMenu.style.left = `${Math.max(8,Math.min(startX+10,innerWidth-noteMenu.offsetWidth-8))}px`;
          noteMenu.style.top = `${Math.max(8,Math.min(startY+10,innerHeight-noteMenu.offsetHeight-8))}px`;
          noteMenu.focus({preventScroll:true});
        }, 550);
      });
      button.addEventListener('pointermove',event => {
        if (Math.hypot(event.clientX-startX,event.clientY-startY) > 10) cancelHold();
      });
      for (const event of ['pointerup','pointercancel','pointerleave']) {
        button.addEventListener(event,cancelHold);
      }
      button.addEventListener('contextmenu',event => event.preventDefault());
    }
    grid.append(button);
    if (note.id === landingId) landing = button;
  }
  wall.querySelector('.note-count').textContent = loaded ? `${total} ${total === 1 ? 'NOTE' : 'NOTES'}` : '';
  empty.hidden = Boolean(notes.length);
  if (loaded) empty.textContent = '这里还没有留言，来留下第一张便利贴吧。';
  more.hidden = next === null && loaded;
  return landing;
}

let loadingNotes;
async function loadNotes(append = false) {
  if (guestbookDisabled) {
    empty.textContent = guestbookUnavailable;
    more.hidden = true;
    return;
  }
  if (loadingNotes) return loadingNotes;
  loadingNotes = (async () => {
    try {
      const data = await request(`/api/notes?offset=${append ? next ?? 0 : 0}`);
      published = append ? [...published,...data.notes] : data.notes;
      const visible = new Set(published.map(note=>note.id));
      pending = pending.filter(note=>!visible.has(note.id));
      remember(pendingKey,pending);
      loaded = true;
      next = data.next;
      total = data.total;
      more.textContent = '查看更多留言 ↓';
      render();
    } catch {
      empty.textContent = '暂时无法读取留言。';
      more.hidden = false;
      more.textContent = '重试读取';
    } finally { loadingNotes = null; }
  })();
  return loadingNotes;
}
more.addEventListener('click',() => loadNotes(more.textContent !== '重试读取'));
if (!guestbookDisabled && !guestbookExternal && !guestbookRelay) {
  request('/api/notes/admin').then(() => {
    canManage = true;
    adminLink.hidden = false;
    render();
    if (new URLSearchParams(location.search).has('manage-notes')) {
      open('write',hotspot);
      if (dialog.open) showWall();
    }
  }).catch(() => {
    if (nativeGuestbook) {
      adminLink.hidden = false;
      adminLink.textContent = '站长登录 ↗';
    }
  });
} else if (guestbookExternal || guestbookRelay) {
  adminLink.hidden = false;
  adminLink.textContent = '站长管理 ↗';
}
loadNotes();

const dialog = document.createElement('dialog');
dialog.className = 'note-dialog';
dialog.id = 'note-dialog';
dialog.setAttribute('aria-label','便利贴留言');
dialog.innerHTML = `
  <div class="note-sheet" data-color="yellow">
    <button class="note-close" type="button" aria-label="关闭便利贴">×</button>
    <form class="note-editor">
      <header><h2 lang="en">Leave a note.</h2><p>有什么想对我说的？ <small lang="en">A little note, a little connection.</small></p></header>
      <label class="note-message-label"><span>留言</span><textarea name="message" rows="4" placeholder="喜欢我的作品？有什么建议？或者只是想打个招呼，都可以写在这里。&#10;Write something nice..."></textarea></label>
      <output class="note-length" for="note-message">0 / 200</output>
      <label class="note-signature"><span>From / 署名</span><input name="author" placeholder="你的名字"></label>
      <fieldset class="note-colors"><legend>便利贴颜色</legend>
        ${Object.entries(colors).map(([id,label])=>`<label data-color="${id}" title="${label}"><input type="radio" name="color" value="${id}" aria-label="${label}"><span></span></label>`).join('')}
      </fieldset>
      <footer><p>留言及署名将在审核通过后公开展示，请勿填写私人联系方式或敏感信息。</p>
        <button type="submit">贴上留言 <span>↗</span><small lang="en">Stick it!</small></button></footer>
      <button class="note-wall-link" type="button">查看留言墙 ↗</button>
      <p class="note-error" role="alert"></p>
    </form>
    <button class="note-wall-link note-back" type="button" hidden>← 返回留言墙</button>
    <article class="note-reading" hidden></article>
    <section class="note-admin" hidden>
      <h2>管理留言</h2><p class="note-admin-status" role="status"></p><ul></ul>
      <button type="button" class="note-admin-more" hidden>查看更多</button>
    </section>
  </div>`;
dialog.append(wall);
document.body.append(dialog);
const sheet = dialog.querySelector('.note-sheet');
const form = dialog.querySelector('form');
const reading = dialog.querySelector('.note-reading');
const admin = dialog.querySelector('.note-admin');
const editorMessage = form.elements.message;
const editorAuthor = form.elements.author;
const submit = form.querySelector('[type=submit]');
const closeButton = sheet.querySelector('.note-close');
const wallClose = wall.querySelector('.note-wall-close');
const backButton = sheet.querySelector('.note-back');
const toast = wall.querySelector('.note-toast');
editorMessage.id = 'note-message';
const error = form.querySelector('.note-error');
const count = form.querySelector('.note-length');
let entry, entryBounds, mode, transition;
let submission;
let composing = false;
const savedDraft = restore(draftKey,{});
editorMessage.value = savedDraft.message ?? '';
editorAuthor.value = savedDraft.author ?? '';
form.elements.color.value = Object.prototype.hasOwnProperty.call(colors,savedDraft.color) ? savedDraft.color : 'yellow';

function updateDraft() {
  if (composing) return;
  const message = [...editorMessage.value].slice(0,200).join('');
  const author = [...editorAuthor.value].slice(0,20).join('');
  if (editorMessage.value !== message) editorMessage.value = message;
  if (editorAuthor.value !== author) editorAuthor.value = author;
  const color = form.elements.color.value || 'yellow';
  if (mode === 'write') sheet.dataset.color = color;
  count.value = `${[...message].length} / 200`;
  submit.disabled = guestbookDisabled || busy || !message.trim();
  remember(draftKey,{message,author,color});
}
form.addEventListener('compositionstart',() => {composing=true;});
form.addEventListener('compositionend',() => {composing=false;updateDraft();});
form.addEventListener('input',updateDraft);

function ready() {
  return !home.hidden && !home.hasAttribute('data-about') && !home.hasAttribute('data-music-panel') &&
    screen.getAttribute('aria-expanded') !== 'true' && !document.querySelector('dialog[open]');
}

function transform(from,to,turn = 0) {
  const x = from.left + from.width/2 - to.left - to.width/2;
  const y = from.top + from.height/2 - to.top - to.height/2;
  return `translate(${x}px,${y}px) rotate(${turn}deg) scale(${from.width/to.width},${from.height/to.height})`;
}

function showSheet(nextMode,note) {
  mode = nextMode;
  wall.hidden = true;
  sheet.hidden = false;
  form.hidden = mode !== 'write';
  reading.hidden = mode !== 'read';
  admin.hidden = mode !== 'admin';
  backButton.hidden = mode === 'write';
  sheet.dataset.mode = mode;
  error.textContent = '';
  if (mode === 'write') {
    updateDraft();
    if (guestbookDisabled) error.textContent = guestbookUnavailable;
  }
  if (mode === 'read') {
    noteContent(note,reading);
    if (canManage) {
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'note-delete-detail';
      remove.textContent = '删除留言';
      remove.addEventListener('click',() => deleteFromWall(note,remove));
      reading.append(remove);
    }
    sheet.dataset.color = reading.dataset.color;
  }
  if (mode === 'admin') { sheet.dataset.color = 'yellow'; loadAdmin(); }
}

function showWall(focus = true) {
  mode = 'wall';
  sheet.hidden = true;
  wall.hidden = false;
  if (focus) wallClose.focus({preventScroll:true});
}

function open(nextMode,source,note) {
  if (dialog.open && mode === 'wall' && !busy && !dialog.dataset.closing) {
    showSheet(nextMode,note);
    backButton.focus({preventScroll:true});
    return;
  }
  if (!ready()) return;
  entry = source;
  showSheet(nextMode,note);
  const from = source.getBoundingClientRect();
  entryBounds = from;
  home.dataset.note = 'open';
  dialog.showModal();
  closeButton.focus({preventScroll:true});
  requestAnimationFrame(() => { if (dialog.open && !dialog.dataset.closing) dialog.dataset.visible = ''; });
  if (reduced.matches) return;
  const to = sheet.getBoundingClientRect();
  const initial = transform(from,to, mode === 'write' ? -12 : 0);
  transition = sheet.animate([
    {transform:`perspective(900px) ${initial} rotateX(27deg) rotateY(-16deg)`,boxShadow:'0 2px 3px #31272925',offset:0},
    {transform:`perspective(900px) ${initial} rotateX(15deg) rotateY(-8deg) scale(1.22)`,offset:.19},
    {transform:'none',offset:1}
  ],{duration:790,easing:'cubic-bezier(.18,.65,.25,1)'});
}

async function close() {
  if (!dialog.open || busy || dialog.dataset.closing) return;
  dialog.dataset.closing = 'true';
  const panel = mode === 'wall' ? wall : sheet;
  const current = getComputedStyle(panel).transform;
  transition?.cancel();
  home.dataset.note = 'closing';
  delete dialog.dataset.visible;
  if (!reduced.matches && entry?.isConnected) {
    const target = mode === 'write' ? transform(entryBounds,sheet.getBoundingClientRect(),-7) : 'scale(.98)';
    await panel.animate([{transform:current,opacity:1},{transform:target,opacity:0}],
      {duration:mode === 'write' ? 630 : 250,easing:'cubic-bezier(.52,.03,.72,.89)'}).finished.catch(()=>{});
  }
  finishClose();
}

function finishClose() {
  dismissNoteMenu();
  dialog.close();
  wall.hidden = true;
  toast.textContent = '';
  delete dialog.dataset.visible;
  delete dialog.dataset.closing;
  home.removeAttribute('data-note');
  if (!home.hidden && entry?.isConnected) entry.focus({preventScroll:true});
}

const noteMenu = document.createElement('button');
noteMenu.type = 'button';
noteMenu.className = 'note-context-delete';
noteMenu.textContent = '删除留言';
noteMenu.hidden = true;
dialog.append(noteMenu);
let menuNote, menuAnchor;

function dismissNoteMenu(restoreFocus = false) {
  noteMenu.hidden = true;
  if (restoreFocus) menuAnchor?.focus({preventScroll:true});
  menuNote = menuAnchor = undefined;
}

async function deleteFromWall(note, button) {
  button.disabled = true;
  try {
    await send(`/api/notes/admin/${note.id}`,'DELETE',{});
    published = published.filter(item => item.id !== note.id);
    pending = pending.filter(item => item.id !== note.id);
    remember(pendingKey,pending);
    total = Math.max(0,total-1);
    showWall();
    render();
    await loadingNotes;
    await loadNotes();
    toast.textContent = '留言已删除';
  } catch (failure) {
    if (mode !== 'wall') showWall();
    dismissNoteMenu();
    toast.textContent = failure.message || '无法删除留言，请重试。';
  } finally {
    button.disabled = false;
  }
}

noteMenu.addEventListener('click',() => {
  if (menuNote) deleteFromWall(menuNote,noteMenu);
});
dialog.addEventListener('pointerdown',event => {
  if (event.target !== noteMenu && !noteMenu.disabled) dismissNoteMenu();
});
scroll.addEventListener('scroll',() => {
  if (!noteMenu.disabled) dismissNoteMenu();
},{passive:true});

dialog.addEventListener('cancel',(event)=>{event.preventDefault();close();});
dialog.addEventListener('keydown',(event)=>{
  if (event.key === 'Escape' && !event.isComposing && !composing) {
    event.preventDefault();event.stopPropagation();
    if (!noteMenu.hidden) dismissNoteMenu(true);
    else close();
  }
});
dialog.addEventListener('click',(event)=>{if (event.target === dialog) close();});
closeButton.addEventListener('click',close);
wallClose.addEventListener('click',close);
backButton.addEventListener('click',() => showWall());
form.querySelector('.note-wall-link').addEventListener('click',() => {
  showWall();
  loadNotes();
});
hotspot.addEventListener('click',()=>open('write',hotspot));
adminLink.addEventListener('click',() => {
  if (guestbookExternal || guestbookRelay) {
    location.href = new URL('/?manage-notes=1',guestbookManagement);
  } else if (nativeGuestbook && !canManage) {
    location.href = '/api/notes/admin/login';
  } else open('admin',adminLink);
});

async function land(note) {
  const from = sheet.getBoundingClientRect();
  showWall(false);
  if (note.status === 'pending') {
    pending = [note,...pending];
    remember(pendingKey,pending);
  } else { published = [note,...published]; total++; }
  scroll.scrollTop = 0;
  const destination = render(note.id);
  if (destination && !reduced.matches) {
    const flight = document.createElement('div');
    flight.className = 'note-flight';
    noteContent(note,flight);
    const target = destination.getBoundingClientRect();
    flight.style.cssText = `left:${from.left}px;top:${from.top}px;width:${from.width}px;height:${from.height}px;`;
    dialog.append(flight);
    destination.style.visibility = 'hidden';
    const arc = {left:(from.left+target.left)/2,top:(from.top+target.top)/2-66,width:(from.width+target.width)/2,height:(from.height+target.height)/2};
    await flight.animate([
      {transform:'none'},{transform:'scale(.92) rotate(-2deg)',offset:.2},
      {transform:transform(arc,from,-4),offset:.6},{transform:transform(target,from,note.rotation)}
    ],{duration:980,easing:'cubic-bezier(.22,.64,.3,1)'}).finished.catch(()=>{});
    flight.remove();
    destination.style.visibility = '';
  }
  wallClose.focus({preventScroll:true});
  clearTimeout(toastTimer);
  toast.textContent = note.status === 'pending' ? '谢谢你的留言，已提交审核。' : 'Thanks for your note! 谢谢你的留言。';
  toastTimer = setTimeout(()=>{toast.textContent='';},2200);
}

form.addEventListener('submit',async (event)=>{
  event.preventDefault();
  if (guestbookDisabled || busy || composing || !editorMessage.value.trim()) return;
  busy = true;
  submit.disabled = true;
  closeButton.disabled = true;
  form.setAttribute('aria-busy','true');
  submit.firstChild.textContent = '正在保存 ';
  error.textContent = '';
  try {
    const payload = {message:editorMessage.value,author:editorAuthor.value,color:form.elements.color.value};
    const signature = JSON.stringify(payload);
    if (submission?.signature !== signature) submission = {signature,id:createSubmissionId()};
    const {note} = await send('/api/notes','POST',{...payload,submissionId:submission.id});
    submission = null;
    form.reset();
    form.elements.color.value = 'yellow';
    updateDraft();
    await land(note);
    loadNotes();
  } catch (failure) {
    error.textContent = failure.message || '留言未能保存，请重试。';
  } finally {
    busy=false;
    closeButton.disabled=false;
    submit.firstChild.textContent='贴上留言 ';
    form.removeAttribute('aria-busy');
    updateDraft();
  }
});

let adminNext = null;
const adminStatus = admin.querySelector('.note-admin-status');
const adminMore = admin.querySelector('.note-admin-more');
async function loadAdmin(append = false) {
  const list = admin.querySelector('ul');
  try {
    const data = await request(`/api/notes/admin?offset=${append ? adminNext ?? 0 : 0}`);
    if (!append) list.replaceChildren();
    adminNext = data.next;
    adminMore.hidden = adminNext === null;
    adminStatus.textContent = `共 ${data.total} 条留言`;
    for (const note of data.notes) {
      const row = document.createElement('li');
      noteContent(note,row,false);
      const label = document.createElement('small');
      label.textContent = {pending:'待审核',published:'已公开',hidden:'已隐藏'}[note.status];
      row.append(label);
      for (const [action,name] of [['published','公开'],['hidden','隐藏'],['delete','删除']]) {
        if (action === note.status) continue;
        const button = document.createElement('button');
        button.type='button';
        button.textContent=name;
        button.addEventListener('click',async()=>{
          if (action === 'delete' && button.dataset.confirm !== 'true') {
            button.dataset.confirm='true';
            button.textContent='确认删除';
            return;
          }
          button.disabled=true;
          try {
            await send(`/api/notes/admin/${note.id}`,action === 'delete' ? 'DELETE':'PATCH',{status:action});
            await Promise.all([loadAdmin(),loadNotes()]);
          } catch (failure) {
            adminStatus.textContent=failure.message;
            button.disabled=false;
          }
        });
        row.append(button);
      }
      list.append(row);
    }
  } catch (failure) {adminStatus.textContent=failure.message;}
}
adminMore.addEventListener('click',()=>loadAdmin(true));

const tip = document.createElement('div');
tip.className = 'note-tip';
tip.setAttribute('aria-hidden','true');
tip.innerHTML = '想对我说的话 ↗<small lang="en">Leave a note</small>';
home.append(tip);
hotspot.addEventListener('pointermove',(event)=>{
  if (event.pointerType !== 'mouse') return;
  tip.style.left = `${Math.min(event.clientX+13,innerWidth-126)}px`;
  tip.style.top = `${Math.min(event.clientY+13,innerHeight-49)}px`;
  tip.dataset.visible='';
});
hotspot.addEventListener('pointerleave',()=>delete tip.dataset.visible);
hotspot.addEventListener('click',()=>delete tip.dataset.visible);
window.addEventListener('hashchange',()=>{
  if (home.hidden && dialog.open && !busy) close();
  if (!home.hidden && next === null) loadNotes();
});
