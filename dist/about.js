import {profile} from './about-data.js?v=2';
import {contacts, manualContact, writeContact} from './portfolio.js';

const home = document.querySelector('#home');
const scene = document.querySelector('#scene-layer');
const screen = document.querySelector('#screen');
const hotspot = home.querySelector('.about-hotspot');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const paragraphs = (items) => items.map((item) => `<p>${item}</p>`).join('');
const list = (items) => items.map((item) => `<li>${item}</li>`).join('');

class AboutMePanel {
  constructor() {
    const dialog = document.createElement('dialog');
    dialog.className = 'about-overlay';
    dialog.id = 'about-panel';
    dialog.setAttribute('aria-labelledby','about-panel-title');
    dialog.innerHTML = `
      <div class="about-frame">
        <button class="about-close" type="button" aria-label="关闭个人档案" autofocus>关闭 ×</button>
        <div class="about-scroll" tabindex="0" aria-label="个人档案滚动区域">
          <div class="about-board">
            <header class="about-masthead">
              <p>个人设计师档案 <span lang="en">Personal Profile Board</span></p>
              <h1 id="about-panel-title" lang="en">about me</h1>
            </header>
            <div class="about-opening">
              <figure class="about-id">
                <i class="about-strap" aria-hidden="true"></i>
                <span lang="en">DESIGNER ID</span>
                <img src="${profile.portrait}" alt="${profile.name}的个人照片" width="530" height="694" loading="lazy" decoding="async">
                <figcaption><strong>${profile.name}</strong><span lang="en">${profile.role}</span><small lang="en">${profile.classOf}</small></figcaption>
              </figure>
              <article class="about-bio">
                <p lang="en">Hello, I’m</p>
                <h2>${profile.name} <span lang="en">${profile.english}</span></h2>
                <p class="about-role" lang="en">${profile.role}</p>
                <p class="about-specialty">AIGC 创意设计师 / 跨媒介设计师</p>
                ${paragraphs(profile.introduction)}
                <p class="about-fields" lang="en">Branding · IP · UI/UX · Creative Coding</p>
              </article>
              <section class="about-contact about-note">
                <h3><span lang="en">Contact</span> <small>联系方式</small></h3>
                <dl>
                  <div><dt>电话</dt><dd><button type="button" data-copy="phone">${contacts.find(({id}) => id === 'phone').value}</button></dd></div>
                  <div><dt>邮箱</dt><dd><a href="mailto:${contacts.find(({id}) => id === 'email').value}">${contacts.find(({id}) => id === 'email').value} ↗</a></dd></div>
                  <div><dt>微信</dt><dd><button type="button" data-copy="wechat">${contacts.find(({id}) => id === 'wechat').value}</button></dd></div>
                </dl>
                <details class="about-qr"><summary>查看微信二维码</summary><img src="${profile.qr}" alt="原作品集中的微信二维码" loading="lazy" width="349" height="232"></details>
                <div class="about-copy-status" role="status"></div>
              </section>
            </div>
            <section class="about-gaming" aria-labelledby="about-gaming-title">
              <h2 class="about-label" id="about-gaming-title">游戏经历</h2>
              <div class="about-games">
                ${profile.gaming.map(({category,title,details,focus}) => `
                  <article class="about-game">
                    <h3><span>${category}</span>${title}</h3>
                    <ul>${list(details)}</ul>
                    <p><strong>体验侧重：</strong>${focus}</p>
                  </article>`).join('')}
                <section class="about-game about-game-strengths">
                  <h3>个人游戏美术与视觉创作优势</h3>
                  <p>${profile.gamingStrengths}</p>
                </section>
              </div>
            </section>
            <p class="about-ribbon" lang="en">AIGC DESIGNER ☆ CREATIVE DESIGNER ☆ CREATIVE CODING</p>
            <section class="about-philosophy">
              <h2 lang="en">DESIGN WITH AI,<br>CREATE BEYOND AI.</h2>
              <p class="about-belief">以 AI 拓展创意边界，以设计赋予技术价值。</p>
              ${paragraphs(profile.philosophy)}
            </section>
            <div class="about-clipboard">
              <div class="about-credentials">
                <section>
                  <h2 class="about-label"><span lang="en">Education</span> <small>教育背景</small></h2>
                  <p><strong>${profile.education.school}</strong><br>${profile.education.detail}<br>${profile.education.year}</p>
                </section>
                <section>
                  <h2 class="about-label"><span lang="en">Experience</span> <small>实习经历</small></h2>
                  <div class="about-note about-experience">
                    <strong>${profile.experience.company}</strong>
                    <p><time>${profile.experience.dates}</time><br>${profile.experience.detail}</p>
                  </div>
                </section>
                <section>
                  <h2 class="about-label"><span lang="en">Skills</span> <small>设计能力</small></h2>
                  <ul class="about-stickers">${profile.skills.map(([en,zh]) => `<li><span lang="en">${en}</span><small>${zh}</small></li>`).join('')}</ul>
                </section>
                <section>
                  <h2 class="about-label"><span lang="en">Software &amp; AI Tools</span> <small>软件与工具</small></h2>
                  <p class="about-tool-label" lang="en">DESIGN SOFTWARE</p>
                  <ul class="about-tools">${list(profile.software)}</ul>
                  <p class="about-tool-label" lang="en">AI CREATIVE TOOLS</p>
                  <ul class="about-tools">${list(profile.aiTools)}</ul>
                </section>
              </div>
              <section class="about-awards">
                <h2 class="about-label"><span lang="en">Selected Awards</span> <small>代表奖项</small></h2>
                <ul>${profile.awards.map(([name,result]) => `<li class="about-note"><strong>${name}</strong><span>${result}</span></li>`).join('')}</ul>
                <p class="about-award-count">原作品集记录四十余项奖项。</p>
              </section>
            </div>
            <section class="about-ai">
              <h2 lang="en">AI × DESIGN</h2>
              <p><span lang="en">Human Creativity. AI Collaboration.</span><br>设计师主导的人机协同创作。</p>
              <ol class="about-ai-notes">${profile.aiSkills.map(([name,detail]) => `<li class="about-note"><h3 lang="en">${name}</h3><p>${detail}</p></li>`).join('')}</ol>
            </section>
            <section class="about-workflow">
              <h2 lang="en">MY AI CREATIVE WORKFLOW</h2><p>我的 AI 创作方法</p>
              <ol>${profile.workflow.map(([name,detail]) => `<li><strong lang="en">${name}</strong><span>${detail}</span></li>`).join('')}</ol>
            </section>
            <section class="about-workspace">
              <h2 lang="en">Living Workspace</h2>
              <p class="about-role" lang="en">AI-Driven Interactive Portfolio</p>
              ${paragraphs(profile.workspace)}
            </section>
          </div>
        </div>
      </div>`;
    document.body.append(dialog);
    this.dialog = dialog;
    this.scroll = dialog.querySelector('.about-scroll');
    this.closeButton = dialog.querySelector('.about-close');
    this.status = dialog.querySelector('.about-copy-status');
    this.closeButton.addEventListener('click', () => this.close());
    dialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      this.close();
    });
    dialog.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      this.close();
    });
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) {
        const bounds = hotspot.getBoundingClientRect();
        if (this.fromHome && event.clientX >= bounds.left && event.clientX <= bounds.right &&
            event.clientY >= bounds.top && event.clientY <= bounds.bottom) return;
        this.close();
      }
      const contact = contacts.find(({id}) => id === event.target.closest('[data-copy]')?.dataset.copy);
      if (contact) this.copy(contact);
    });
    dialog.addEventListener('wheel', (event) => event.stopPropagation());
    window.addEventListener('hashchange', () => this.close(true));
    window.addEventListener('resize', () => { if (this.dialog.open && this.fromHome) this.positionScene(); });
  }

  positionScene() {
    const center = innerWidth * .216;
    const width = scene.offsetWidth;
    home.style.setProperty('--about-shift', `${center - innerWidth / 2 - width * .12}px`);
  }

  open(entry) {
    if (this.dialog.open || document.querySelector('dialog[open]') ||
        home.hasAttribute('data-music-panel') ||
        (!home.hidden && screen.getAttribute('aria-expanded') === 'true')) return;
    this.entry = entry;
    this.fromHome = !home.hidden;
    if (this.fromHome) {
      this.positionScene();
      home.dataset.about = '';
    }
    this.dialog.toggleAttribute('data-from-home',this.fromHome);
    this.scroll.scrollTop = 0;
    this.status.replaceChildren();
    entry.setAttribute('aria-expanded','true');
    this.dialog.showModal();
    this.closeButton.focus({preventScroll:true});
    requestAnimationFrame(() => {
      if (this.dialog.open && !this.closing) this.dialog.dataset.visible = '';
    });
  }

  async close(immediate = false) {
    if (!this.dialog.open || this.closing) return;
    this.closing = true;
    this.dialog.removeAttribute('data-visible');
    home.removeAttribute('data-about');
    if (!immediate && !reduced.matches) await new Promise(resolve => setTimeout(resolve,720));
    this.dialog.close();
    this.entry.setAttribute('aria-expanded','false');
    if (this.entry.getClientRects().length && !this.entry.closest('[hidden]')) this.entry.focus({preventScroll:true});
    this.closing = false;
  }

  async copy(contact) {
    const copied = await writeContact(contact.value);
    if (!this.dialog.open) return;
    if (copied) this.status.textContent = `✓ ${contact.copied} · Copied`;
    else {
      const input = manualContact(contact.value);
      this.status.replaceChildren('请手动复制 ', input);
      input.focus();
      input.select();
    }
  }
}

const about = new AboutMePanel();
hotspot.setAttribute('aria-controls','about-panel');
hotspot.addEventListener('click',() => about.open(hotspot));
const profilePiece = document.querySelector('[data-about-entry]');
profilePiece.setAttribute('aria-controls','about-panel');
profilePiece.setAttribute('aria-haspopup','dialog');
profilePiece.setAttribute('aria-expanded','false');
profilePiece.addEventListener('click',() => about.open(profilePiece));
