# Breath Pacer

A calm, offline-ready visual breathing guide for phones, tablets, and desktops — featuring **4-7-8**, **Box (4-4-4-4)**, **Coherent (5.5-5.5)**, and **Wim Hof** breathing sessions with gentle synthesized audio cues and optional haptic rhythm. Zero ads, zero login, zero tracking bloat.

> Planned public URL (pending GH Publisher deployment): [https://peterkuo.github.io/breath-pacer/](https://peterkuo.github.io/breath-pacer/)

## Features

- **4 breathing methods**:
  - **4-7-8** (`4-7-8-0 s`) — settle down before sleep or release tension.
  - **Box** (`4-4-4-4 s`) — steady focus under pressure.
  - **Coherent** (`5.5-5.5 s`) — balanced, gentle ~5.5 breaths/minute pace.
  - **Wim Hof style** — 30 deep breathing rounds, relaxed exhale retention (tap when ready), and a 15-second recovery hold. *Safety: practice seated or lying down; never in water or while driving.*
- **Custom pace & rounds**: adjust rounds or customize inhale/hold/exhale/rest seconds inside Help (`?`).
- **Gentle Web Audio & haptics**: pure synthesized singing bowl or soft chime cues (no audio files, no silent keep-alive audio) plus optional vibration cues on supported Android browsers.
- **Night dark theme**: warm linen light theme by default, with night dark and system-follow modes for bedtime use.
- **Local practice log & JSON backup**: tracks today's sessions, total count, minutes, and streak entirely on-device with one-click JSON export/import and undoable clear.
- **Share preset links**: share deep-link configurations (`#mode=box&rounds=6`) from the Help dialog.
- **Keyboard shortcuts**: `Space` start/pause, `R` reset (with Undo), `M` mute, `1`–`4` switch patterns, `?` help & settings, `Ctrl+S` / `⌘S` download offline HTML.

## Updates and offline use

Browser tabs check for a new release when opened or reloaded. An installed Home Screen app keeps a separate cached copy and updates only when you tap **? → Check for updates and install**. Both modes work offline after loading once online.

Use **Ctrl+S**, **⌘S**, or **? → Download offline HTML** to save a standalone single-file HTML snapshot. Downloaded files stay fixed on that version even online — download again after updating.

- **iPhone / iPad (Safari)**: Share → Add to Home Screen → Add.
- **Android (Chrome)**: ⋮ menu → Install or Add to Home screen.

## Privacy & page views

All preferences and practice logs stay strictly in your browser's local storage. No account, no cloud upload, no ads.

On the official GitHub Pages site only, [GoatCounter](https://www.goatcounter.com/help/privacy) records online page views under the fixed path `/breath-pacer/` with a fixed title and random cache buster — excluding URL parameters, fragments, user settings, and actions. Local previews, offline launches, and downloaded HTML files skip counting.

## Languages

Full 18-language interface support with automatic primary browser language detection (falling back to English for unsupported languages), including RTL layout for Arabic (`ar`). Currently released as `v001 · Beta`.

## Development

Requires Node.js 22.15+ (or 24+) and Git. Run from the project root:

```sh
node tools/icons.mjs
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```

`tools/directory-names.json` contains all 18 localized display names. After authorization and single-line publishing via `node tools/publish.mjs`, the live deployment is archived into `history/` and synced with `webApps`.

## Author and license

I write under the pen name TaiOne, which sounds like Taiwan. If these little tools make your day a bit easier, I hope they’ll bring Taiwan a little closer to your heart.

[MIT License](LICENSE) · [Handoff](docs/HANDOFF.md)
