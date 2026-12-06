# San Andreas browser game

A single-player browser game. Start the campaign or continue from a saved checkpoint. [Play on GitHub Pages](https://sir-teo.github.io/web-gta/)

## Play

| Action | Keyboard and mouse |
| --- | --- |
| Move, sprint, jump, crouch | WASD, Shift, Space, C |
| Aim, fire, cycle weapons | Right mouse, left mouse or Ctrl, Q/E or mouse wheel |
| Camera, map, pause | V or Home, M, Escape |
| Enter or exit a vehicle | F |
| Drive | W/S for pedals, A/D to steer, Space for handbrake, H or Caps Lock for horn |
| Recruit and command a crew | Aim at a Families member and press G or H. With a crew, G follows and H holds position. |

Weapons reload automatically. Use the map to set a waypoint. In flight, W/S changes throttle, Arrow Up/Down controls pitch, A/D banks, Q/E steers the rudder, and G toggles retractable gear. Use T to switch the Hydra's flight mode.

Save at a save point to resume there later. The menu offers **New Game** when saved progress exists.

## Playing on a phone or tablet

- Walk with the left stick and drag on the right to look. Tap the weapon icon to cycle forward or swipe left to cycle back.
- The controls change for driving, flying, swimming, shops, and cutscenes. Tap the radar to open the map.
- Use **Controls** to adjust the layout, steering and sensitivity. Use **Display** to adjust graphics, population, subtitles, and radar.
- Add `?touch=1` to force touch controls or `?touch=0` to hide them. Bluetooth gamepads and paired keyboards also work.
- On an iPhone, use **Share → Add to Home Screen** for a standalone window. Once installed and played online, the game can reopen offline and use its cached content.

## Development

```sh
npm install
npm run dev
```

Use `npm run build` for static hosting. GitHub Pages uses `BASE_PATH=/web-gta/`. The development server includes `assets.html`, `models.html`, and the gameplay test tools.

- [World packaging](docs/static-world-content.md) and [asset provenance](docs/ASSETS.md)
- [Mission tools](docs/port/README.md) and [campaign status](docs/port/STATUS.md)
- [Open gameplay gaps](docs/GAPS_CHECKLIST.md) and [fidelity evidence](docs/FIDELITY_AUDIT.md)

## Verification

```sh
npm test
npm run test:browser
npm run test:production
```

Browser tests use an owned development server on port 5189 by default. Set `PW_PORT` for a separate checkout, `PW_WORKERS=1` for serial runs, or `PW_CHROMIUM_EXECUTABLE` to use another Chromium installation. The production smoke test checks the built game under `/web-gta/`. Test screenshots go to the ignored `artifacts/` directory.
