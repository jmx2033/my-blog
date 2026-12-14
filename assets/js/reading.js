;(function () {
  'use strict';
  var article = document.getElementById('postArticle');
  var body = document.getElementById('articleBody');
  if (!article || !body) return;
  var status = document.getElementById('readingStatus');
  var toc = document.getElementById('articleTOC');
  var progress = document.getElementById('readingProgress');
  var links = toc ? Array.from(toc.querySelectorAll('a')) : [];
  var headings = links.map(function (a) {
    return document.getElementById(decodeURIComponent(a.hash.slice(1)));
  });
  var wideScreen = window.matchMedia('(min-width: 1600px)');
  function sizeTOC() { if (toc) toc.open = wideScreen.matches; }
  sizeTOC();
  wideScreen.addEventListener('change', sizeTOC);

  body.querySelectorAll('pre').forEach(function (pre, index) {
    var wrap = document.createElement('div');
    wrap.className = 'code-block';
    pre.before(wrap);
    wrap.appendChild(pre);
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'code-copy';
    button.textContent = '复制代码';
    button.setAttribute('aria-label', '复制第 ' + (index + 1) + ' 个代码块');
    button.addEventListener('click', async function () {
      var code = pre.querySelector('code') || pre;
      var originalText = '复制代码';
      var restoreLabel = '复制第 ' + (index + 1) + ' 个代码块';
      try {
        if (navigator.clipboard && window.isSecureContext) {
          await navigator.clipboard.writeText(code.textContent);
        } else {
          var input = document.createElement('textarea');
          input.value = code.textContent;
          input.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
          document.body.appendChild(input);
          try { input.select(); if (!document.execCommand('copy')) throw new Error('copy unavailable'); }
          finally { input.remove(); button.focus({ preventScroll: true }); }
        }
        button.textContent = '已复制';
        button.setAttribute('aria-label', '第 ' + (index + 1) + ' 个代码块已复制');
        if (status) status.textContent = '第 ' + (index + 1) + ' 个代码块已复制';
      } catch (e) {
        button.textContent = '复制失败';
        button.setAttribute('aria-label', '第 ' + (index + 1) + ' 个代码块复制失败');
        if (status) status.textContent = '复制失败，请选中代码后手动复制';
      }
      clearTimeout(button.feedbackTimer);
      button.feedbackTimer = setTimeout(function () {
        button.textContent = originalText;
        button.setAttribute('aria-label', restoreLabel);
      }, 1800);
    });
    wrap.appendChild(button);
  });
  var tableRegions = [];
  body.querySelectorAll('table').forEach(function (table, index) {
    var wrap = document.createElement('div');
    wrap.className = 'table-scroll';
    wrap.setAttribute('role', 'region');
    table.before(wrap);
    wrap.appendChild(table);
    tableRegions.push({ element: wrap, index: index });
  });
  function updateTableRegions() {
    tableRegions.forEach(function (item) {
      var wrap = item.element;
      var scrollable = wrap.scrollWidth > wrap.clientWidth + 1;
      wrap.tabIndex = scrollable ? 0 : -1;
      if (scrollable) {
        wrap.setAttribute('aria-label', '表格 ' + (item.index + 1) + '，可左右滚动');
      } else {
        wrap.removeAttribute('aria-label');
      }
    });
  }
  updateTableRegions();

  var scheduled = false;
  function updateReading() {
    scheduled = false;
    var rect = body.getBoundingClientRect();
    var offset = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--navbar-h')) || 64;
    var amount = Math.min(100, Math.max(0, (offset - rect.top) / Math.max(1, rect.height - window.innerHeight + offset) * 100));
    if (progress) progress.value = amount;
    var active = -1;
    headings.forEach(function (heading, index) {
      if (heading && heading.getBoundingClientRect().top <= offset + 32) active = index;
    });
    links.forEach(function (link, index) {
      if (index === active) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  }
  function scheduleReading() {
    if (!scheduled) { scheduled = true; window.requestAnimationFrame(updateReading); }
  }
  function syncLayout() {
    updateTableRegions();
    scheduleReading();
  }
  window.addEventListener('scroll', scheduleReading, { passive: true });
  window.addEventListener('resize', syncLayout);
  window.addEventListener('load', syncLayout);
  if (window.ResizeObserver) new ResizeObserver(syncLayout).observe(body);
  updateReading();
})();
