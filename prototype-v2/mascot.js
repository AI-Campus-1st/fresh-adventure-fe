/* fresh-adventure prototype v2 — 땅굴 탐험대 mascot (DESIGN.md §6.1, v0.6).
   Glossy-clay mole drawn in SVG (no images). Generated from the approved sample
   (2026-12-10); edit the shapes there, not by hand here.
   FAMascot.mole(size, mood)  — 'happy' (default) or 'sad' (🥺, no mouth)
   FAMascot.dig(n, startMs, durMs) — straight-tunnel loader; the mole eats one gem per step
   FAMascot.empty()           — empty/locked scene: tunnel with empty gem slots, mole peeking from a hole */
(function () {
  'use strict';
  const DEFS = "<radialGradient id=\"fa-fur\" cx=\"36%\" cy=\"26%\" r=\"80%\"><stop offset=\"0\" stop-color=\"#bdb3ae\"/><stop offset=\".35\" stop-color=\"#877a75\"/><stop offset=\".75\" stop-color=\"#564b48\"/><stop offset=\"1\" stop-color=\"#38302e\"/></radialGradient>\n<radialGradient id=\"fa-belly\" cx=\"42%\" cy=\"28%\" r=\"75%\"><stop offset=\"0\" stop-color=\"#f6f4f3\"/><stop offset=\".6\" stop-color=\"#dfd9d5\"/><stop offset=\"1\" stop-color=\"#bfb4ae\"/></radialGradient>\n<radialGradient id=\"fa-pink\" cx=\"36%\" cy=\"26%\" r=\"80%\"><stop offset=\"0\" stop-color=\"#fde6ee\"/><stop offset=\".55\" stop-color=\"#ecb2c4\"/><stop offset=\"1\" stop-color=\"#d08aa2\"/></radialGradient>\n<radialGradient id=\"fa-nose\" cx=\"34%\" cy=\"26%\" r=\"80%\"><stop offset=\"0\" stop-color=\"#ffc9d2\"/><stop offset=\".6\" stop-color=\"#ef8b9d\"/><stop offset=\"1\" stop-color=\"#cf6278\"/></radialGradient>\n<radialGradient id=\"fa-lime\" cx=\"34%\" cy=\"22%\" r=\"85%\"><stop offset=\"0\" stop-color=\"#eff9ec\"/><stop offset=\".45\" stop-color=\"#c2e5b8\"/><stop offset=\"1\" stop-color=\"#76b26c\"/></radialGradient>\n<radialGradient id=\"fa-lamp\" cx=\"40%\" cy=\"35%\" r=\"65%\"><stop offset=\"0\" stop-color=\"#fffef6\"/><stop offset=\".6\" stop-color=\"#f2e9b6\"/><stop offset=\"1\" stop-color=\"#d3c47c\"/></radialGradient>\n<radialGradient id=\"fa-blush\"><stop offset=\"0\" stop-color=\"#c94a58\" stop-opacity=\".42\"/><stop offset=\".6\" stop-color=\"#c94a58\" stop-opacity=\".16\"/><stop offset=\"1\" stop-color=\"#c94a58\" stop-opacity=\"0\"/></radialGradient>\n<linearGradient id=\"fa-rim\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop offset=\".55\" stop-color=\"#ffe9d8\" stop-opacity=\"0\"/><stop offset=\"1\" stop-color=\"#ffe9d8\" stop-opacity=\".25\"/></linearGradient>\n<linearGradient id=\"fa-hl\" x1=\".08\" y1=\".08\" x2=\".92\" y2=\".92\"><stop offset=\"0\" stop-color=\"#fff\" stop-opacity=\".78\"/><stop offset=\".4\" stop-color=\"#fff\" stop-opacity=\".38\"/><stop offset=\"1\" stop-color=\"#fff\" stop-opacity=\"0\"/></linearGradient>\n<linearGradient id=\"fa-hle\" x1=\".15\" y1=\".15\" x2=\".95\" y2=\".95\"><stop offset=\"0\" stop-color=\"#fff\" stop-opacity=\".95\"/><stop offset=\".55\" stop-color=\"#fff\" stop-opacity=\".82\"/><stop offset=\"1\" stop-color=\"#fff\" stop-opacity=\".38\"/></linearGradient>\n<linearGradient id=\"fa-tunG\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#998577\"/><stop offset=\"1\" stop-color=\"#b09d90\"/></linearGradient>\n<symbol id=\"fa-moleBody\" viewBox=\"0 0 200 200\">\n<ellipse cx=\"100\" cy=\"184\" rx=\"56\" ry=\"8\" fill=\"#38302e\" opacity=\".16\"/>\n<path d=\"M40 128c0-44 26-76 60-76s60 32 60 76c0 34-26 52-60 52s-60-18-60-52z\" fill=\"url(#fa-fur)\"/>\n<path d=\"M40 128c0-44 26-76 60-76s60 32 60 76c0 34-26 52-60 52s-60-18-60-52z\" fill=\"url(#fa-rim)\"/>\n<clipPath id=\"fa-bodyClip\"><path d=\"M40 128c0-44 26-76 60-76s60 32 60 76c0 34-26 52-60 52s-60-18-60-52z\"/></clipPath><ellipse cx=\"100\" cy=\"146\" rx=\"44\" ry=\"28\" fill=\"url(#fa-belly)\" clip-path=\"url(#fa-bodyClip)\"/>\n\n<ellipse cx=\"100\" cy=\"112\" rx=\"24\" ry=\"17\" fill=\"url(#fa-pink)\"/>\n<path d=\"M80 110c1-7 7-12 15-13c-6 3-10 7-12 13z\" fill=\"url(#fa-hl)\" opacity=\".8\"/>\n\n<ellipse cx=\"100\" cy=\"102.5\" rx=\"8.8\" ry=\"6.4\" fill=\"url(#fa-nose)\"/><path d=\"M93.4 101.8c.4-2.4 2.4-4 5.2-4.4c-2 1.2-3.2 2.8-3.6 4.4z\" fill=\"url(#fa-hl)\"/>\n<path d=\"M76 110l-15-3M76 116l-16 1M124 110l15-3M124 116l16 1\" stroke=\"#38302e\" stroke-width=\"1.6\" stroke-linecap=\"round\" opacity=\".4\"/>\n<g fill=\"url(#fa-pink)\"><ellipse cx=\"70\" cy=\"166\" rx=\"19\" ry=\"12\"/><ellipse cx=\"130\" cy=\"166\" rx=\"19\" ry=\"12\"/></g>\n\n<path d=\"M56 162c2-4 6-6 11-6c-4 1.5-6.5 3.5-8 6z\" fill=\"url(#fa-hl)\" opacity=\".8\"/><path d=\"M116 162c2-4 6-6 11-6c-4 1.5-6.5 3.5-8 6z\" fill=\"url(#fa-hl)\" opacity=\".8\"/>\n<path d=\"M58 166v7M66 168v8M74 168v8M126 168v8M134 168v8M142 166v7\" stroke=\"#ba7a91\" stroke-width=\"2.2\" stroke-linecap=\"round\"/>\n</symbol>\n<symbol id=\"fa-eyes\" viewBox=\"0 0 200 200\">\n<circle cx=\"79\" cy=\"90.5\" r=\"7.3\" fill=\"#2b2220\"/><circle cx=\"121\" cy=\"90.5\" r=\"7.3\" fill=\"#2b2220\"/>\n<ellipse cx=\"76.9\" cy=\"88.3\" rx=\"3.4\" ry=\"2.8\" fill=\"url(#fa-hle)\" transform=\"rotate(-25 76.9 88.3)\"/><ellipse cx=\"118.9\" cy=\"88.3\" rx=\"3.4\" ry=\"2.8\" fill=\"url(#fa-hle)\" transform=\"rotate(-25 118.9 88.3)\"/>\n</symbol>\n<symbol id=\"fa-cheeks\" viewBox=\"0 0 200 200\">\n<ellipse cx=\"72\" cy=\"102\" rx=\"10.5\" ry=\"5.8\" fill=\"url(#fa-blush)\"/><ellipse cx=\"128\" cy=\"102\" rx=\"10.5\" ry=\"5.8\" fill=\"url(#fa-blush)\"/>\n</symbol>\n<symbol id=\"fa-helmet\" viewBox=\"0 0 200 200\">\n<path d=\"M52 84c4-30 24-46 48-46s44 16 48 46c-30-8-66-8-96 0z\" fill=\"url(#fa-lime)\"/>\n<path d=\"M58 80c1-20 15-35 36-39c-14 8-24 22-28 38z\" fill=\"url(#fa-hl)\"/>\n<path d=\"M46 86c34-10 74-10 108 0\" stroke=\"#6ca462\" stroke-width=\"6\" stroke-linecap=\"round\" fill=\"none\"/>\n<circle cx=\"100\" cy=\"56\" r=\"11\" fill=\"url(#fa-lamp)\" stroke=\"#cfc07a\" stroke-width=\"2\"/><path d=\"M92.5 57c0-4 2.5-7 6.5-8c-2.5 2-3.5 4.5-3.8 7.5z\" fill=\"url(#fa-hl)\"/>\n</symbol>\n<symbol id=\"fa-gem\" viewBox=\"0 0 40 40\">\n<path d=\"M8 15l6-8h12l6 8-12 18z\" fill=\"var(--gc)\"/>\n<path d=\"M8 15h24M14 7l6 8 6-8M20 15v18\" stroke=\"#fff\" stroke-opacity=\".55\" stroke-width=\"1.4\" fill=\"none\"/>\n<path d=\"M8 15l6-8h6l-6 8z\" fill=\"#fff\" opacity=\".45\"/>\n<circle cx=\"15\" cy=\"12\" r=\"1.6\" fill=\"#fff\"/>\n</symbol>\n<symbol id=\"fa-sad\" viewBox=\"0 0 200 200\">\n<g transform=\"translate(0 2.5)\"><circle cx=\"79\" cy=\"91\" r=\"8.2\" fill=\"#2b2220\"/><circle cx=\"121\" cy=\"91\" r=\"8.2\" fill=\"#2b2220\"/>\n<path d=\"M71.8 94.6a7.4 7.4 0 0 0 14.4 0a9 2.7 0 0 1-14.4 0z\" fill=\"#bfe1f3\" opacity=\".55\"/><path d=\"M113.8 94.6a7.4 7.4 0 0 0 14.4 0a9 2.7 0 0 1-14.4 0z\" fill=\"#bfe1f3\" opacity=\".55\"/>\n<ellipse cx=\"76.7\" cy=\"88.2\" rx=\"4\" ry=\"3.3\" fill=\"url(#fa-hle)\" transform=\"rotate(-25 76.7 88.2)\"/><ellipse cx=\"118.7\" cy=\"88.2\" rx=\"4\" ry=\"3.3\" fill=\"url(#fa-hle)\" transform=\"rotate(-25 118.7 88.2)\"/>\n<circle cx=\"82.3\" cy=\"93.6\" r=\"1.5\" fill=\"#fff\" opacity=\".92\"/><circle cx=\"124.3\" cy=\"93.6\" r=\"1.5\" fill=\"#fff\" opacity=\".92\"/></g>\n</symbol>";
  const sprite = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  sprite.setAttribute('width', '0'); sprite.setAttribute('height', '0');
  sprite.setAttribute('aria-hidden', 'true'); sprite.style.position = 'absolute';
  sprite.innerHTML = '<defs>' + DEFS + '</defs>';
  document.body.prepend(sprite);

  const use = id => `<use width="200" height="200" href="#fa-${id}"/>`;
  const parts = mood => use('moleBody') + use('cheeks') + use(mood === 'sad' ? 'sad' : 'eyes') + use('helmet');

  function mole(size, mood, label) {
    const a = label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"';
    return `<svg class="fa-mole" viewBox="36 34 128 152" width="${size}" height="${size}" ${a}>${parts(mood)}</svg>`;
  }

  /* Loader. Gem colours: light while still in the ground, dark once dug (they stay in the tunnel). */
  const GC = ['#c2e5b8', '#ecb2c4', '#f2e9b6', '#cfe3ef'];
  const GD = ['#5f9f55', '#c9678a', '#c9a93a', '#5b93b8'];
  const W = 600, START = 30;
  const gemX = (i, n) => W * (i + 0.5) / n;
  function dig(n, startMs, durMs) {
    const gems = Array.from({ length: n }, (_, i) => `<g class="fa-gem" data-i="${i}" style="--gl:${GC[i % 4]};--gd:${GD[i % 4]}" transform="translate(${gemX(i, n) - 14} 54)">${'<use width="28" height="28" href="#fa-gem"/>'}</g>`).join('');
    const sparks = Array.from({ length: n }, (_, i) => `<g class="fa-spark" data-i="${i}" transform="translate(${gemX(i, n)} 68)"><g><path d="M0-12v6M0 6v6M-12 0h6M6 0h6M-8-8l4 4M4 4l4 4M8-8l-4 4M-4 4l-4 4" stroke="#d3c47c" stroke-width="2" stroke-linecap="round"/></g></g>`).join('');
    const svg = `<svg class="fa-dig" viewBox="0 0 ${W} 110" data-start="${startMs}" data-dur="${durMs}" data-n="${n}" aria-hidden="true">
      <path d="M0 30h${W}" stroke="#dad5d1" stroke-width="2" stroke-dasharray="2 7" stroke-linecap="round"/>
      <rect x="0" y="40" width="${W}" height="56" rx="28" fill="#f7f7f6"/>
      <rect class="fa-tun" x="8" y="51" width="34" height="34" rx="17" fill="url(#fa-tunG)"/>
      ${gems}${sparks}
      <g class="fa-crumbs"><circle r="2.6" fill="#c6bdb8"/><circle r="2" fill="#d4cdc8"/><circle r="2.4" fill="#bcb1ab"/></g>
      <g class="fa-digger" transform="translate(${START} 68)"><g class="fa-bob"><g transform="translate(-27 -31) scale(.27)">${parts('happy')}</g></g></g>
    </svg>`;
    queueMicrotask(loop);
    return svg;
  }
  let running = false;
  function place(el, p) {
    const n = +el.dataset.n;
    const x = Math.max(START, W * p - W / (2 * n));
    el.querySelector('.fa-digger').setAttribute('transform', `translate(${x} 68)`);
    el.querySelector('.fa-tun').setAttribute('width', Math.max(34, x - 8 + 14));
    el.querySelector('.fa-crumbs').setAttribute('transform', `translate(${x - 14} 64)`);
    el.querySelectorAll('.fa-gem').forEach(g => {
      const i = +g.dataset.i, eaten = x >= gemX(i, n) - 0.5;
      if (eaten && !g.classList.contains('eaten')) {
        g.classList.add('eaten');
        if (el.dataset.ready) { const s = el.querySelector(`.fa-spark[data-i="${i}"]`); s.classList.remove('pop'); void s.getBBox(); s.classList.add('pop'); }
      }
    });
    el.dataset.ready = '1';
  }
  function loop() {
    if (running) return;
    running = true;
    const tick = () => {
      const els = document.querySelectorAll('.fa-dig[data-start]');
      if (!els.length) { running = false; return; }
      const now = Date.now();
      els.forEach(el => place(el, Math.min(1, Math.max(0, (now - +el.dataset.start) / +el.dataset.dur))));
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  /* Empty / locked scene (light tunnel, dashed empty gem slots, mole peeking from a hole). */
  function empty() {
    const gem = 'M-12 -4l5-7h14l5 7-12 15z';
    const slots = [58, 120, 182].map(x => `<g transform="translate(${x} 102)"><path d="${gem}" fill="#efedeb" stroke="#cfc8c3" stroke-width="1.6" stroke-dasharray="3 3" stroke-linejoin="round"/></g>`).join('');
    return `<svg class="fa-empty" viewBox="0 24 360 128" width="320" aria-hidden="true">
      <path d="M6 46h348" stroke="#dad5d1" stroke-width="2" stroke-dasharray="2 7" stroke-linecap="round"/>
      <rect x="0" y="62" width="360" height="82" rx="41" fill="#f7f7f6"/>
      <rect x="18" y="82" width="262" height="40" rx="20" fill="#e3dfdc"/>
      ${slots}
      <circle cx="330" cy="123" r="2.6" fill="#c6bdb8"/><circle cx="337" cy="117" r="2" fill="#d4cdc8"/><circle cx="216" cy="124" r="2.2" fill="#bcb1ab"/>
      <clipPath id="fa-peekClip"><path d="M200 0h160v119h-38a48 9 0 0 1-96 0h-26z"/></clipPath>
      <ellipse cx="274" cy="119" rx="48" ry="9" fill="#9d918b"/><ellipse cx="274" cy="120.5" rx="40" ry="6" fill="#857973"/>
      <g clip-path="url(#fa-peekClip)"><g transform="translate(214 38) scale(.6)">${parts('sad')}</g></g>
      <path d="M224 119a50 11 0 0 0 100 0a48 9 0 0 1-96 0z" fill="#d4cdc8"/>
    </svg>`;
  }

  window.FAMascot = { mole, dig, empty };
})();
