(() => {
  const banner = document.querySelector('[data-home-academy-entry]');
  const link = banner?.querySelector('[data-home-academy-link]');
  const close = banner?.querySelector('[data-home-academy-close]');
  if (!link || !close || !('IntersectionObserver' in window)) return;

  const key = 'brainilab:academy-digital-skills-welcome:v1';
  try {
    if (sessionStorage.getItem(key)) return;
  } catch {
    return;
  }

  function dismiss() {
    if (document.activeElement === close) link.focus({preventScroll: true});
    close.hidden = true;
    banner.removeAttribute('data-announced');
  }

  let visible = false;
  function show() {
    if (!visible || document.visibilityState !== 'visible') return;
    if (getComputedStyle(banner).visibility !== 'visible') return;
    banner.setAttribute('data-announced', '');
    close.hidden = false;
    try {
      sessionStorage.setItem(key, '1');
    } catch {
      dismiss();
    }
    observer.disconnect();
    document.removeEventListener('visibilitychange', show);
  }

  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.intersectionRatio >= 1;
    show();
  }, {threshold: 1, rootMargin: '-70px 0px -80px'});

  close.addEventListener('click', dismiss);
  banner.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || close.hidden) return;
    event.preventDefault();
    dismiss();
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) dismiss();
  });
  document.addEventListener('visibilitychange', show);
  observer.observe(banner);
})();
