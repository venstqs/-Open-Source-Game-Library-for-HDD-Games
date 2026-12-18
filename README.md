# Game Library

**An open-source, console-style launcher for the PC games on your hard drive.**

Point it at the folders where your games live. It finds each game's executable, downloads artwork, tracks your play time and gives you a fullscreen home screen you can drive with a controller from the couch. Store launchers and accounts are not needed.

![Home screen](docs/screenshots/home.jpg)

| | |
| --- | --- |
| ![Welcome screen](docs/screenshots/welcome.jpg) | ![Game details](docs/screenshots/cards.jpg) |
| ![Game library](docs/screenshots/library.jpg) | ![Quick menu](docs/screenshots/quickmenu.jpg) |

## Features

- **Finds your games automatically.** Every folder inside a library folder becomes one game. The scanner skips installers, uninstallers, redistributables and crash reporters to pick the real game executable.
- **Artwork without the work.** Covers, backgrounds, logos, screenshots, descriptions and genres come from the public Steam store pages. You don't need an API key or a Steam account. You can replace any image with your own.
- **Accurate play time.** The app watches the game's processes, not just the file it started. Games that go through a small launcher first are still timed correctly.
- **Made for a controller.** Xbox, PlayStation and most other controllers work, and so do the keyboard and mouse.
- **Plays nice with multiple monitors.** Pick the screen in Settings, jump between screens with a shortcut, or switch to a normal window you can drag anywhere.
- **Gets out of the way.** The launcher minimizes when a game starts and comes back when you quit.
- **Small touches.** An animated intro, a welcome screen, generated ambient music and navigation sounds. Everything is synthesized live, so no audio files are bundled.
- **Private by default.** There are no accounts and no telemetry. The only network requests go to the Steam store, to fetch artwork.

## Getting started

Requires **Windows 10 or 11**. To run from source you also need [Node.js](https://nodejs.org) 20 or newer.

```powershell
git clone https://github.com/venstqs/-Open-Source-Game-Library-for-HDD-Games.git game-library
cd game-library
npm install
npm start
```

On first launch, open **Settings → Add game folder** and choose the folder that holds your games, for example:

```
D:\Games\
├── Some Game\           → one game
├── Another Game 2\      → one game
└── Third Game\          → one game
```

You can add as many library folders as you like. For a game installed somewhere else, use **Add a single game…** and pick its `.exe`.

### Build a standalone .exe

```powershell
npm run package
```

The app is written to `dist\Game Library-win32-x64\`. Copy that folder anywhere, for example `%LOCALAPPDATA%\Programs\Game Library`, and make a shortcut to `Game Library.exe`.

## Controls

| Action | Keyboard | Controller |
| --- | --- | --- |
| Move | Arrow keys | D-pad / left stick |
| Select / Play | Enter or Space | Cross / A |
| Back | Esc or Backspace | Circle / B |
| Game options | O | Triangle / Y |
| Quick menu | Tab or Home | PS button or Share / View |
| Search | F or / | from the quick menu |
| Settings | S | Options / Menu |
| Switch Games ↔ Library | Q / E or Page Up / Page Down | L1 / R1 (LB / RB) |
| Fullscreen on/off | F11 | |
| Move to the other monitor | Ctrl+Shift+← / → | |

You can also click anything with the mouse.

## Tips

- **Wrong executable picked?** Open the game's options (**O**), choose **Edit details**, and browse to the right `.exe`. You can add launch arguments there too.
- **Wrong or missing artwork?** Use **Change cover / background / logo image…** to pick your own files, or **Re-download artwork** after renaming the game.
- **Game needs admin rights?** Windows will ask for permission (UAC) and play time is still tracked.
- **Stuck on the wrong monitor?** Press **Ctrl+Shift+→**, or turn off **Fullscreen** in Settings → Display and drag the window.

## Where your data lives

Your library, play time and settings are stored in `%APPDATA%\Game Library\library.json`. Downloaded artwork is stored in `%APPDATA%\Game Library\art\`. Delete that folder to start fresh. Your game files are never modified.

## Project layout

| Path | What it does |
| --- | --- |
| `main.js` | Electron main process: windows and monitors, library scans, launching games and tracking play time |
| `preload.js` | The small, typed bridge between the interface and the main process |
| `lib/scanner.js` | Finds each game's executable and tidies up folder names |
| `lib/artwork.js` | Matches games to the Steam store and downloads artwork |
| `lib/store.js` | Saves the library to disk safely |
| `src/` | The interface, written in plain HTML, CSS and JavaScript with no build step |

### Screenshot mode (for development)

`main.js` can render the interface offscreen, save a PNG and quit. This is useful for checking visual changes:

```powershell
$env:GLA_SNAPSHOT = "$PWD\shot.png"
$env:GLA_SNAPSHOT_WAIT = "5000"              # ms to wait before capturing
$env:GLA_SNAPSHOT_JS = "__act('ok')"         # optional: run in the page first (may return a Promise)
npx electron .
```

In screenshot mode the app never launches games or saves the library, ignores controllers and shows a generic profile name.

## Contributing

Issues and pull requests are welcome. Please keep the interface dependency-free (plain HTML, CSS and JS) and test your change with both a keyboard and a controller if you can.

## License

[MIT](LICENSE)

Game Library is an independent project. It is not affiliated with or endorsed by Sony Interactive Entertainment, Microsoft, Valve or any game publisher. Game titles, artwork and logos belong to their respective owners. The app downloads them from the public Steam store for display on your own computer.
