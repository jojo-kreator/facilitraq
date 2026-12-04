const { app, BrowserWindow, protocol, net, shell, session } = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');

const WEB = path.join(__dirname, '..', 'web');
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

const openOutside = url => { if (/^(https:|tel:|mailto:)/.test(url)) shell.openExternal(url); };

function createWindow() {
  const win = new BrowserWindow({
    width: 1280, height: 820, minWidth: 380, minHeight: 600,
    backgroundColor: '#121a3d', autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  win.webContents.setWindowOpenHandler(({ url }) => { openOutside(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('app://facilitraq/')) { e.preventDefault(); openOutside(url); }
  });
  win.loadURL('app://facilitraq/index.html');
}

app.whenReady().then(() => {
  protocol.handle('app', request => {
    const file = path.join(WEB, decodeURIComponent(new URL(request.url).pathname));
    if (!file.startsWith(WEB + path.sep)) return new Response('Not found', { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
  // The only device permission the app needs is the camera, for scanning labels.
  session.defaultSession.setPermissionRequestHandler((wc, permission, allow) =>
    allow(permission === 'media' || permission === 'clipboard-sanitized-write'));
  createWindow();
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
