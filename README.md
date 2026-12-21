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

The Apartment and Mami's House use the full illustrated maps at `public/assets/maps/map_apartment.png` and `public/assets/maps/map_mami_house.png`. Character and pet walk cycles live in `public/assets/sprites_clean/` as 64×64 strips. Other zones still use the playable crops in `public/game/`. Audio and the title painting live in `public/assets/`.
The original source sheets stay out of git so the published build stays within the upload limit.
