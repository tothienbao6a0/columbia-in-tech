/** Fade-up on first scroll into view. CSS no-ops this under reduced motion. */
export function initReveal(root: ParentNode = document): () => void {
  const els = Array.from(root.querySelectorAll<HTMLElement>('[data-reveal]'));
  if (!('IntersectionObserver' in window)) {
    els.forEach((el) => el.classList.add('is-in'));
    document.documentElement.classList.add('reveal-ready');
    return () => {};
  }
  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('is-in');
        io.unobserve(entry.target);
      }
    },
    { rootMargin: '0px 0px -8% 0px', threshold: 0.05 },
  );
  // Above-the-fold content must not wait on the observer's first callback.
  const fold = window.innerHeight;
  els.forEach((el) => {
    if (el.getBoundingClientRect().top < fold) el.classList.add('is-in');
    else io.observe(el);
  });
  // Last, so above-the-fold elements already hold .is-in when the CSS
  // failsafe stops applying.
  document.documentElement.classList.add('reveal-ready');
  return () => io.disconnect();
}
