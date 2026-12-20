# SHIGERU WORLD

A cozy cyberpunk top-down RPG about Hugo Arias (`shigeru.dev`). Explore four zones, unlock the Shigeru Journal, rescue every pet, and reach the dreamworld rave.

Built with Phaser 3, TypeScript, Vite, and React. Playable standalone and ready to embed in `https://shigeru.dev`.

## Play

```bash
npm install
npm run dev
```

Language can be forced with `?lang=es` or `?lang=en`.

## Controls

- Move: WASD or arrow keys
- Interact: E, Space, or Enter
- ShigeruGear: G or Tab
- Mute: M
- Touch D-pad and action buttons appear on narrow screens

## Assets

Playable crops live in `public/game/`. Audio and the title painting live in `public/assets/`.
The original source sheets are extracted into `public/assets/` from the art archives, then `npm run slice` regenerates the aligned crops. Those large source sheets stay out of git so the published build stays within the upload limit.
