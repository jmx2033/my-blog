// Run against the exact script referenced by a clean Hugo build, without network or a browser profile.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = process.argv[2] || 'public';
const read = file => readFileSync(path.join(root, file), 'utf8');
const html = read('index.html');
const data = [...html.matchAll(/<script(?: [^>]*)?>([\s\S]*?)<\/script>/gi)].find(m => m[1].includes('__PLAYLIST__'))[1];
const source = read(html.match(/<script [^>]*src=["']?\/(js\/[^"' >]+\.js)/i)[1]);
const searchURL = html.match(/data-index=["']?([^"' >]+)/)[1];
const searchData = JSON.parse(read(searchURL.slice(1)));
const tick = () => new Promise(resolve => setImmediate(resolve));

function element(values = {}) {
  const handlers = {};
  return Object.assign({
    style: {setProperty() {}}, dataset: {}, classList: {add() {}, remove() {}, toggle() {}},
    querySelectorAll: () => [], querySelector: () => null,
    addEventListener(k, f) { (handlers[k] ||= new Set()).add(f); },
    removeEventListener(k, f) { handlers[k]?.delete(f); },
    fire(k, event = {}) { handlers[k]?.forEach(fn => fn({target: this, preventDefault() {}, ...event})); },
    setAttribute(k, v) { this[k] = v; }, getAttribute(k) { return this[k] ?? null; },
    removeAttribute(k) { delete this[k]; }, hasAttribute(k) { return k in this; },
    contains(t) { return t === this; }, focus() { this.focused = true; },
    getBoundingClientRect() { return {width: 44, height: 44, left: parseInt(this.style.left) || 60, top: 100}; }
  }, values);
}

function page({blocked, reduce, refusePlay, dataSaver, hidden, storedPause, searchFail} = {}) {
  const idle = [], requests = [];
  const bars = [element({value:0}), element({value:0})];
  const play = element(), next = element(), announce = element({dataset: {closable: 'true'}});
  const video = element({querySelectorAll: () => [element({'data-src':'/test.mp4'})], load() { this.loaded = true; },
    play() { this.paused = false; return Promise.resolve(); }, pause() { this.paused = true; }});
  const ids = {displayBall: element(), displayPanel: element({hidden: ''}), navSearchBtn: element(),
    searchInput: element({value: ''}), searchResults: element(), searchPanel: element({hidden: '', 'data-index':searchURL}),
    gbName: element({value:'user'}), gbMessage: element({value:'one'}), gbSubmit: element(), gbHint: element(),
    guestbookForm: element({'data-key':'stub', reset() { ids.gbMessage.value = ''; }})};
  const document = element({readyState:'complete', documentElement: element(), hidden:!!hidden,
    getElementById: id => ids[id] || null,
    querySelector: s => ({'.announce-card':announce, 'video.bg-video':video}[s] || null),
    querySelectorAll: s => s === '[data-role="play"]' ? [play] : s === '[data-role="next"]' ? [next] : s === '[data-role="progress"]' ? bars : []});
  const window = element({innerWidth:390, innerHeight:844, requestIdleCallback: f => idle.push(f),
    matchMedia: () => element({matches:!!reduce}), requestAnimationFrame: f => idle.push(f)});
  const audio = element({paused:true, plays:0, play() {
    this.plays++;
    if (refusePlay && this.plays === 1) return Promise.reject(new Error('gesture required'));
    this.paused = false; return Promise.resolve();
  }, pause() { this.paused = true; }});
  const storage = new Map(storedPause ? [['hb_music_paused', '1']] : []);
  const localStorage = {getItem(k) { if (blocked) throw new Error('storage denied');
    return storage.get(k) ?? (k === 'hb_widget_pos' ? JSON.stringify({ball:{l:1200,t:100}}) : null); },
    setItem(k, value) { if (blocked) throw new Error('storage denied'); storage.set(k, value); }};
  const fetch = async (url, opts) => { requests.push({url, body:opts?.body}); return {ok:!(searchFail && requests.length === 1), json:async () => url === searchURL ? searchData : ({success:true})}; };
  const context = vm.createContext({window, document, navigator:{connection:element({saveData:!!dataSaver})}, localStorage, sessionStorage:localStorage,
    Audio:function () { return audio; }, fetch, location:{href:'mock'}, setTimeout, clearTimeout, AbortController, console});
  vm.runInContext(data, context);
  vm.runInContext(source, context, {timeout:1500});
  return {ids, audio, bars, play, next, document, window, video, requests, flush: () => idle.splice(0).forEach(f => f())};
}

test('blocked storage still initializes search', () => {
  const {ids} = page({blocked:true}); ids.navSearchBtn.fire('click');
  assert.equal(ids.searchPanel.hasAttribute('hidden'), false);
});
test('success preserves edits made while sending, then clears unchanged drafts', async () => {
  const {ids, requests} = page(); ids.guestbookForm.fire('submit'); ids.gbMessage.value = 'two';
  await tick(); assert.equal(JSON.parse(requests[0].body).message, 'one'); assert.equal(ids.gbMessage.value, 'two');
  ids.guestbookForm.fire('submit'); await tick(); assert.equal(ids.gbMessage.value, ''); assert.equal(ids.gbSubmit.disabled, false);
});
test('pausing or selecting a track before idle takes precedence', async () => {
  const p = page(); p.play.fire('click'); await tick(); p.play.fire('click'); const song = p.audio.src;
  p.flush(); await tick(); assert.equal(p.audio.paused, true); assert.equal(p.audio.src, song);
  const q = page(); q.next.fire('click'); const chosen = q.audio.src; q.flush(); await tick();
  assert.equal(q.audio.src, chosen); assert.equal(q.audio.plays, 1);
});
test('autoplay fallback stops listening after manual control', async () => {
  const p = page({refusePlay:true}); p.flush(); await tick(); p.play.fire('click'); await tick(); p.play.fire('click');
  p.document.fire('click'); await tick(); assert.equal(p.audio.paused, true);
});
test('restored settings control stays inside the viewport', () => {
  const p = page(); const left = () => p.ids.displayBall.getBoundingClientRect().left;
  assert.ok(left() <= 346); p.window.innerWidth = 320; p.window.fire('resize'); assert.ok(left() <= 276);
});
test('reduced motion skips video loading', () => {
  const p = page({reduce:true}); p.flush(); assert.ok(!p.video.loaded);
});
test('opening search again preserves the visible query and Escape restores focus', async () => {
  const {ids,document} = page(); ids.navSearchBtn.fire('click'); ids.searchInput.value = 'no-such-article-98765';
  ids.searchInput.fire('input'); await tick(); const first = ids.searchResults.innerHTML;
  assert.match(first, /search-empty/); document.fire('keydown', {key:'Escape'}); ids.navSearchBtn.fire('click'); await tick();
  assert.equal(ids.searchResults.innerHTML, first); assert.equal(ids.navSearchBtn.focused, true);
});

test('keyboard range seeks and synchronizes both progress controls', () => {
  const p = page(); p.audio.duration = 200; p.audio.currentTime = 0;
  p.audio.fire('loadedmetadata'); assert.equal(p.bars[0].disabled, false);
  p.bars[0].value = 25; p.bars[0].fire('input');
  assert.equal(p.audio.currentTime, 50); assert.equal(p.bars[1].value, 25);
  assert.equal(p.bars[1]['aria-valuetext'], '0:50 / 3:20');
});
test('settings Escape closes panel and returns focus', () => {
  const p = page(); p.ids.displayBall.fire('click');
  assert.equal(p.ids.displayBall['aria-expanded'], 'true');
  p.document.fire('keydown', {key:'Escape'});
  assert.equal(p.ids.displayPanel.hasAttribute('hidden'), true);
  assert.equal(p.ids.displayBall['aria-expanded'], 'false');
  assert.equal(p.ids.displayBall.focused, true);
});

test('search index loads on demand once and includes full article content', async () => {
  const p = page(); assert.equal(p.requests.length, 0);
  p.ids.navSearchBtn.fire('click'); await tick();
  for (const term of ['Cloudflare', 'Docker', 'Web3Forms']) {
    p.ids.searchInput.value = term; p.ids.searchInput.fire('input'); await tick();
    assert.ok(!p.ids.searchResults.innerHTML.includes('search-empty'), term);
  }
  p.ids.navSearchBtn.fire('click'); p.ids.navSearchBtn.fire('click'); await tick();
  assert.equal(p.requests.filter(r => r.url === searchURL).length, 1);
});

test('data saver prevents automatic media requests but allows deliberate playback', async () => {
  const p = page({dataSaver:true}); p.flush(); await tick();
  assert.ok(!p.video.loaded); assert.ok(!p.audio.src); assert.equal(p.audio.plays, 0);
  p.play.fire('click'); await tick(); assert.equal(p.audio.paused, false);
});
test('hidden pages defer video and autoplay, and background video pauses on hide', async () => {
  const p = page({hidden:true}); p.flush(); await tick();
  assert.ok(!p.video.loaded); assert.equal(p.audio.plays, 0);
  p.document.hidden = false; p.document.fire('visibilitychange'); await tick();
  assert.equal(p.video.loaded, true); assert.equal(p.video.paused, false);
  p.document.hidden = true; p.document.fire('visibilitychange'); assert.equal(p.video.paused, true);
});
test('saved pause preference prevents autoplay until a deliberate play', async () => {
  const p = page({storedPause:true}); p.flush(); await tick(); assert.equal(p.audio.plays, 0);
  p.play.fire('click'); await tick(); assert.equal(p.audio.paused, false);
});
test('failed index requests can retry on reopen', async () => {
  const p = page({searchFail:true}); p.ids.navSearchBtn.fire('click'); await tick();
  assert.match(p.ids.searchResults.innerHTML, /搜索暂时不可用/);
  p.ids.navSearchBtn.fire('click'); p.ids.navSearchBtn.fire('click'); await tick();
  assert.ok(!p.ids.searchResults.innerHTML.includes('搜索暂时不可用'));
  assert.equal(p.requests.length, 2);
});
