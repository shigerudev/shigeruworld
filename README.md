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
- Run: hold either Shift key
- Interact: E, Space, or Enter
- ShigeruGear: G or Tab
- Mute: M
- Touch D-pad and action buttons appear on narrow screens

## Assets

Every zone uses a full illustrated map in `public/assets/maps/`: the apartment, Mami's House, the street and Saulo's Park, Brossnet, Capitol, and both Dreamworld scenes. The park and Dreamworld maps render at 3× so paths, stairs, and stepping stones stay wider than the player. Character and pet walk cycles live in `public/assets/sprites_clean/` as 64×64 strips. Audio and the title painting live in `public/assets/`.
The original source sheets stay out of git so the published build stays within the upload limit.
