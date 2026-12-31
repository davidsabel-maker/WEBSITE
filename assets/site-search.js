(function () {
  var isFile = location.protocol === 'file:';
  var prefix = isFile ? (location.pathname.indexOf('/posts/') !== -1 || location.pathname.indexOf('/films/') !== -1 ? '../' : '') : '/';
  var indexData = null;
  var loading = false;

  // Ensure crisp dropdown styles are always present (immune to CSS cache)
  if (!document.getElementById('site-search-inline-css')) {
    var st = document.createElement('style');
    st.id = 'site-search-inline-css';
    st.textContent =
      '.nav-search-item { position: relative; display: inline-flex; align-items: center; }' +
      '.nav-search-btn { background: none; border: none; color: #e5e7eb; cursor: pointer; padding: 0.25rem 0.4rem; display: inline-flex; align-items: center; justify-content: center; line-height: 1; transition: color 0.16s ease; }' +
      '.nav-search-btn:hover, .nav-search-btn.active { color: #38bdf8; }' +
      '.search-dropdown-panel { display: none; position: fixed; top: 68px; right: 20px; width: min(410px, calc(100vw - 24px)); background: #0f141d; border: 1px solid rgba(56,189,248,0.38); border-radius: 10px; box-shadow: 0 18px 44px rgba(0,0,0,0.65); z-index: 9999; overflow: hidden; flex-direction: column; max-height: 70vh; }' +
      '.search-dropdown-panel.open { display: flex; }' +
      '.search-dd-input-wrap { display: flex; align-items: center; gap: 0.55rem; padding: 0.65rem 0.85rem; border-bottom: 1px solid rgba(255,255,255,0.1); background: #141b26; color: #9ca3af; }' +
      '.search-dd-input { flex: 1; background: transparent; border: none; color: #fff; font-size: 0.96rem; outline: none; font-family: inherit; }' +
      '.search-dd-input::placeholder { color: #64748b; }' +
      '.search-dd-close { background: none; border: none; color: #94a3b8; font-size: 1.25rem; line-height: 1; cursor: pointer; padding: 0 0.2rem; }' +
      '.search-dd-close:hover { color: #fff; }' +
      '.search-dd-results { overflow-y: auto; max-height: calc(70vh - 52px); padding: 0.35rem 0.45rem 0.55rem; }' +
      '.search-dd-hint, .search-dd-count { font-size: 0.82rem; color: #94a3b8; padding: 0.45rem 0.55rem; }' +
      '.search-dd-item { display: block; padding: 0.55rem 0.6rem; border-radius: 7px; text-decoration: none; border-bottom: 1px solid rgba(255,255,255,0.06); }' +
      '.search-dd-item:last-child { border-bottom: none; }' +
      '.search-dd-item:hover { background: rgba(56,189,248,0.14); }' +
      '.search-dd-title { color: #f8fafc; font-weight: 600; font-size: 0.92rem; line-height: 1.3; margin-bottom: 0.12rem; }' +
      '.search-dd-meta { color: #38bdf8; font-size: 0.74rem; }' +
      '.search-dd-snippet { color: #cbd5e1; font-size: 0.79rem; line-height: 1.35; margin-top: 0.16rem; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }';
    document.head.appendChild(st);
  }

  function escapeHtml(s) {
    return (s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function ensurePanel() {
    var existing = document.getElementById('search-dropdown-panel');
    if (existing) return existing;
    var panel = document.createElement('div');
    panel.id = 'search-dropdown-panel';
    panel.className = 'search-dropdown-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'Search site');
    panel.innerHTML =
      '<div class="search-dd-input-wrap">' +
        '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>' +
        '<input id="search-dd-input" class="search-dd-input" type="search" placeholder="Search stories, films, books, photos..." autocomplete="off" />' +
        '<button type="button" class="search-dd-close" aria-label="Close search">&times;</button>' +
      '</div>' +
      '<div id="search-dd-results" class="search-dd-results"><div class="search-dd-hint">Type to search all 600+ stories &amp; pages.</div></div>';
    document.body.appendChild(panel);
    panel.querySelector('.search-dd-close').addEventListener('click', closePanel);
    panel.querySelector('#search-dd-input').addEventListener('input', function (e) {
      renderResults(e.target.value);
    });
    return panel;
  }

  function positionPanel(panel) {
    var btn = document.querySelector('.nav-search-btn');
    if (!btn) return;
    var r = btn.getBoundingClientRect();
    var topPx = Math.max(12, Math.round(r.bottom + 10));
    var rightPx = Math.max(12, Math.round(window.innerWidth - r.right));
    panel.style.top = topPx + 'px';
    panel.style.right = rightPx + 'px';
  }

  function loadIndex(cb) {
    if (indexData) return cb(indexData);
    if (loading) return;
    loading = true;
    fetch(prefix + 'assets/search-index.json?v=3')
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (data) { indexData = data; loading = false; cb(data); })
      .catch(function () {
        loading = false;
        var el = document.getElementById('search-dd-results');
        if (el) el.innerHTML = '<div class="search-dd-hint">Unable to load search index.</div>';
      });
  }

  function makeExcerpt(body, q, terms, fallback) {
    if (!body) return fallback || '';
    var low = body.toLowerCase();
    var pos = low.indexOf(q);
    if (pos === -1 && terms.length) pos = low.indexOf(terms[0]);
    if (pos === -1) return fallback || body.slice(0, 160);
    var start = Math.max(0, pos - 55);
    var end = Math.min(body.length, pos + 125);
    var chunk = body.slice(start, end).trim();
    return (start > 0 ? '…' : '') + chunk + (end < body.length ? '…' : '');
  }

  function renderResults(raw) {
    var box = document.getElementById('search-dd-results');
    if (!box) return;
    var q = (raw || '').trim().toLowerCase();
    if (!q) {
      box.innerHTML = '<div class="search-dd-hint">Type to search all 600+ stories &amp; pages.</div>';
      return;
    }
    if (!indexData) {
      box.innerHTML = '<div class="search-dd-hint">Loading search index&hellip;</div>';
      return;
    }
    var terms = q.split(/\s+/).filter(Boolean);
    var scored = [];
    for (var i = 0; i < indexData.length; i++) {
      var it = indexData[i];
      var t = (it.t || '').toLowerCase();
      var c = (it.c || '').toLowerCase();
      var d = (it.d || '').toLowerCase();
      var s = (it.s || '').toLowerCase();
      var b = (it.b || '').toLowerCase();
      var hay = t + ' ' + c + ' ' + d + ' ' + s + ' ' + b;
      var ok = true;
      var score = 0;
      for (var k = 0; k < terms.length; k++) {
        var term = terms[k];
        if (hay.indexOf(term) === -1) { ok = false; break; }
        if (t.indexOf(term) !== -1) score += 12;
        else if (c.indexOf(term) !== -1) score += 5;
        else if (s.indexOf(term) !== -1) score += 3;
        else score += 1;
      }
      if (ok) {
        if (terms.length > 1) {
          if (t.indexOf(q) !== -1) score += 40;
          else if (b.indexOf(q) !== -1 || s.indexOf(q) !== -1) score += 25;
        }
        scored.push({ it: it, score: score });
      }
    }
    scored.sort(function (a, b) { return b.score - a.score; });
    if (!scored.length) {
      box.innerHTML = '<div class="search-dd-hint">No matches for &ldquo;' + escapeHtml(raw) + '&rdquo;.</div>';
      return;
    }
    var shown = scored.slice(0, 25);
    var out = '<div class="search-dd-count">' + scored.length + ' match' + (scored.length === 1 ? '' : 'es') + '</div>';
    for (var j = 0; j < shown.length; j++) {
      var item = shown[j].it;
      var snip = makeExcerpt(item.b || item.s, q, terms, item.s);
      var itemHref = (!isFile && item.u === 'index.html') ? '/' : (prefix + item.u);
      out +=
        '<a class="search-dd-item" href="' + escapeHtml(itemHref) + '">' +
          '<div class="search-dd-title">' + escapeHtml(item.t) + '</div>' +
          '<div class="search-dd-meta">' + escapeHtml(item.c) + (item.d ? ' &middot; ' + escapeHtml(item.d) : '') + '</div>' +
          (snip ? '<div class="search-dd-snippet">' + escapeHtml(snip) + '</div>' : '') +
        '</a>';
    }
    box.innerHTML = out;
  }

  function closePanel() {
    var panel = document.getElementById('search-dropdown-panel');
    var btn = document.querySelector('.nav-search-btn');
    if (panel) panel.classList.remove('open');
    if (btn) btn.classList.remove('active');
  }

  window.openSiteSearch = function () {
    var panel = ensurePanel();
    var btn = document.querySelector('.nav-search-btn');
    if (panel.classList.contains('open')) {
      closePanel();
      return;
    }
    positionPanel(panel);
    panel.classList.add('open');
    if (btn) btn.classList.add('active');
    var input = document.getElementById('search-dd-input');
    setTimeout(function () { input.focus(); }, 20);
    loadIndex(function () { if (input.value) renderResults(input.value); });
  };

  document.addEventListener('click', function (e) {
    var panel = document.getElementById('search-dropdown-panel');
    if (!panel || !panel.classList.contains('open')) return;
    if (panel.contains(e.target) || e.target.closest('.nav-search-btn')) return;
    closePanel();
  });

  window.addEventListener('resize', function () {
    var panel = document.getElementById('search-dropdown-panel');
    if (panel && panel.classList.contains('open')) positionPanel(panel);
  });

  document.addEventListener('keydown', function (e) {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      window.openSiteSearch();
    } else if (e.key === 'Escape') {
      closePanel();
      var navList = document.querySelector('.nav-links');
      if (navList) navList.classList.remove('open');
    }
  });

  // =========================================================================
  // MOBILE NAVIGATION, ACCORDION FOLDERS & STORY/CATEGORY SWIPERS (<= 920px)
  // =========================================================================
  function initMobileUX() {
    var nav = document.querySelector('header nav');
    var navLinks = document.querySelector('.nav-links');
    if (nav && navLinks) {
      // 1. Add always-visible top-right Search button in the mobile header bar
      if (!nav.querySelector('.mobile-search-trigger')) {
        var mSearch = document.createElement('button');
        mSearch.type = 'button';
        mSearch.className = 'mobile-search-trigger';
        mSearch.setAttribute('aria-label', 'Search site');
        mSearch.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>';
        mSearch.addEventListener('click', function (e) {
          e.stopPropagation();
          navLinks.classList.remove('open');
          window.openSiteSearch();
        });
        nav.appendChild(mSearch);
      }

      // 2. Tap-to-expand accordion dropdowns on mobile (<= 920px)
      var dropdowns = navLinks.querySelectorAll('.dropdown');
      for (var i = 0; i < dropdowns.length; i++) {
        (function (li) {
          var trigger = li.querySelector(':scope > a');
          if (!trigger) return;
          trigger.addEventListener('click', function (e) {
            if (window.innerWidth > 920) return;
            e.preventDefault();
            var isOpen = li.classList.contains('mobile-open');
            for (var j = 0; j < dropdowns.length; j++) {
              dropdowns[j].classList.remove('mobile-open');
            }
            if (!isOpen) li.classList.add('mobile-open');
          });
        })(dropdowns[i]);
      }

      // 3. Close mobile menu when tapping outside header
      document.addEventListener('click', function (e) {
        if (window.innerWidth > 920) return;
        if (!navLinks.classList.contains('open')) return;
        if (!nav.contains(e.target)) {
          navLinks.classList.remove('open');
        }
      });
    }

    // 4. Mobile Story Switcher + Prev/Next buttons on every story page
    var articleWrap = document.querySelector('.article-wrap');
    var sidebar = document.querySelector('.story-sidebar');
    if (articleWrap && sidebar) {
      var sideHeading = sidebar.querySelector('h3');
      var sideLinks = sidebar.querySelectorAll('.sidebar-list a');
      if (sideLinks.length > 1) {
        var catName = sideHeading ? sideHeading.textContent.trim() : 'This Section';
        var activeIdx = -1;
        var listHtml = '';
        for (var k = 0; k < sideLinks.length; k++) {
          var a = sideLinks[k];
          var isAct = a.classList.contains('active');
          if (isAct) activeIdx = k;
          listHtml += '<li><a href="' + escapeHtml(a.getAttribute('href')) + '"' + (isAct ? ' class="active"' : '') + '>' + escapeHtml(a.textContent.trim()) + '</a></li>';
        }
        // Top expandable switcher right below breadcrumb
        var crumb = articleWrap.querySelector('.breadcrumb');
        if (crumb && !articleWrap.querySelector('.mobile-story-switcher')) {
          var det = document.createElement('details');
          det.className = 'mobile-story-switcher';
          det.innerHTML =
            '<summary>More in ' + escapeHtml(catName) + ' (' + sideLinks.length + ' stories)</summary>' +
            '<ul class="mobile-story-switcher-list">' + listHtml + '</ul>';
          crumb.insertAdjacentElement('afterend', det);
        }
        // Bottom Previous / Next story navigation
        if (!articleWrap.querySelector('.mobile-story-prevnext')) {
          var pn = document.createElement('nav');
          pn.className = 'mobile-story-prevnext';
          pn.setAttribute('aria-label', 'Adjacent stories');
          var prevA = activeIdx > 0 ? sideLinks[activeIdx - 1] : null;
          var nextA = (activeIdx >= 0 && activeIdx < sideLinks.length - 1) ? sideLinks[activeIdx + 1] : null;
          pn.innerHTML =
            (prevA
              ? '<a href="' + escapeHtml(prevA.getAttribute('href')) + '"><span class="pn-label">&larr; Previous</span><span class="pn-title">' + escapeHtml(prevA.textContent.trim()) + '</span></a>'
              : '<div></div>') +
            (nextA
              ? '<a class="next-link" href="' + escapeHtml(nextA.getAttribute('href')) + '"><span class="pn-label">Next &rarr;</span><span class="pn-title">' + escapeHtml(nextA.textContent.trim()) + '</span></a>'
              : '<div></div>');
          articleWrap.appendChild(pn);
        }
      }
    }

    // 5. Horizontal swipeable Category Pills bar on every category-*.html page
    var pathFile = location.pathname.split('/').pop() || '';
    if (pathFile.indexOf('category-') === 0) {
      var catMenuLinks = document.querySelectorAll('.journalism-dropdown a');
      var mainEl = document.querySelector('main.container');
      if (catMenuLinks.length && mainEl && !mainEl.querySelector('.mobile-cat-strip')) {
        var strip = document.createElement('div');
        strip.className = 'mobile-cat-strip';
        strip.setAttribute('aria-label', 'Journalism categories');
        var stripHtml = '';
        for (var m = 0; m < catMenuLinks.length; m++) {
          var href = catMenuLinks[m].getAttribute('href') || '';
          var label = catMenuLinks[m].textContent.trim();
          var act = href === pathFile ? ' active' : '';
          stripHtml += '<a class="mobile-cat-pill' + act + '" href="' + escapeHtml(href) + '">' + escapeHtml(label) + '</a>';
        }
        strip.innerHTML = stripHtml;
        var hero = mainEl.querySelector('.category-hero-banner');
        if (hero) hero.insertAdjacentElement('afterend', strip);
        else mainEl.insertAdjacentElement('afterbegin', strip);
        var activePill = strip.querySelector('.mobile-cat-pill.active');
        if (activePill && activePill.scrollIntoView) {
          setTimeout(function () {
            activePill.scrollIntoView({ behavior: 'instant', inline: 'center', block: 'nearest' });
          }, 50);
        }
      }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initMobileUX);
  } else {
    initMobileUX();
  }

  // Preserve .story-sidebar scroll position when clicking between stories
  function initSidebarScrollMemory() {
    var sb = document.querySelector('.story-sidebar');
    if (!sb) return;
    try {
      var saved = sessionStorage.getItem('storySidebarScrollTop');
      if (saved !== null) {
        sb.scrollTop = parseInt(saved, 10) || 0;
      }
      sb.addEventListener('click', function (e) {
        if (e.target.closest('a[href]')) {
          try { sessionStorage.setItem('storySidebarScrollTop', String(sb.scrollTop)); } catch (_) {}
        }
      });
    } catch (_) {}
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSidebarScrollMemory);
  } else {
    initSidebarScrollMemory();
  }

  // Make entire story & category cards clickable across homepage and all journalism pages
  document.addEventListener('click', function (e) {
    if (e.target.closest('a, button, input, select, textarea, label')) return;
    var card = e.target.closest('.card');
    if (!card) return;
    var link = card.querySelector('h3 a[href], h2 a[href], a.watch-inline[href], a[href]');
    if (!link) return;
    if (e.metaKey || e.ctrlKey) window.open(link.href, '_blank', 'noopener');
    else window.location.href = link.href;
  });
})();
