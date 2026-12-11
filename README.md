# Eyeline

A teleprompter that runs in your browser. Write a script, keep your eyes on the camera, and read.

**Live app: https://eyeline.agencio.xyz/**

## Screenshots

**Editor** – your scripts, the text and the settings in one place.

![Eyeline editor with the script list, script text and settings panel](docs/screenshots/editor.png)

**Prompter** – full-screen reading with the eyeline arrows and controls.

![Eyeline prompter view with large script text, eyeline arrows and control bar](docs/screenshots/prompter.png)

**On a phone**

<img src="docs/screenshots/mobile.png" alt="Eyeline prompter on a phone screen" width="260">

## How to use

1. Open [eyeline.agencio.xyz](https://eyeline.agencio.xyz/) in your browser. Use Chrome or Edge if you want voice follow.
2. Press **+** to start a new script, or use the import button to load a `.txt` or `.md` file. Put notes to yourself in `[square brackets]`.
3. Set the text size, colors, scroll speed, eyeline height and countdown in the settings panel.
4. Press **Start prompting** (`Ctrl` / `⌘` + `Enter`).
5. Drag the amber arrows so the reading line sits just under your camera.
6. Press `Space` to start scrolling, or `V` to let the script follow your voice. Allow the microphone when asked.
7. Press `C` to see yourself and `R` to record. Press `R` again to stop; the take is saved to your downloads.
8. Press `Esc` to go back to the editor.

## Features

- **Script library** – write, import (`.txt`, `.md`), reorder and delete scripts. Switch between them while prompting.
- **Voice follow** – the script scrolls as you speak and waits when you pause. English (US, UK, India), বাংলা, हिन्दी, Español and Français.
- **Adjustable eyeline** – drag the arrows to put the reading line right under your camera.
- **Camera and recording** – see yourself behind the text and save each take to your downloads.
- **Glass rig support** – mirror or flip the text for beam-splitter teleprompters.
- **Readable your way** – text size, line spacing, column width, alignment, four color themes, scroll speed and countdown.
- **Stage notes** – text in `[square brackets]` shows as a small cue and is skipped by voice follow.

## Keyboard shortcuts

| Key | Action |
|-----|--------|
| `Ctrl` / `⌘` + `Enter` | Start prompting |
| `Space` | Play / pause |
| `↑` `↓` | Speed |
| `←` `→` | Back / forward a line |
| `−` `+` | Text size |
| `Home` | Back to top |
| `N` / `P` | Next / previous script |
| `V` | Voice follow |
| `C` | Camera |
| `R` | Record take |
| `M` / `U` | Mirror / upside down |
| `F` | Full screen |
| `Esc` | Back to editor |

## Privacy

There is no backend and no account. Scripts and settings are saved in your browser's local storage, and recordings are saved straight to your device.

Voice follow uses the browser's speech recognition (Chrome and Edge), which may send audio to the browser vendor's speech service. Fonts are loaded from Google Fonts.

## Run it locally

Requires Node.js 24.

```bash
npm install
npm run dev
```

| Command | What it does |
|---------|--------------|
| `npm run check` | Runs the logic self-checks |
| `npm run build` | Type-checks and builds to `dist/` |
| `npm run preview` | Serves the production build |

## Deploy with Docker

The image builds the app and serves it with nginx on port 3000.

```bash
docker build -t eyeline .
docker run -p 3000:3000 eyeline
```

## Built with

React, TypeScript, Tailwind CSS, Vite and Lucide icons.

## License

[MIT](LICENSE)

## Credits

Design & developed by [Agencio](https://agencio.xyz).
