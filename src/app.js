'use strict';

const $ = (s) => document.querySelector(s);

const tabsEl = $('#tabs');
const addtab = $('#addtab');
const omni = $('#omni');
const omniForm = $('#omniForm');
const lock = $('#lock');
const backBtn = $('#back');
const fwdBtn = $('#fwd');
const relBtn = $('#rel');
const scrim = $('#scrim');
const dlbtn = $('#dlbtn');
const dlbadge = $('#dlbadge');
const dllist = $('#dllist');
const menubtn = $('#menubtn');

let state = { tabs: [], active: null, canBack: false, canForward: false, downloads: [] };
const nodes = new Map();
let editing = false;
let openPanelName = null;

/* ---------- 标签 ---------- */

function makeTab(id) {
  const el = document.createElement('div');
  el.className = 'tab';
  el.dataset.id = String(id);

  const fav = document.createElement('span');
  fav.className = 'fav empty';

  const ttl = document.createElement('span');
  ttl.className = 'ttl';

  const tx = document.createElement('button');
  tx.className = 'tx';

  el.append(fav, ttl, tx);

  el.addEventListener('mousedown', (e) => {
    if (e.button === 0) { e.preventDefault(); window.q.switchTab(id); }
  });
  el.addEventListener('auxclick', (e) => {
    if (e.button === 1) { e.preventDefault(); window.q.closeTab(id); }
  });
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  tx.addEventListener('mousedown', (e) => { e.stopPropagation(); e.preventDefault(); window.q.closeTab(id); });

  return el;
}

function updateTab(el, tab, isActive) {
  el.classList.toggle('active', isActive);
  el.classList.toggle('loading', !!tab.loading);
  el.querySelector('.ttl').textContent = tab.title || '新标签页';
  el.dataset.tip = [tab.title || '新标签页', tab.url].filter(Boolean).join('  ·  ');

  const fav = el.querySelector('.fav');
  if (tab.favicon) {
    fav.classList.remove('empty');
    fav.style.backgroundImage = `url("${tab.favicon}")`;
  } else {
    fav.classList.add('empty');
    fav.style.backgroundImage = 'none';
  }
}

function renderTabs(s) {
  const seen = new Set();
  s.tabs.forEach((tab, i) => {
    seen.add(tab.id);
    let el = nodes.get(tab.id);
    if (!el) {
      el = makeTab(tab.id);
      nodes.set(tab.id, el);
      tabsEl.appendChild(el);
    }
    updateTab(el, tab, tab.id === s.active);
    const ref = tabsEl.children[i];
    if (ref && ref !== el) tabsEl.insertBefore(el, ref);
  });

  for (const [id, el] of [...nodes]) {
    if (!seen.has(id)) { el.remove(); nodes.delete(id); }
  }

  addtab.style.order = String(s.tabs.length + 1);
}

/* ---------- 地址栏 ---------- */

function pretty(u) {
  if (!u || u === 'about:blank') return '';
  // 新标签页是本地文件，地址栏留空
  if (/^file:/i.test(u) && /newtab\.html(\?|#|$)/i.test(u)) return '';
  return u.replace(/^https?:\/\//, '').replace(/\/$/, '');
}

function syncOmni() {
  if (editing) return;
  const tab = state.tabs.find((t) => t.id === state.active);
  const url = tab ? tab.url : '';
  omni.value = pretty(url);
  const insecure = url && !/^https:/i.test(url) && !/^about:|^file:/i.test(url);
  lock.classList.toggle('warn', !!insecure);
}

/* ---------- 下载 ---------- */

function renderDownloads() {
  const list = state.downloads || [];
  dlbadge.hidden = !list.some((d) => d.state === 'progressing');
  dllist.innerHTML = '';

  for (const d of [...list].reverse()) {
    const row = document.createElement('div');
    row.className = 'dl';

    const n = document.createElement('div');
    n.className = 'n';
    n.textContent = d.name || '未命名文件';

    const m = document.createElement('div');
    m.className = 'm';
    const left = document.createElement('span');
    const right = document.createElement('span');
    if (d.total > 0) {
      const pct = Math.min(100, Math.round((d.received / d.total) * 100));
      left.textContent = d.state === 'completed' ? '已完成' : pct + '%';
    } else {
      left.textContent = d.state === 'completed' ? '已完成' : '下载中';
    }
    right.textContent = fmtSize(d.total > 0 ? d.total : d.received);
    m.append(left, right);

    const p = document.createElement('div');
    p.className = 'p';
    const fill = document.createElement('i');
    const ratio = d.total > 0 ? Math.min(1, d.received / d.total) : (d.state === 'completed' ? 1 : 0.12);
    fill.style.width = (ratio * 100).toFixed(1) + '%';
    p.appendChild(fill);

    row.append(n, m, p);
    if (d.state === 'completed') {
      row.style.cursor = 'pointer';
      row.addEventListener('click', () => window.q.revealDownload(d.id));
    }
    dllist.appendChild(row);
  }
}

function fmtSize(b) {
  if (!b) return '0 B';
  const u = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  let v = b;
  while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
  return v.toFixed(v < 10 && i > 0 ? 1 : 0) + ' ' + u[i];
}

/* ---------- 面板 ---------- */

function panelEl(name) {
  return document.getElementById('panel-' + name);
}

function openPanel(name) {
  if (openPanelName === name) { closePanel(); return; }
  if (openPanelName) panelEl(openPanelName).hidden = true;
  openPanelName = name;
  panelEl(name).hidden = false;
  scrim.hidden = false;
  if (name === 'dl') renderDownloads();
  window.q.panel(true);
}

function closePanel() {
  if (!openPanelName) return;
  panelEl(openPanelName).hidden = true;
  openPanelName = null;
  scrim.hidden = true;
  window.q.panel(false);
}

/* ---------- 事件 ---------- */

addtab.addEventListener('mousedown', (e) => { e.preventDefault(); window.q.newTab(); });
backBtn.addEventListener('click', () => window.q.nav('back'));
fwdBtn.addEventListener('click', () => window.q.nav('forward'));
relBtn.addEventListener('click', () => window.q.nav('reload'));
dlbtn.addEventListener('click', () => openPanel('dl'));
menubtn.addEventListener('click', () => openPanel('menu'));
scrim.addEventListener('mousedown', closePanel);

document.getElementById('dlclear').addEventListener('click', () => {
  window.q.clearDownloads();
});

document.querySelectorAll('#panel-menu .mi').forEach((btn) => {
  btn.addEventListener('click', () => {
    const act = btn.dataset.act;
    closePanel();
    if (act === 'new') window.q.newTab();
    else if (act === 'incog') window.q.newIncognito();
    else if (act === 'devtools') window.q.devtools();
    else if (act === 'theme') window.q.theme(currentTheme === 'dark' ? 'light' : 'dark');
  });
});

/* ---------- 主题 ---------- */

const themeLabel = $('#themeLabel');
let currentTheme = 'dark';

function applyTheme(t) {
  currentTheme = t === 'light' ? 'light' : 'dark';
  document.documentElement.dataset.theme = currentTheme;
  if (themeLabel) {
    themeLabel.textContent = currentTheme === 'dark' ? '切换到浅色' : '切换到深色';
  }
}

window.q.onTheme(applyTheme);
window.q.getTheme().then(applyTheme).catch(() => applyTheme('dark'));

omni.addEventListener('focus', () => {
  editing = true;
  requestAnimationFrame(() => omni.select());
});

omni.addEventListener('blur', () => {
  editing = false;
  syncOmni();
});

omniForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const v = omni.value.trim();
  if (!v) return;
  editing = false;
  window.q.go(v);
  omni.blur();
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (openPanelName) closePanel();
    else if (editing) omni.blur();
  }
});

document.querySelectorAll('.port').forEach((p) => {
  p.addEventListener('click', (e) => {
    e.stopPropagation();
    const act = p.dataset.act;
    if (act === 'min') window.q.minimize();
    else if (act === 'max') window.q.toggleMax();
    else if (act === 'close') window.q.closeWindow();
  });
});

/* ---------- 主进程推送 ---------- */

window.q.onState((s) => {
  state = s;
  renderTabs(s);
  syncOmni();
  backBtn.classList.toggle('off', !s.canBack);
  fwdBtn.classList.toggle('off', !s.canForward);
  const tab = s.tabs.find((t) => t.id === s.active);
  omniForm.classList.toggle('loading', !!(tab && tab.loading));
  if (openPanelName === 'dl') renderDownloads();
});

window.q.onMaximized((v) => {
  document.body.classList.toggle('maximized', !!v);
});

window.q.onFocusAddress(() => {
  closePanel();
  omni.focus();
  omni.select();
});

window.q.ready();