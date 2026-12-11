# Eyeline

A teleprompter that runs in your browser. Write a script, keep your eyes on the camera, and read.

**Live app: https://eyeline.agencio.xyz/**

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
