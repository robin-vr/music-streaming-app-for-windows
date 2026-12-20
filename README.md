# Sonora

A desktop music player for Windows, styled after YouTube Music (with some Spotify touches), for your own music files.

## Website version

There is also a version that runs in the browser with nothing to install. See `web/` and run `npm run build:web` to build it into `dist-web/`. It has its own repository, which holds the built site.

## Two looks

Sonora has a **YouTube Music** look (the default) and a **Spotify** look. Switch in **Settings → Look**.

## Install

Run `Sonora-Setup-1.0.0.exe`. It installs for your Windows user only, so no admin rights are needed, and adds Start menu and desktop shortcuts.
Windows SmartScreen may warn because the app isn't code-signed. Click **More info → Run anyway**.

If you don't want to install anything, unzip `Sonora-1.0.0-win-x64-portable.zip` and run `Sonora.exe`.

## Adding music

Click **Upload music** in the top right, or drag files or folders into the window.
Sonora reads MP3, M4A/AAC, FLAC, WAV, OGG, Opus and WebM files, along with their tags, cover art and `.lrc` lyrics files.
It copies each song into `%APPDATA%\Sonora\library`, so your originals are never changed.

## Features

- **Home:** greeting, quick picks, *Made for you* mixes built from your library, recently played, recently added, top songs, favourite artists, forgotten favourites and songs you haven't played yet
- **Library:** songs, albums, artists, playlists and genres. You can sort by any column and multi-select with Ctrl and Shift
- **Playlists:** create, rename, add a description and cover photo, pin, duplicate, delete and export to M3U. You can drag to reorder songs, or drag songs onto a playlist in the sidebar. Each playlist has *Recommended* songs to add
- **Liked Songs**, **Recently played**, **listening stats** (top songs, top artists, when you listen)
- **Search:** top result, songs, artists, albums and playlists, with filter chips, recent searches, and Browse tiles by genre and decade
- **Album and artist pages:** dynamic colour taken from the artwork, discography, and *Fans also like*
- **Player:** shuffle, repeat all or one, seek, volume, and playback speed from 0.5× to 2×
- **Queue:** *Next in queue* and *Next from…*, Play next, Add to queue, and drag to reorder
- **Radio and Autoplay:** start radio from any song or artist, and keep playing similar songs when the queue ends
- **Synced lyrics:** paste LRC lyrics to get lyrics that scroll with the song; click a line to jump to it
- **Crossfade** (0 to 12 s), a **10-band equalizer** with presets and a pre-amp, and **normalize volume**
- **Sleep timer:** set it in minutes or for the end of the track, and the music fades out
- **Full-screen player** in the YouTube Music style, with an audio visualizer
- **Mini player** that stays on top of other windows
- **Windows integration:** media keys, the Windows media overlay, play, pause and skip buttons in the taskbar thumbnail, and song progress in the taskbar
- **Accent colours**, a resizable sidebar, and Sonora remembers the song and position you left off at
- **Edit song info:** title, artist, album, genre, year, lyrics and artwork

### Keyboard shortcuts
Space play/pause · Ctrl+←/→ previous/next · Shift+←/→ seek 10 s · Ctrl+↑/↓ volume · M mute · Ctrl+S shuffle · Ctrl+R repeat · Ctrl+L like · Ctrl+F search · Ctrl+N new playlist · Ctrl+O upload · F full-screen player · Q queue · Alt+←/→ back/forward

## Run or build from source (Windows)

```
npm install
npm start          # run it
npm run dist       # build dist\Sonora Setup 1.0.0.exe
```
