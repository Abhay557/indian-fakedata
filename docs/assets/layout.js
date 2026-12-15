// Layout injection (shadcn-style): pages declare <div data-layout></div>
// and <main data-content>. Header, sidebar, TOC rail, mobile sheet and
// footer are injected from this shared template so every page stays in
// sync without a build step. Also wires up: theme toggle, docs search
// (Cmd/Ctrl+K), copy buttons on code blocks, FAQ accordion, scrollspy.
(function () {
  var page = document.body.dataset.page || '';

  var nav = [
    { href: 'index.html', label: 'Home', icon: 'home' },
    { href: 'getting-started.html', label: 'Getting Started', icon: 'book' },
    { href: 'cli.html', label: 'CLI Reference', icon: 'terminal' },
    { href: 'typescript-api.html', label: 'TypeScript API', icon: 'code' },
    { href: 'python-api.html', label: 'Python API', icon: 'file' },
    { href: 'relational-data.html', label: 'Families', icon: 'users' },
    { href: 'enrichment.html', label: 'Enrichment', icon: 'layers' },
    { href: 'data-accuracy.html', label: 'Data & Accuracy', icon: 'database' },
    { href: 'faq.html', label: 'FAQ', icon: 'help' },
    { href: 'playground.html', label: 'Playground', icon: 'play' },
  ];

  var ICONS = {
    home: '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
    book: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
    terminal: '<polyline points="4 17 10 11 4 5"/><line x1="12" x2="20" y1="19" y2="19"/>',
    code: '<polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    layers: '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>',
    database: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14a9 3 0 0 0 18 0V5"/><path d="M3 12a9 3 0 0 0 18 0"/>',
    help: '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" x2="12.01" y1="17" y2="17"/>',
    play: '<polygon points="6 3 20 12 6 21 6 3"/>',
    menu: '<line x1="4" x2="20" y1="6" y2="6"/><line x1="4" x2="20" y1="12" y2="12"/><line x1="4" x2="20" y1="18" y2="18"/>',
    x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
    moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
    copy: '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    chevron: '<path d="m6 9 6 6 6-6"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
    arrowRight: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
    arrowLeft: '<path d="M19 12H5"/><path d="m12 19-7-7 7-7"/>',
  };

  function svg(name, cls) {
    return '<svg class="' + (cls || '') + '" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONS[name] + '</svg>';
  }

  function el(tag, cls, html) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  }

  function navLink(item, container) {
    var a = document.createElement('a');
    a.href = item.href;
    a.innerHTML = svg(item.icon) +
      '<span style="display:inline-flex;align-items:center;gap:8px">' + item.label + '</span>';
    if (item.href === page) a.classList.add('active');
    container.appendChild(a);
    return a;
  }

  var GROUPS = [
    { title: 'Guides', items: nav.slice(0, 3) },
    { title: 'API', items: nav.slice(3, 5) },
    { title: 'Advanced', items: nav.slice(5, 9) },
    { title: 'Tools', items: nav.slice(9) },
  ];

  function buildNavGroups(container) {
    GROUPS.forEach(function (g) {
      var h = document.createElement('h4');
      h.textContent = g.title;
      container.appendChild(h);
      g.items.forEach(function (item) { navLink(item, container); });
    });
  }

  /* ── Theme ─────────────────────────────────────────────── */
  function initTheme() {
    try {
      var stored = localStorage.getItem('theme');
      if (stored === 'dark' || stored === 'light') {
        document.documentElement.classList.toggle('dark', stored === 'dark');
        document.documentElement.classList.toggle('light', stored === 'light');
      }
    } catch (e) { /* localStorage unavailable */ }
  }

  function isDark() {
    var root = document.documentElement;
    if (root.classList.contains('dark')) return true;
    if (root.classList.contains('light')) return false;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  }

  function toggleTheme() {
    var root = document.documentElement;
    var next = isDark() ? 'light' : 'dark';
    root.classList.add('theme-animating');
    root.classList.toggle('dark', next === 'dark');
    root.classList.toggle('light', next === 'light');
    try { localStorage.setItem('theme', next); } catch (e) { /* ignore */ }
    setTimeout(function () { root.classList.remove('theme-animating'); }, 400);
  }

  /* ── Docs search ───────────────────────────────────────── */
  function buildSearch(container) {
    var wrap = el('div', 'doc-search-wrap');
    var box = el('div', 'doc-search',
      svg('search') + '<input type="text" placeholder="Search docs..." aria-label="Search docs"><kbd>⌘K</kbd>');
    var input = box.querySelector('input');
    var results = el('div', 'search-results');
    results.hidden = true;
    wrap.appendChild(box);
    wrap.appendChild(results);
    container.appendChild(wrap);

    function render(q) {
      q = (q || '').trim().toLowerCase();
      results.innerHTML = '';
      var hits = nav.filter(function (item) {
        return !q || item.label.toLowerCase().indexOf(q) !== -1 || item.href.indexOf(q) !== -1;
      });
      if (!hits.length) {
        results.appendChild(el('div', 'search-empty', 'No results found.'));
      }
      hits.forEach(function (item) {
        var a = document.createElement('a');
        a.href = item.href;
        a.innerHTML = svg(item.icon) + '<span>' + item.label + '</span>';
        a.addEventListener('mousedown', function () { results.hidden = true; });
        results.appendChild(a);
      });
      results.hidden = false;
    }

    input.addEventListener('focus', function () { render(input.value); });
    input.addEventListener('input', function () { render(input.value); });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        var first = results.querySelector('a');
        if (first) window.location.href = first.href;
      }
      if (e.key === 'Escape') { results.hidden = true; input.blur(); }
    });
    document.addEventListener('mousedown', function (e) {
      if (!wrap.contains(e.target)) results.hidden = true;
    });
    document.addEventListener('keydown', function (e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        input.focus();
        input.select();
      }
    });
  }

  /* ── FAQ accordion ─────────────────────────────────────── */
  function buildAccordion(main) {
    if (page !== 'faq.html') return;
    var headings = Array.prototype.slice.call(main.querySelectorAll(':scope > h2'));
    if (!headings.length) return;
    var accordion = el('div', 'accordion');
    main.insertBefore(accordion, headings[0]);
    headings.forEach(function (h2) {
      var item = el('div', 'accordion-item');
      var btn = el('button', 'accordion-trigger', '<span>' + h2.textContent + '</span>' + svg('chevron'));
      btn.type = 'button';
      btn.setAttribute('aria-expanded', 'false');
      var panel = el('div', 'accordion-panel');
      var panelInner = el('div', 'accordion-panel-inner');
      panel.appendChild(panelInner);
      item.appendChild(btn);
      item.appendChild(panel);
      accordion.appendChild(item);
      var sib = h2.nextSibling;
      while (sib && !(sib.nodeType === 1 && sib.tagName === 'H2')) {
        var next = sib.nextSibling;
        panelInner.appendChild(sib);
        sib = next;
      }
      main.removeChild(h2);
      btn.addEventListener('click', function () {
        var wasOpen = item.classList.contains('open');
        accordion.querySelectorAll('.accordion-item.open').forEach(function (it) {
          it.classList.remove('open');
          it.querySelector('.accordion-trigger').setAttribute('aria-expanded', 'false');
        });
        if (!wasOpen) {
          item.classList.add('open');
          btn.setAttribute('aria-expanded', 'true');
        }
      });
    });
    var first = accordion.querySelector('.accordion-item');
    if (first) {
      first.classList.add('open');
      first.querySelector('.accordion-trigger').setAttribute('aria-expanded', 'true');
    }
  }

  /* ── On-this-page rail + scrollspy ─────────────────────── */
  function slugify(text, seen) {
    var base = text.toLowerCase().trim().replace(/[^a-z0-9\s-]/g, '').replace(/\s+/g, '-');
    var slug = base;
    var n = 2;
    while (document.getElementById(slug)) { slug = base + '-' + (n++); }
    seen[base] = true;
    return slug;
  }

  function buildToc(main, layout) {
    var headings = Array.prototype.slice.call(main.querySelectorAll(':scope > h2'));
    if (headings.length < 2) return;
    var seen = {};
    var toc = el('aside', 'toc');
    var inner = el('div', 'toc-inner');
    inner.appendChild(el('h5', null, 'On this page'));
    var links = [];
    headings.forEach(function (h) {
      if (!h.id) h.id = slugify(h.textContent, seen);
      var a = document.createElement('a');
      a.href = '#' + h.id;
      a.textContent = h.textContent;
      inner.appendChild(a);
      links.push({ id: h.id, a: a });
    });
    toc.appendChild(inner);
    layout.appendChild(toc);

    if ('IntersectionObserver' in window) {
      var byId = {};
      links.forEach(function (l) { byId[l.id] = l.a; });
      var observer = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            links.forEach(function (l) { l.a.classList.remove('active'); });
            var link = byId[entry.target.id];
            if (link) link.classList.add('active');
          }
        });
      }, { rootMargin: '-80px 0px -70% 0px' });
      headings.forEach(function (h) { observer.observe(h); });
    }
  }

  /* ── Copy buttons on code blocks ───────────────────────── */
  function addCopyButtons(main) {
    Array.prototype.slice.call(main.querySelectorAll('pre')).forEach(function (pre) {
      if (pre.id === 'output') return; // playground output
      var wrap = el('div', 'doc-code-wrap');
      pre.parentNode.insertBefore(wrap, pre);
      wrap.appendChild(pre);
      var btn = el('button', 'copy-btn', svg('copy'));
      btn.type = 'button';
      btn.setAttribute('aria-label', 'Copy code');
      btn.title = 'Copy';
      btn.addEventListener('click', function () {
        var text = pre.innerText;
        function done() {
          btn.innerHTML = svg('check');
          setTimeout(function () { btn.innerHTML = svg('copy'); }, 1500);
        }
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(done, done);
        } else {
          var ta = document.createElement('textarea');
          ta.value = text;
          document.body.appendChild(ta);
          ta.select();
          try { document.execCommand('copy'); } catch (e) { /* ignore */ }
          document.body.removeChild(ta);
          done();
        }
      });
      wrap.appendChild(btn);
    });
  }

  /* ── Syntax highlighting (highlight.js, loaded lazily) ─── */
  function highlightCodeBlocks(main) {
    function run() {
      if (!window.hljs) return;
      Array.prototype.slice.call(main.querySelectorAll('pre')).forEach(function (pre) {
        if (pre.id === 'output') return; // playground output stays plain live JSON
        var code = pre.querySelector('code');
        if (!code || code.classList.contains('hljs')) return;
        try {
          var res = window.hljs.highlightAuto(code.textContent, ['javascript', 'python', 'bash', 'json', 'shell']);
          code.innerHTML = res.value;
          code.classList.add('hljs', 'language-' + res.language);
        } catch (e) { /* detection failed: leave plain text */ }
      });
    }
    if (window.hljs) { run(); return; }
    var s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/highlight.min.js';
    s.async = true;
    s.onload = run;
    s.onerror = function () { /* CDN blocked: plain code still reads fine */ };
    document.head.appendChild(s);
  }

  /* ── Alert icons for .note callouts ────────────────────── */
  function addAlertIcons(main) {
    main.querySelectorAll('.note').forEach(function (note) {
      if (!note.querySelector(':scope > svg')) {
        note.insertAdjacentHTML('afterbegin', svg('info'));
      }
    });
  }

  function inject() {
    initTheme();
    var host = document.querySelector('[data-layout]');
    var main = document.querySelector('main[data-content]');
    if (!host || !main) return;

    buildAccordion(main);

    /* Header */
    var topbar = el('header', 'topbar');
    var menuBtn = el('button', 'icon-btn mobile-menu-btn', svg('menu'));
    menuBtn.type = 'button';
    menuBtn.setAttribute('aria-label', 'Open menu');
    topbar.appendChild(menuBtn);

    var brand = document.createElement('a');
    brand.className = 'brand';
    brand.href = 'index.html';
    brand.innerHTML =
      '<span class="brand-mark">' + svg('database') + '</span>' +
      'indian<span>-fakedata</span>';
    topbar.appendChild(brand);
    topbar.appendChild(el('span', 'badge badge-outline', 'v2.2.2'));

    var navEl = document.createElement('nav');
    ['getting-started.html', 'cli.html', 'typescript-api.html', 'python-api.html', 'playground.html']
      .forEach(function (href) {
        var item = nav.filter(function (n) { return n.href === href; })[0];
        if (item) navLink(item, navEl);
      });
    topbar.appendChild(navEl);

    var actions = el('div', 'header-actions');
    buildSearch(actions);
    var themeBtn = el('button', 'icon-btn',
      '<span class="icon-sun">' + svg('sun') + '</span><span class="icon-moon">' + svg('moon') + '</span>');
    themeBtn.type = 'button';
    themeBtn.setAttribute('aria-label', 'Toggle theme');
    themeBtn.addEventListener('click', toggleTheme);
    actions.appendChild(themeBtn);
    topbar.appendChild(actions);
    host.appendChild(topbar);

    var onScroll = function () { topbar.classList.toggle('scrolled', window.scrollY > 4); };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    /* Layout */
    var layout = el('div', 'layout');
    var sidebar = el('aside', 'sidebar');
    buildNavGroups(sidebar);
    layout.appendChild(sidebar);

    main.classList.add('content');
    layout.appendChild(main);

    /* Prev / next pager */
    var idx = nav.findIndex(function (n) { return n.href === page; });
    if (idx >= 0 && nav.length > 1) {
      var pager = el('nav', 'pager');
      var prev = nav[idx - 1];
      var next = nav[idx + 1];
      if (prev) {
        var pa = document.createElement('a');
        pa.href = prev.href;
        pa.innerHTML = '<span class="pager-label">Previous</span><span class="pager-title">' + prev.label + '</span>';
        pager.appendChild(pa);
      } else {
        pager.appendChild(el('span'));
      }
      if (next) {
        var na = document.createElement('a');
        na.href = next.href;
        na.className = 'pager-next';
        na.innerHTML = '<span class="pager-label">Next</span><span class="pager-title">' + next.label + '</span>';
        pager.appendChild(na);
      }
      main.appendChild(pager);
    }

    var footer = el('footer', 'footer',
      '<span>MIT Licensed · Synthetic data, no real individuals</span>' +
      '<span class="footer-links">' +
      '<a href="https://github.com/Abhay557/indian-fakedata">GitHub</a>' +
      '<a href="https://www.npmjs.com/package/@abhay557/indian-fakedata">npm</a>' +
      '<a href="https://pypi.org/project/indian-fakedata/">PyPI</a>' +
      '</span>');
    main.appendChild(footer);

    buildToc(main, layout);
    host.appendChild(layout);

    /* Mobile sheet */
    var overlay = el('div', 'sheet-overlay');
    var sheet = el('aside', 'sheet');
    var closeBtn = el('button', 'icon-btn', svg('x'));
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Close menu');
    closeBtn.style.float = 'right';
    sheet.appendChild(closeBtn);
    buildNavGroups(sheet);
    document.body.appendChild(overlay);
    document.body.appendChild(sheet);

    function closeSheet() {
      sheet.classList.remove('open');
      overlay.classList.remove('open');
    }
    menuBtn.addEventListener('click', function () {
      sheet.classList.add('open');
      overlay.classList.add('open');
    });
    closeBtn.addEventListener('click', closeSheet);
    overlay.addEventListener('click', closeSheet);
    sheet.addEventListener('click', function (e) {
      if (e.target.closest('a')) closeSheet();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeSheet();
    });

    addAlertIcons(main);
    addCopyButtons(main);
    highlightCodeBlocks(main);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', inject);
  } else {
    inject();
  }
})();
