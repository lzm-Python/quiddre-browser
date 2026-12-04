'use strict';

const { app, BaseWindow, WebContentsView, ipcMain, session, shell } = require('electron');
const path = require('path');
const fs = require('fs');

const TOOLBAR_H = 96;      // 工具栏常态高度
const PANEL_H = 430;       // 打开下拉面板时工具栏占用的高度
const SEARCH = 'https://www.bing.com/search?q=';
const HOME = 'https://www.bing.com';

let win = null;
let toolbar = null;
let panelOpen = false;
let barHeight = TOOLBAR_H;

const views = new Map();   // id -> WebContentsView
const order = [];          // 显示顺序
let active = null;
let seq = 0;
const closedStack = [];    // 已关闭标签的地址，用于 Ctrl+Shift+T

const boundPartitions = new Set();
const downloads = new Map();
let dlSeq = 0;

/* ---------------- 窗口与布局 ---------------- */

function contentSize() {
  const b = win.getContentBounds();
  return { width: b.width, height: b.height };
}

function layout() {
  if (!win || win.isDestroyed() || !toolbar) return;
  const { width, height } = contentSize();
  toolbar.setBounds({ x: 0, y: 0, width, height: Math.min(barHeight, height) });
  if (active && views.has(active)) {
    const v = views.get(active).view;
    v.setBounds({ x: 0, y: TOOLBAR_H, width, height: Math.max(0, height - TOOLBAR_H) });
  }
}

function applyHeight(next) {
  if (!win || !toolbar) return;
  const { height } = contentSize();
  const target = Math.min(next, height);
  if (target !== barHeight) {
    barHeight = target;
    // 工具栏要压在页面之上，重新挂载一次保证层级
    win.contentView.removeChildView(toolbar);
    win.contentView.addChildView(toolbar);
  }
  layout();
}

function refreshHeight() {
  if (panelOpen) applyHeight(PANEL_H);
  else applyHeight(TOOLBAR_H);
}

function createWindow() {
  win = new BaseWindow({
    width: 1360,
    height: 860,
    minWidth: 940,
    minHeight: 560,
    frame: false,
    show: false,
    backgroundColor: '#060912',
    title: 'Quiddre',
    icon: (() => {
      const p = path.join(__dirname, 'src', 'icon.png');
      return fs.existsSync(p) ? p : undefined;
    })()
  });

  toolbar = new WebContentsView({
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false
    }
  });
  if (typeof toolbar.setBackgroundColor === 'function') {
    toolbar.setBackgroundColor('#00000000');
  }
  win.contentView.addChildView(toolbar);
  toolbar.webContents.loadFile(path.join(__dirname, 'src', 'index.html'));

  toolbar.webContents.on('did-finish-load', () => {
    push();
    toolbar.webContents.send('ui:maximized', win.isMaximized());
  });

  bindKeys(toolbar.webContents);

  win.on('resize', layout);
  win.on('maximize', () => send('ui:maximized', true));
  win.on('unmaximize', () => send('ui:maximized', false));
  win.on('enter-full-screen', layout);
  win.on('leave-full-screen', layout);
  win.on('closed', () => { win = null; toolbar = null; });

  win.show();
  layout();
}

function send(channel, payload) {
  if (toolbar && !toolbar.webContents.isDestroyed()) {
    toolbar.webContents.send(channel, payload);
  }
}

/* ---------------- 标签页 ---------------- */

function createTab({ url = 'about:blank', incognito = false, activateTab = true } = {}) {
  const id = ++seq;
  const partition = incognito ? `incognito-${Date.now()}` : 'persist:main';
  const sess = session.fromPartition(partition);
  bindSession(partition, sess);

  const view = new WebContentsView({
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      session: sess,
      spellcheck: false
    }
  });
  view.setBackgroundColor('#0b1020');

  const wc = view.webContents;
  const meta = { id, title: '新标签页', url: '', favicon: '', loading: false, incognito };

  const touch = () => { meta.title = meta.title || '新标签页'; push(); };

  wc.on('page-title-updated', (_e, title) => { meta.title = title || '新标签页'; push(); });
  wc.on('page-favicon-updated', (_e, icons) => { meta.favicon = icons && icons[0] ? icons[0] : ''; push(); });
  wc.on('did-start-loading', () => { meta.loading = true; push(); });
  wc.on('did-stop-loading', () => { meta.loading = false; push(); });
  wc.on('did-navigate', (_e, u) => { meta.url = u; meta.favicon = ''; touch(); });
  wc.on('did-navigate-in-page', (_e, u) => { meta.url = u; push(); });
  wc.on('did-fail-load', (_e, code) => { if (code !== -3) { meta.loading = false; push(); } });

  wc.setWindowOpenHandler(({ url: target }) => {
    if (/^https?:/i.test(target)) createTab({ url: target, incognito });
    else if (target) shell.openExternal(target);
    return { action: 'deny' };
  });

  bindKeys(wc);

  views.set(id, { view, wc, meta });
  order.push(id);
  win.contentView.addChildView(view);
  view.setVisible(false);

  if (activateTab) activate(id);
  wc.loadURL(url);
  return id;
}

function activate(id) {
  if (!views.has(id)) return;
  for (const [tid, item] of views) {
    item.view.setVisible(tid === id);
  }
  active = id;
  layout();
  push();
  const item = views.get(id);
  if (item) item.view.webContents.focus();
}

function closeTab(id) {
  const item = views.get(id);
  if (!item) return;
  const idx = order.indexOf(id);
  if (item.meta.url && !/^about:/.test(item.meta.url)) {
    closedStack.push({ url: item.meta.url, incognito: item.meta.incognito });
    if (closedStack.length > 20) closedStack.shift();
  }

  win.contentView.removeChildView(item.view);
  try { item.view.webContents.close(); } catch (_) { /* 已销毁 */ }
  views.delete(id);
  if (idx >= 0) order.splice(idx, 1);

  if (active === id) {
    active = null;
    const next = order[Math.min(idx, order.length - 1)];
    if (next) activate(next);
    else createTab({ url: HOME });
  } else {
    push();
  }
}

function reopenClosed() {
  const last = closedStack.pop();
  if (!last) return;
  createTab({ url: last.url, incognito: last.incognito });
}

function cycle(step) {
  if (order.length < 2) return;
  const i = order.indexOf(active);
  const next = order[(i + step + order.length) % order.length];
  activate(next);
}

function navigate(id, raw) {
  const item = views.get(id);
  if (!item) return;
  const target = normalize(raw);
  if (!target) return;
  item.wc.loadURL(target);
  item.view.webContents.focus();
}

function normalize(raw) {
  const s = String(raw || '').trim();
  if (!s) return null;
  if (/^(https?|file|about|chrome|view-source):/i.test(s)) return s;
  if (/^localhost(:\d+)?(\/|$)/i.test(s)) return 'http://' + s;
  if (/^\d{1,3}(\.\d{1,3}){3}(:\d+)?(\/|$)/.test(s)) return 'http://' + s;
  if (!/\s/.test(s) && /^[^\s/]+\.[^\s/]{2,}/.test(s)) return 'https://' + s;
  return SEARCH + encodeURIComponent(s);
}

function canGoBack(wc) {
  return wc.navigationHistory && wc.navigationHistory.canGoBack
    ? wc.navigationHistory.canGoBack()
    : wc.canGoBack();
}

function canGoForward(wc) {
  return wc.navigationHistory && wc.navigationHistory.canGoForward
    ? wc.navigationHistory.canGoForward()
    : wc.canGoForward();
}

function navAction(action) {
  const item = views.get(active);
  if (!item) return;
  const wc = item.wc;
  if (action === 'back' && canGoBack(wc)) wc.navigationHistory.goBack ? wc.navigationHistory.goBack() : wc.goBack();
  else if (action === 'forward' && canGoForward(wc)) wc.navigationHistory.goForward ? wc.navigationHistory.goForward() : wc.goForward();
  else if (action === 'reload') wc.reload();
  else if (action === 'stop') wc.stop();
}

function push() {
  const tabs = order.map((id) => {
    const item = views.get(id);
    return item ? { ...item.meta } : null;
  }).filter(Boolean);
  const item = views.get(active);
  send('ui:state', {
    tabs,
    active,
    maximized: win ? win.isMaximized() : false,
    canBack: item ? canGoBack(item.wc) : false,
    canForward: item ? canGoForward(item.wc) : false,
    downloads: [...downloads.values()]
  });
}

/* ---------------- 会话：权限与下载 ---------------- */

function bindSession(partition, sess) {
  if (boundPartitions.has(partition)) return;
  boundPartitions.add(partition);

  sess.setPermissionRequestHandler((_wc, permission, callback) => {
    // 浏览器默认拒绝敏感权限，需要时在这里加白名单
    callback(permission === 'fullscreen');
  });

  sess.on('will-download', (_e, item) => {
    const id = 'dl' + (++dlSeq);
    const rec = {
      id,
      name: item.getFilename(),
      received: 0,
      total: item.getTotalBytes(),
      state: 'progressing',
      path: ''
    };
    downloads.set(id, rec);
    push();

    item.on('updated', (_evt, state) => {
      rec.received = item.getReceivedBytes();
      rec.total = item.getTotalBytes();
      rec.state = state === 'interrupted' ? 'interrupted' : 'progressing';
      push();
    });

    item.on('done', (_evt, state) => {
      rec.state = state === 'completed' ? 'completed' : (state === 'cancelled' ? 'cancelled' : 'interrupted');
      rec.path = item.getSavePath();
      push();
    });
  });
}

/* ---------------- 键盘 ---------------- */

function bindKeys(wc) {
  wc.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    const ctrl = input.control || input.meta;
    const key = (input.key || '').toLowerCase();

    if (ctrl && key === 't' && !input.shift) { event.preventDefault(); createTab({ url: HOME }); }
    else if (ctrl && key === 't' && input.shift) { event.preventDefault(); reopenClosed(); }
    else if (ctrl && key === 'w') { event.preventDefault(); if (active) closeTab(active); }
    else if (ctrl && key === 'n') { event.preventDefault(); createTab({ url: HOME, incognito: true }); }
    else if (ctrl && key === 'l') { event.preventDefault(); send('ui:focus-address'); }
    else if (ctrl && key === 'r') { event.preventDefault(); navAction('reload'); }
    else if (key === 'f5') { event.preventDefault(); navAction('reload'); }
    else if (key === 'f12') { event.preventDefault(); wc.toggleDevTools(); }
    else if (ctrl && key === 'tab') { event.preventDefault(); cycle(input.shift ? -1 : 1); }
    else if (ctrl && (key === '=' || key === '+')) { event.preventDefault(); wc.setZoomLevel(Math.min(wc.getZoomLevel() + 0.5, 5)); }
    else if (ctrl && key === '-') { event.preventDefault(); wc.setZoomLevel(Math.max(wc.getZoomLevel() - 0.5, -5)); }
    else if (ctrl && key === '0') { event.preventDefault(); wc.setZoomLevel(0); }
  });
}

/* ---------------- IPC ---------------- */

ipcMain.on('ui:ready', () => { push(); send('ui:maximized', win.isMaximized()); });
ipcMain.on('ui:panel', (_e, open) => { panelOpen = !!open; refreshHeight(); });

ipcMain.on('tab:new', () => createTab({ url: HOME }));
ipcMain.on('tab:new-incognito', () => createTab({ url: HOME, incognito: true }));
ipcMain.on('tab:close', (_e, id) => closeTab(id));
ipcMain.on('tab:switch', (_e, id) => activate(id));

ipcMain.on('nav:go', (_e, input) => navigate(active, input));
ipcMain.on('nav:action', (_e, action) => navAction(action));

ipcMain.on('win:minimize', () => win && win.minimize());
ipcMain.on('win:toggle-max', () => {
  if (!win) return;
  win.isMaximized() ? win.unmaximize() : win.maximize();
  setTimeout(layout, 60);
});
ipcMain.on('win:close', () => win && win.close());

ipcMain.on('dl:reveal', (_e, id) => {
  const rec = downloads.get(id);
  if (rec && rec.path) shell.showItemInFolder(rec.path);
});
ipcMain.on('dl:clear', () => { downloads.clear(); push(); });
ipcMain.on('app:devtools', () => {
  const item = views.get(active);
  if (item) item.wc.toggleDevTools();
});

/* ---------------- 生命周期 ---------------- */

app.whenReady().then(() => {
  createWindow();
  createTab({ url: HOME });

  app.on('activate', () => {
    if (!win) createWindow();
  });
});

app.on('window-all-closed', () => {
  app.quit();
});
