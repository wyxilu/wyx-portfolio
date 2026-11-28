export function mountMusicDebug(music, flow, albums) {
  const panel = document.createElement('details');
  panel.style.cssText = 'position:fixed;z-index:12;bottom:14px;left:14px;max-width:min(370px,calc(100vw - 28px));padding:12px;background:#202024;color:white;border:1px solid #bbb;border-radius:7px;font:12px/1.5 system-ui';
  panel.innerHTML = '<summary>Music Debug Panel</summary><div></div><output style="display:block;white-space:pre-line;margin-top:8px"></output>';
  const actions = [
    ['打开专辑', () => music.openMusicMenu()],
    ['展开歌单', async () => { if (await music.openMusicMenu()) flow.setPanel(true); }],
    ['播放试播曲 / 显示迷你播放器', () => music.selectTrack(albums[flow.index].tracks[0])],
    ['暂停', () => music.pause()],
    ['模拟佩戴', () => music.setHeadphones(true)],
    ['模拟摘下', () => music.setHeadphones(false)],
    ['返回首页', async () => {
      await flow.close();
      if (document.querySelector('#home').hidden) document.querySelector('#work .back').click();
    }]
  ];
  for (const [label,run] of actions) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = label;
    btn.style.cssText = 'margin:4px;padding:5px 7px';
    btn.addEventListener('click',run);
    panel.querySelector('div').append(btn);
  }
  panel.addEventListener('click',event=>event.stopPropagation());
  panel.addEventListener('pointerdown',event=>event.stopPropagation());
  const output = panel.querySelector('output');
  const refresh = () => {
    if (!panel.open) return;
    const {headphonesOn,isPlaying,currentTime,currentTrack,characterAction} = music.getState();
    const idle = document.querySelector('#home').dataset.motionState ?? 'working';
    output.value = `耳机：${headphonesOn ? '佩戴' : '未佩戴'}\n人物：${characterAction ?? idle}\n${isPlaying ? 'Playing' : 'Paused'} · ${currentTime.toFixed(2)} 秒\n${currentTrack?.title ?? '未选歌'}`;
  };
  new MutationObserver(() => {
    (flow.dialog.open ? flow.dialog : document.body).append(panel);
    refresh();
  }).observe(flow.dialog,{attributes:true,attributeFilter:['open']});
  document.body.append(panel);
  setInterval(refresh,200);
}
