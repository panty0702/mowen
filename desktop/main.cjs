const { app, BrowserWindow, protocol, ipcMain, safeStorage, shell, dialog, Menu } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');
const { DesktopStore, atomicWrite } = require('./store.cjs');
const backend = require('../desktop-dist/backend.cjs');
const ORIGIN = 'mowen://app';
const test = process.env.MOWEN_DESKTOP_TEST === '1';
if (test && process.env.MOWEN_TEST_DATA) app.setPath('userData', path.resolve(process.env.MOWEN_TEST_DATA));
app.setName('Mowen');
app.disableHardwareAcceleration();
app.setAppUserModelId('com.mowen.desktop');
protocol.registerSchemesAsPrivileged([{ scheme: 'mowen', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }]);
let window, store, closing = false, closeTimer, allowClose = false;
let connectionQueue = Promise.resolve();
const trustedUrl = url => { try { const u = new URL(url); return u.protocol === 'mowen:' && u.host === 'app' && u.pathname === '/'; } catch { return false; } };
function trusted(event) {
  if (!window || event.sender !== window.webContents || event.senderFrame !== window.webContents.mainFrame || !trustedUrl(event.senderFrame.url)) throw Error('Untrusted sender');
}
function handle(channel, fn) {
  ipcMain.handle(channel, async (event, ...args) => { trusted(event); return fn(...args); });
}
async function external(url) {
  try {
    const u = new URL(url);
    if (!['https:', 'http:'].includes(u.protocol) || u.username || u.password) return;
    const { response } = await dialog.showMessageBox(window, { type: 'question', title: '打开外部网站', message: `在浏览器中打开 ${u.hostname}？`, detail: '墨文不会自动提交小说内容或登录凭据。', buttons: ['取消', '打开'], defaultId: 0, cancelId: 0 });
    if (response === 1) await shell.openExternal(u.href);
  } catch {}
}
async function finishClose(ok) {
  clearTimeout(closeTimer);
  if (!closing) return;
  if (!ok) {
    const { response } = await dialog.showMessageBox(window, { type: 'warning', title: '尚未完成保存', message: '最后一次保存未完成。返回墨文检查或导出备份，避免丢失最新内容。', buttons: ['返回墨文', '仍然退出'], defaultId: 0, cancelId: 0 });
    if (response !== 1) { closing = false; return; }
  }
  await store.flush(); await connectionQueue;
  allowClose = true;
  window.close();
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if(window) { if(window.isMinimized()) window.restore(); window.show(); window.focus(); } });
  app.whenReady().then(async () => {
    const directory = path.join(app.getPath('userData'), 'data');
    store = new DesktopStore(directory, backend.WorkspaceSchema);
    const credentials = path.join(directory, 'connections.enc');
    handle('workspace:read', () => store.read());
    handle('workspace:write', data => store.write(data));
    handle('workspace:prepare-restore', async () => {
      if (store.writable) return;
      const { response } = await dialog.showMessageBox(window, { type: 'warning', title: '恢复作品库', message: '使用所选备份恢复作品库？', detail: '损坏的原文件将保留在数据目录中。', buttons: ['取消', '恢复'], defaultId: 0, cancelId: 0 });
      if (response !== 1) throw Error('已取消恢复');
      await store.prepareRestore();
    });
    handle('connections:read', async () => {
      let encrypted; try { encrypted = await fs.readFile(credentials); } catch(e) { if(e.code === 'ENOENT') return null; throw e; }
      if (!safeStorage.isEncryptionAvailable()) throw Error('系统加密服务不可用');
      return backend.ConnectionsSchema.parse(JSON.parse(safeStorage.decryptString(encrypted)));
    });
    handle('connections:write', data => {
      const value = backend.ConnectionsSchema.parse(data);
      if (!safeStorage.isEncryptionAvailable()) throw Error('系统加密服务不可用，未以明文保存密钥');
      const encrypted = safeStorage.encryptString(JSON.stringify(value));
      const next = connectionQueue.then(() => atomicWrite(credentials, encrypted));
      connectionQueue = next.catch(() => {}); return next;
    });
    handle('desktop:info', async () => ({ version: app.getVersion(), directory, encrypted: safeStorage.isEncryptionAvailable(), backups: (await store.backupFiles()).length }));
    handle('desktop:backup', () => store.backupNow());
    handle('desktop:folder', async () => { const error = await shell.openPath(directory); if(error) throw Error('无法打开数据目录'); });
    ipcMain.on('desktop:close-ready', (event, ok) => { try { trusted(event); } catch { return; } void finishClose(ok === true); });
    const assets = path.resolve(__dirname, '../desktop-dist/renderer');
    protocol.handle('mowen', async request => {
      const url = new URL(request.url);
      if (url.host !== 'app') return new Response('Forbidden', { status: 403 });
      if (url.pathname.startsWith('/api/')) {
        if (request.method !== 'POST' || request.headers.get('origin') !== ORIGIN) return new Response('Forbidden', { status: 403 });
        const handler = url.pathname === '/api/ai' ? backend.ai : url.pathname === '/api/cover' ? backend.cover : null;
        if (!handler) return new Response('Not found', { status: 404 });
        // Reuse the same validated local handlers without exposing a listening port.
        const local = new Request('http://127.0.0.1' + url.pathname, { method: 'POST', headers: { origin: 'http://127.0.0.1', 'content-type': request.headers.get('content-type') || '' }, body: await request.text(), signal: request.signal });
        return handler(local);
      }
      if (request.method !== 'GET') return new Response('Method not allowed', { status: 405 });
      let decoded; try { decoded = decodeURIComponent(url.pathname); } catch { return new Response('Bad path', { status: 400 }); }
      const file = path.resolve(assets, '.' + (decoded === '/' ? '/index.html' : decoded));
      const relative = path.relative(assets, file);
      if (!relative || relative.startsWith('..') || path.isAbsolute(relative) || decoded.includes('\\') || decoded.includes(':')) return new Response('Forbidden', { status: 403 });
      try {
        const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
        types['.wasm'] = 'application/wasm';
        return new Response(await fs.readFile(file), { headers: { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff' } });
      } catch { return new Response('Not found', { status: 404 }); }
    });
    window = new BrowserWindow({ width: 1440, height: 960, minWidth: 860, minHeight: 620, show: false, title: '墨文', backgroundColor: '#ffffff', icon: path.join(__dirname, 'icon.png'), webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true, devTools: test || !app.isPackaged } });
    window.removeMenu();
    Menu.setApplicationMenu(null);
    window.webContents.setWindowOpenHandler(({ url }) => { void external(url); return { action: 'deny' }; });
    window.webContents.on('will-navigate', (event, url) => { if(!trustedUrl(url)) { event.preventDefault(); void external(url); } });
    window.webContents.on('will-attach-webview', event => event.preventDefault());
    window.webContents.session.setPermissionRequestHandler((_web, permission, callback) => callback(permission === 'clipboard-sanitized-write'));
    window.webContents.session.setPermissionCheckHandler((_web, permission, origin) => permission === 'clipboard-sanitized-write' && origin === ORIGIN);
    window.on('close', event => {
      if (allowClose) return;
      event.preventDefault();
      if (closing) return;
      closing = true;
      window.webContents.send('desktop:prepare-close');
      closeTimer = setTimeout(() => void finishClose(false), 15000);
    });
    window.once('ready-to-show', () => { if (!test) window.show(); });
    await window.loadURL(ORIGIN + '/');
  }).catch(async error => {
    const code = typeof error.code === 'string' ? error.code.slice(0, 40) : 'STARTUP_ERROR';
    try { await fs.mkdir(app.getPath('userData'), { recursive: true }); await fs.writeFile(path.join(app.getPath('userData'), 'startup-diagnostic.json'), JSON.stringify({ date: new Date().toISOString(), version: app.getVersion(), platform: process.platform, electron: process.versions.electron, code }, null, 2)); } catch {}
    if(test) console.error(error);
    else dialog.showErrorBox('墨文启动失败', `错误代码：${code}。请反馈此错误并保留数据目录，原有作品不会被删除。`);
    app.exit(1);
  });
  app.on('window-all-closed', () => app.quit());
}
