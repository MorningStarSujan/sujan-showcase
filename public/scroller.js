// Gentle vertical auto-scroll for the glass lists. It pauses while the visitor is using a list.
(() => {
  const SPEED = 22, IDLE_MS = 4000, END_MS = 2500; // px per second; wait after input; wait at the bottom
  let enabled = true;
  const items = [...document.querySelectorAll('.scroller')].map((box) => {
    const s = { box, inView: false, hovering: false, holdUntil: 0, pos: 0, endAt: 0 };
    const hold = () => { s.holdUntil = performance.now() + IDLE_MS; s.endAt = 0; };
    ['wheel', 'touchstart', 'touchmove', 'touchend', 'pointerdown', 'keydown', 'click'].forEach((ev) => box.addEventListener(ev, hold, { passive: true }));
    box.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') s.hovering = true; });
    box.addEventListener('pointerleave', () => { s.hovering = false; });
    new IntersectionObserver(([e]) => { s.inView = e.isIntersecting; }, { threshold: 0.2 }).observe(box);
    return s;
  });
  let last = 0;
  function tick(now) {
    const dt = last ? Math.min(now - last, 100) : 0;
    last = now;
    for (const s of items) {
      const b = s.box, max = b.scrollHeight - b.clientHeight;
      if (!enabled || calmMotion.matches || !s.inView || max < 2 || s.hovering || b.contains(document.activeElement) || now < s.holdUntil) { s.pos = b.scrollTop; continue; }
      if (s.pos >= max - 1) {
        if (!s.endAt) s.endAt = now + END_MS;
        else if (now > s.endAt) { s.endAt = 0; s.holdUntil = now + 1500; b.scrollTo({ top: 0, behavior: 'smooth' }); }
        continue;
      }
      s.pos = Math.min(s.pos + (SPEED * dt) / 1000, max);
      b.scrollTop = s.pos;
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
  window.scrollers = { setEnabled(v) { enabled = v !== false; } };
})();
