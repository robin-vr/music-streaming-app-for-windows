const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('api', {
  getDb: () => ipcRenderer.invoke('db:get'),
  importDialog: (kind) => ipcRenderer.invoke('import:dialog', kind),
  importFiles: (files) => ipcRenderer.invoke('import:paths', Array.from(files).map(f => webUtils.getPathForFile(f)).filter(Boolean)),
  updateTrack: (id, patch) => ipcRenderer.invoke('track:update', id, patch),
  setTrackArt: (id) => ipcRenderer.invoke('track:art', id),
  deleteTracks: (ids) => ipcRenderer.invoke('track:delete', ids),
  played: (id) => ipcRenderer.invoke('track:played', id),
  reveal: (id) => ipcRenderer.invoke('track:reveal', id),
  setLiked: (ids) => ipcRenderer.invoke('liked:set', ids),
  setPlaylists: (pls) => ipcRenderer.invoke('playlists:set', pls),
  setSettings: (s) => ipcRenderer.invoke('settings:set', s),
  clearHistory: () => ipcRenderer.invoke('history:clear'),
  playlistCover: (id) => ipcRenderer.invoke('playlist:cover', id),
  exportPlaylist: (name, ids) => ipcRenderer.invoke('playlist:export', name, ids),
  openLibraryFolder: () => ipcRenderer.invoke('library:open'),
  win: (cmd) => ipcRenderer.send('win', cmd),
  setPlaying: (p) => ipcRenderer.send('playing', p),
  setProgress: (f) => ipcRenderer.send('progress', f),
  setTitle: (t) => ipcRenderer.send('title', t),
  on: (ch, cb) => {
    const allowed = ['import-progress', 'library-changed', 'media-cmd', 'window-state', 'mini'];
    if (allowed.includes(ch)) ipcRenderer.on(ch, (_e, ...args) => cb(...args));
  }
});
