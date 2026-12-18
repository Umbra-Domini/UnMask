(() => {
  // Fade out before leaving to another page on this site
  document.addEventListener('click', (e) => {
    const link = e.target.closest('a[href]');
    if (!link) return;
    if (e.defaultPrevented || e.button !== 0) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (link.target && link.target !== '_self') return;

    const url = new URL(link.href, location.href);
    if (url.origin !== location.origin) return;
    if (url.pathname === location.pathname) return;

    e.preventDefault();
    document.body.classList.add('is-leaving');
    setTimeout(() => { location.href = url.href; }, 200);
  });

  // Back button restores the page from cache, so clear the fade
  window.addEventListener('pageshow', () => document.body.classList.remove('is-leaving'));

  // Show the header's bottom border once the page has scrolled
  const header = document.querySelector('.site-header');
  if (header) {
    const update = () => header.classList.toggle('scrolled', window.scrollY > 4);
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('pageshow', update);
  }

  const year = document.getElementById('year');
  if (year) year.textContent = new Date().getFullYear();

  // Align tool back-link with the 1080px header container
  const backLink = document.querySelector('main.tool > .back-link');
  const mainTool = document.querySelector('main.tool');
  if (backLink && mainTool && mainTool.parentNode) {
    const bar = document.createElement('div');
    bar.className = 'wrap tool-back';
    bar.appendChild(backLink);
    mainTool.parentNode.insertBefore(bar, mainTool);
  }

  // Subtle 3D tilt on live app tiles on index page
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canHover = window.matchMedia && window.matchMedia('(hover: hover)').matches;
  if (!reduceMotion && canHover) {
    document.querySelectorAll('a.card.live').forEach((card) => {
      card.addEventListener('pointermove', (e) => {
        const r = card.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5;
        const y = (e.clientY - r.top) / r.height - 0.5;
        const rx = (-y * 6).toFixed(2);
        const ry = (x * 6).toFixed(2);
        card.style.transition = 'border-color 0.3s ease, background 0.3s ease, transform 0.08s ease-out';
        card.style.transform = `perspective(900px) rotateX(${rx}deg) rotateY(${ry}deg) translateY(-4px)`;
      });
      card.addEventListener('pointerleave', () => {
        card.style.transition = '';
        card.style.transform = '';
      });
    });
  }
})();