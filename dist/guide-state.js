const seen = new Set();
export function hasSeen(id) {
  if (seen.has(id)) return true;
  try { return localStorage.getItem('portfolio-guide:'+id) === '1'; } catch { return false; }
}
export function markSeen(id) {
  seen.add(id);
  try { localStorage.setItem('portfolio-guide:'+id,'1'); } catch {}
}
export function hintOnce(node,id,{duration=2700,text,interactive}={}) {
  if (hasSeen(id)) return () => {};
  markSeen(id);
  if (text) node.textContent = text();
  node.hidden = false;
  let finished = false;
  const dismiss = () => {
    finished = true;
    clearTimeout(timer);
    node.classList.remove('guide-visible');
    interactive?.removeEventListener('scroll',dismiss);
  };
  const timer = setTimeout(dismiss,duration);
  requestAnimationFrame(()=> { if (node.isConnected && !node.hidden && !finished) node.classList.add('guide-visible'); });
  interactive?.addEventListener('scroll',dismiss,{once:true,passive:true});
  node.addEventListener('transitionend', () => {
    if (finished) node.hidden = true;
  });
  return () => { finished = true; dismiss(); node.hidden = true; };
}
