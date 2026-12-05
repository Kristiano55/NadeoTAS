// Falling cherry petals behind the page. Purely decorative: CSS hides them for reduced motion.
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const box = document.querySelector('.petals');
  const n = innerWidth < 640 ? 9 : 18;
  for (let i = 0; i < n; i++) {
    const p = document.createElement('span');
    p.className = 'petal';
    const t = 14 + Math.random() * 14; // seconds to fall
    p.style.cssText = `left:${Math.random() * 100}%;--w:${7 + Math.random() * 7}px;--t:${t}s;--d:${-Math.random() * t}s`;
    box.append(p);
  }
}
