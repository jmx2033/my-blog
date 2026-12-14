;(function () {
  'use strict';
  var button = document.getElementById('navSearchBtn');
  var panel = document.getElementById('searchPanel');
  var input = document.getElementById('searchInput');
  var results = document.getElementById('searchResults');
  if (!button || !panel || !input || !results) return;
  var indexPromise;
  var revision = 0;
  function escape(s) {
    return String(s || '').replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function loadIndex() {
    if (!indexPromise) {
      indexPromise = fetch(panel.getAttribute('data-index')).then(function (r) {
        if (!r.ok) throw new Error('index unavailable');
        return r.json();
      }).then(function (data) {
        if (!Array.isArray(data)) throw new Error('invalid index');
        return data;
      }).catch(function (e) { indexPromise = null; throw e; });
    }
    return indexPromise;
  }
  async function render() {
    var request = ++revision;
    results.setAttribute('aria-busy', 'true');
    results.innerHTML = '<li class="search-empty">正在加载文章索引……</li>';
    try {
      var posts = await loadIndex();
      if (request !== revision) return;
      var terms = input.value.normalize('NFKC').trim().toLowerCase().split(/\s+/).filter(Boolean);
      var matched = posts.map(function (post) {
        var fields = [[post.title, 10], [(post.tags || []).join(' '), 7], [post.subtitle, 5], [post.summary, 3], [post.content, 1]];
        var score = 0;
        var all = terms.every(function (term) {
          var best = 0;
          fields.forEach(function (field) { if (String(field[0] || '').toLowerCase().includes(term)) best = Math.max(best, field[1]); });
          score += best;
          return best > 0;
        });
        return {post:post, score:all ? score : -1};
      }).filter(function (item) { return item.score >= 0; }).sort(function (a, b) { return b.score - a.score; });
      results.innerHTML = matched.length ? matched.slice(0, terms.length ? 8 : 5).map(function (item) {
        var p = item.post;
        return '<li><a href="' + escape(p.url) + '"><span class="sr-title">' + escape(p.title) +
          '</span><span class="sr-date">' + escape(p.date) + '</span><span class="sr-summary">' + escape(p.summary) + '</span></a></li>';
      }).join('') : '<li class="search-empty">没有找到相关内容。</li>';
    } catch (e) {
      if (request === revision) results.innerHTML = '<li class="search-empty">搜索暂时不可用，请稍后重新打开搜索重试。</li>';
    } finally {
      if (request === revision) results.setAttribute('aria-busy', 'false');
    }
  }
  function close() {
    panel.setAttribute('hidden', '');
    button.setAttribute('aria-expanded', 'false');
  }
  button.addEventListener('click', function () {
    if (panel.hasAttribute('hidden')) {
      panel.removeAttribute('hidden');
      button.setAttribute('aria-expanded', 'true');
      render();
      input.focus();
    } else close();
  });
  input.addEventListener('input', render);
  document.addEventListener('click', function (e) { if (!panel.contains(e.target) && !button.contains(e.target)) close(); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !panel.hasAttribute('hidden')) { close(); button.focus(); }
  });
})();
