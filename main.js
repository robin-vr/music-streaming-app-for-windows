// Sonora - main process
const { app, BrowserWindow, ipcMain, dialog, shell, globalShortcut, nativeImage, protocol } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { Readable } = require('stream');
const mm = require('music-metadata');

const AUDIO_EXT = ['.mp3', '.m4a', '.aac', '.flac', '.wav', '.ogg', '.oga', '.opus', '.webm', '.wma'];

// One privileged origin for the UI, the audio and the artwork, so Web Audio
// (equalizer / visualizer) and canvas colour sampling are same-origin.
protocol.registerSchemesAsPrivileged([{ scheme: 'sonora', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } }]);

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.flac': 'audio/flac', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.oga': 'audio/ogg', '.opus': 'audio/ogg', '.webm': 'audio/webm', '.wma': 'audio/x-ms-wma' };

function serveFile(filePath, request) {
  let st;
  try { st = fs.statSync(filePath); } catch { return new Response('Not found', { status: 404 }); }
  const type = MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
  const cors = { 'Access-Control-Allow-Origin': '*' };
  const range = request.headers.get('range');
  const m = range && range.match(/bytes=(\d*)-(\d*)/);
  if (m) {
    let start = m[1] ? parseInt(m[1], 10) : 0;
    let end = m[2] ? parseInt(m[2], 10) : st.size - 1;
    if (!m[1] && m[2]) { start = st.size - parseInt(m[2], 10); end = st.size - 1; }
    end = Math.min(end, st.size - 1);
    if (start > end || start >= st.size) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${st.size}`, ...cors } });
    return new Response(Readable.toWeb(fs.createReadStream(filePath, { start, end })), {
      status: 206,
      headers: { 'Content-Type': type, 'Content-Length': String(end - start + 1), 'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Accept-Ranges': 'bytes', ...cors }
    });
  }
  return new Response(Readable.toWeb(fs.createReadStream(filePath)), { status: 200, headers: { 'Content-Type': type, 'Content-Length': String(st.size), 'Accept-Ranges': 'bytes', ...cors } });
}

function safeJoin(root, rel) {
  const p = path.normalize(path.join(root, rel));
  return p.startsWith(root) ? p : null;
}

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', (_e, argv) => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); importArgs(argv); } });

// Files/folders passed on the command line (e.g. "Open with Sonora") get added to the library
async function importArgs(argv) {
  const paths = argv.slice(1).filter(a => !a.startsWith('-') && a !== '.' && path.resolve(a) !== __dirname && fs.existsSync(a) && (fs.statSync(a).isDirectory() || AUDIO_EXT.includes(path.extname(a).toLowerCase())));
  if (!paths.length) return;
  const r = await importPaths(paths);
  if (win) win.webContents.send('library-changed', r);
}

let win;
let dataDir, musicDir, artDir, dbFile;
let db = { tracks: [], playlists: [], liked: [], history: [], settings: {} };

function initStorage() {
  dataDir = path.join(app.getPath('userData'), 'library');
  musicDir = path.join(dataDir, 'music');
  artDir = path.join(dataDir, 'art');
  dbFile = path.join(dataDir, 'library.json');
  fs.mkdirSync(musicDir, { recursive: true });
  fs.mkdirSync(artDir, { recursive: true });
  if (fs.existsSync(dbFile)) {
    try { db = Object.assign(db, JSON.parse(fs.readFileSync(dbFile, 'utf8'))); }
    catch (e) { fs.copyFileSync(dbFile, dbFile + '.bak'); }
  }
}

let saveTimer = null;
function saveDb() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const tmp = dbFile + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(db));
    fs.renameSync(tmp, dbFile);
  }, 150);
}

function publicTrack(t) {
  return { ...t, url: 'sonora://media/' + encodeURIComponent(t.file), art: t.artFile ? 'sonora://art/' + encodeURIComponent(t.artFile) : null };
}

function collectAudioFiles(p, out = []) {
  let st;
  try { st = fs.statSync(p); } catch { return out; }
  if (st.isDirectory()) {
    for (const f of fs.readdirSync(p)) collectAudioFiles(path.join(p, f), out);
  } else if (AUDIO_EXT.includes(path.extname(p).toLowerCase())) out.push(p);
  return out;
}

async function importFile(src) {
  const buf = fs.readFileSync(src);
  const hash = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 16);
  if (db.tracks.some(t => t.hash === hash)) return { skipped: true };

  let meta = { common: {}, format: {} };
  try { meta = await mm.parseFile(src, { duration: true }); } catch { /* unreadable tags */ }
  const c = meta.common || {};
  const id = crypto.randomUUID();
  const ext = path.extname(src).toLowerCase();
  const file = id + ext;
  fs.copyFileSync(src, path.join(musicDir, file));

  let artFile = null;
  const pic = c.picture && c.picture[0];
  if (pic && pic.data) {
    const aext = (pic.format || '').includes('png') ? '.png' : '.jpg';
    artFile = id + aext;
    fs.writeFileSync(path.join(artDir, artFile), pic.data);
  }

  const base = path.basename(src, ext);
  let title = c.title, artist = c.artist;
  if (!title) {
    // "Artist - Title" filename convention
    const m = base.match(/^(.+?)\s+-\s+(.+)$/);
    if (m && !artist) { artist = m[1]; title = m[2]; } else title = base;
  }
  let lyrics = Array.isArray(c.lyrics) ? c.lyrics.map(l => (typeof l === 'string' ? l : l.text || '')).join('\n') : '';

  // a sidecar "song.lrc" next to the audio file gives synced lyrics
  const lrc = path.join(path.dirname(src), base + '.lrc');
  if (fs.existsSync(lrc)) { try { lyrics = fs.readFileSync(lrc, 'utf8'); } catch { } }

  const track = {
    id, hash, file, artFile,
    title: title.trim(),
    artist: (artist || 'Unknown Artist').trim(),
    album: (c.album || 'Unknown Album').trim(),
    albumArtist: c.albumartist || artist || 'Unknown Artist',
    genre: (c.genre && c.genre[0]) || '',
    year: c.year || null,
    trackNo: (c.track && c.track.no) || null,
    duration: meta.format.duration || 0,
    lyrics,
    addedAt: Date.now(),
    plays: 0,
    lastPlayed: null
  };
  db.tracks.push(track);
  return { track };
}

async function importPaths(paths) {
  const files = paths.flatMap(p => collectAudioFiles(p));
  let added = 0, skipped = 0;
  for (let i = 0; i < files.length; i++) {
    const r = await importFile(files[i]).catch(() => ({ skipped: true }));
    if (r.track) added++; else skipped++;
    win && win.webContents.send('import-progress', { done: i + 1, total: files.length, name: path.basename(files[i]) });
  }
  saveDb();
  return { added, skipped, total: files.length };
}

function createWindow() {
  win = new BrowserWindow({
    width: 1320, height: 840, minWidth: 900, minHeight: 600,
    backgroundColor: '#000000',
    title: 'Sonora',
    icon: path.join(__dirname, 'build', 'icon.png'),
    frame: false,
    titleBarStyle: 'hidden',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      webSecurity: true
    }
  });
  win.loadURL('sonora://app/index.html');
  win.on('maximize', () => win.webContents.send('window-state', 'max'));
  win.on('unmaximize', () => win.webContents.send('window-state', 'normal'));
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });

  // Thumbnail toolbar buttons on the Windows taskbar
  win.once('ready-to-show', updateThumbar);
  win.webContents.once('did-finish-load', () => importArgs(process.argv));
}

function icon(name) {
  const p = path.join(__dirname, 'src', 'icons', name + '.png');
  return fs.existsSync(p) ? nativeImage.createFromPath(p) : nativeImage.createEmpty();
}
let isPlaying = false;
function updateThumbar() {
  if (process.platform !== 'win32' || !win) return;
  win.setThumbarButtons([
    { tooltip: 'Previous', icon: icon('prev'), click: () => win.webContents.send('media-cmd', 'prev') },
    { tooltip: isPlaying ? 'Pause' : 'Play', icon: icon(isPlaying ? 'pause' : 'play'), click: () => win.webContents.send('media-cmd', 'toggle') },
    { tooltip: 'Next', icon: icon('next'), click: () => win.webContents.send('media-cmd', 'next') }
  ]);
}

app.whenReady().then(() => {
  initStorage();
  const srcDir = path.join(__dirname, 'src');
  protocol.handle('sonora', (request) => {
    const u = new URL(request.url);
    const rel = decodeURIComponent(u.pathname).replace(/^\/+/, '');
    const root = u.host === 'media' ? musicDir : u.host === 'art' ? artDir : u.host === 'app' ? srcDir : null;
    const p = root && safeJoin(root, rel);
    return p ? serveFile(p, request) : new Response('Not found', { status: 404 });
  });
  createWindow();
  // Media keys work even when the window is not focused
  const keys = { MediaPlayPause: 'toggle', MediaNextTrack: 'next', MediaPreviousTrack: 'prev', MediaStop: 'stop' };
  for (const [k, cmd] of Object.entries(keys)) {
    try { globalShortcut.register(k, () => win && win.webContents.send('media-cmd', cmd)); } catch { }
  }
});
app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  if (saveTimer) { clearTimeout(saveTimer); fs.writeFileSync(dbFile, JSON.stringify(db)); }
});
app.on('window-all-closed', () => app.quit());

// ---------- IPC ----------
ipcMain.handle('db:get', () => ({ ...db, tracks: db.tracks.map(publicTrack) }));

ipcMain.handle('import:dialog', async (_e, kind) => {
  const r = await dialog.showOpenDialog(win, kind === 'folder'
    ? { properties: ['openDirectory', 'multiSelections'] }
    : { properties: ['openFile', 'multiSelections'], filters: [{ name: 'Audio', extensions: AUDIO_EXT.map(e => e.slice(1)) }] });
  if (r.canceled) return null;
  return importPaths(r.filePaths);
});
ipcMain.handle('import:paths', (_e, paths) => importPaths(paths));

ipcMain.handle('track:update', (_e, id, patch) => {
  const t = db.tracks.find(x => x.id === id);
  if (!t) return null;
  const allowed = ['title', 'artist', 'album', 'genre', 'year', 'lyrics'];
  for (const k of allowed) if (k in patch) t[k] = patch[k];
  saveDb();
  return publicTrack(t);
});
ipcMain.handle('track:art', async (_e, id) => {
  const t = db.tracks.find(x => x.id === id);
  if (!t) return null;
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'webp'] }] });
  if (r.canceled) return null;
  const ext = path.extname(r.filePaths[0]).toLowerCase();
  if (t.artFile) try { fs.unlinkSync(path.join(artDir, t.artFile)); } catch { }
  t.artFile = t.id + '-' + Date.now() + ext;
  fs.copyFileSync(r.filePaths[0], path.join(artDir, t.artFile));
  saveDb();
  return publicTrack(t);
});
ipcMain.handle('track:delete', (_e, ids) => {
  for (const id of ids) {
    const t = db.tracks.find(x => x.id === id);
    if (!t) continue;
    try { fs.unlinkSync(path.join(musicDir, t.file)); } catch { }
    if (t.artFile && !db.tracks.some(o => o !== t && o.artFile === t.artFile)) try { fs.unlinkSync(path.join(artDir, t.artFile)); } catch { }
  }
  const set = new Set(ids);
  db.tracks = db.tracks.filter(t => !set.has(t.id));
  db.liked = db.liked.filter(id => !set.has(id));
  db.history = db.history.filter(h => !set.has(h.id));
  db.playlists.forEach(p => { p.tracks = p.tracks.filter(id => !set.has(id)); });
  saveDb();
  return true;
});
ipcMain.handle('track:played', (_e, id) => {
  const t = db.tracks.find(x => x.id === id);
  if (!t) return;
  t.plays = (t.plays || 0) + 1;
  t.lastPlayed = Date.now();
  db.history.unshift({ id, at: Date.now() });
  db.history = db.history.slice(0, 500);
  saveDb();
});
ipcMain.handle('track:reveal', (_e, id) => {
  const t = db.tracks.find(x => x.id === id);
  if (t) shell.showItemInFolder(path.join(musicDir, t.file));
});

ipcMain.handle('liked:set', (_e, liked) => { db.liked = liked; saveDb(); });
ipcMain.handle('playlists:set', (_e, playlists) => { db.playlists = playlists; saveDb(); });
ipcMain.handle('settings:set', (_e, settings) => { db.settings = settings; saveDb(); });
ipcMain.handle('history:clear', () => { db.history = []; saveDb(); });

ipcMain.handle('playlist:cover', async (_e, plId) => {
  const pl = db.playlists.find(p => p.id === plId);
  if (!pl) return null;
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'webp'] }] });
  if (r.canceled) return null;
  const f = 'pl-' + pl.id + '-' + Date.now() + path.extname(r.filePaths[0]).toLowerCase();
  fs.copyFileSync(r.filePaths[0], path.join(artDir, f));
  return 'sonora://art/' + encodeURIComponent(f);
});

ipcMain.handle('playlist:export', async (_e, name, ids) => {
  const r = await dialog.showSaveDialog(win, { defaultPath: name.replace(/[\\/:*?"<>|]/g, '_') + '.m3u', filters: [{ name: 'M3U Playlist', extensions: ['m3u'] }] });
  if (r.canceled) return false;
  const lines = ['#EXTM3U'];
  for (const id of ids) {
    const t = db.tracks.find(x => x.id === id);
    if (!t) continue;
    lines.push(`#EXTINF:${Math.round(t.duration)},${t.artist} - ${t.title}`);
    lines.push(path.join(musicDir, t.file));
  }
  fs.writeFileSync(r.filePath, lines.join('\r\n'));
  return true;
});

ipcMain.handle('library:open', () => shell.openPath(dataDir));

ipcMain.on('playing', (_e, playing) => { isPlaying = playing; updateThumbar(); });
ipcMain.on('progress', (_e, frac) => { if (win) win.setProgressBar(frac < 0 ? -1 : frac, { mode: frac < 0 ? 'none' : 'normal' }); });
ipcMain.on('title', (_e, title) => { if (win) win.setTitle(title); });

ipcMain.on('win', (_e, cmd) => {
  if (!win) return;
  if (cmd === 'min') win.minimize();
  else if (cmd === 'max') win.isMaximized() ? win.unmaximize() : win.maximize();
  else if (cmd === 'close') win.close();
  else if (cmd === 'mini') {
    const mini = !win.__mini;
    win.__mini = mini;
    if (mini) {
      win.__bounds = win.getBounds();
      win.setMinimumSize(340, 120);
      win.setSize(360, 140);
      win.setAlwaysOnTop(true, 'floating');
    } else {
      win.setAlwaysOnTop(false);
      win.setMinimumSize(900, 600);
      if (win.__bounds) win.setBounds(win.__bounds);
    }
    win.webContents.send('mini', mini);
  }
});
