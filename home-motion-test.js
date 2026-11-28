export function mountMotionTest(home, play) {
  const panel = document.createElement('aside');
  panel.setAttribute('aria-label','首页动作测试');
  panel.style.cssText = 'position:fixed;z-index:8;right:16px;bottom:16px;max-width:min(300px,calc(100vw - 56px));padding:12px;background:#fff;color:#222;border:1px solid #bbb;font:13px/1.5 system-ui';
  panel.innerHTML = '<strong>首页动作测试</strong><p>只在本地开发预览中显示</p><button type="button" data-direction="left">肩颈放松 · 左起</button> <button type="button" data-direction="right">肩颈放松 · 右起</button><p>伸懒腰、喝水、摘戴耳机：等待匹配素材</p><output aria-live="polite"></output>';
  const output = panel.querySelector('output');
  panel.addEventListener('click', (event) => {
    const button = event.target.closest('[data-direction]');
    if (!button) return;
    output.value = play(button.dataset.direction) ? '准备播放…' : '当前无法开始。请退出预览、等待当前动作完成，或检查系统低动效设置。';
  });
  const sync = () => {
    panel.hidden = home.hidden;
    const label = {working:'工作中',neckRelaxing:'肩颈放松中',returningToWork:'恢复工作中'};
    output.value = label[home.dataset.motionState] ?? '';
  };
  new MutationObserver(sync).observe(home,{attributes:true,attributeFilter:['hidden','data-motion-state']});
  document.body.append(panel);
  sync();
}
