# San Andreas browser game

A single-player browser game. Start the campaign or continue from a saved checkpoint. [Play on GitHub Pages](https://sir-teo.github.io/web-gta/)

**Collaborators welcome!** [Join Teo’s Browser Games on Discord](https://discord.gg/zAMzkMEWF6), then head to [#web-gta](https://discord.com/channels/1584071860339871786/1584071861824659570) to playtest missions, report bugs, or help improve the controls.

## Play

| Action | Keyboard and mouse |
| --- | --- |
| Move, sprint, jump, crouch | WASD, Shift, Space, C |
| Aim, fire, cycle weapons | Right mouse, left mouse or Ctrl, Q/E or mouse wheel |
| Camera, map, pause | V or Home, M, Escape |
| Enter or exit a vehicle | F |
| Ride a Streak coach | Board with F, then press W to skip to the next available station. On touch, release Next Station. |
| Drive | W/S for pedals, A/D to steer, Space for handbrake, H or Caps Lock for horn |
| Ride a bicycle | Hold and release Left Ctrl to bunny hop. Left mouse or Right Ctrl fires without hopping. |
| Recruit and command a crew | Aim at a Families member and press G or H. With a crew, G follows and H holds position. |

Weapons reload automatically. Use the map to set a waypoint. In flight, W/S changes throttle, Arrow Up/Down controls pitch, A/D banks, Q/E steers the rudder, and G toggles retractable gear. Use T to switch the Hydra's flight mode.

Choose **Start Game → New Game** to play the opening. Existing saves are kept. At a save point, choose one of eight slots and confirm. Use **Start Game → Load Game** to choose a manual save or the latest mission autosave. Saves belong to this browser and site.

**Resume** opens the newer of two automatic saves. Eligible missions save when they end. A separate [activity checkpoint](docs/research/ACTIVITY_CHECKPOINTS.md) can save your place at a shop, tuning garage, crane, casino, betting terminal, arcade, pool table, basketball court or dance floor. Boarding a Freight engine, Streak engine or Streak passenger coach also creates a checkpoint. Resume restores the occupied carriage alone. You can drive a restored engine. A restored coach stays put until you step out. Walking clear of a doorway after entering or leaving a building saves your place silently. Switching apps or tabs saves a playable campaign in the background. A running mission or unfinished interaction keeps its earlier checkpoint. A slot machine saves after taking the stake. Both leave your eight manual slots intact. When neither automatic save is available, Resume opens your only manual save or asks you to choose one.

Start Game also plays one of the original loading cues. The [startup media guide](docs/ASSETS.md#startup-movies-and-music) explains how to use local copies of the optional logo and title movies.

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

Use `npm run build` for static hosting. GitHub Pages uses `BASE_PATH=/web-gta/`. The development server has the same campaign menu. Open **Controls** for the local texture and model workshops. The local sandbox at `/?direct-play` also includes the aircraft launcher on the map and the developer equipment menu. See the [entry page checks](docs/research/gameplay-audit/entry-page.md) for the simulation shortcuts and startup measurements.

- [World packaging](docs/static-world-content.md) and [asset provenance](docs/ASSETS.md)
- [Mission tools](docs/port/README.md) and [campaign status](docs/port/STATUS.md)
- [Open gameplay gaps](docs/GAPS_CHECKLIST.md) and [fidelity evidence](docs/FIDELITY_AUDIT.md)

## Verification

```sh
npm test
npm run test:browser
npm run test:production
```

Browser tests use an owned development server on port 5189 by default. Set `PW_PORT` for a separate checkout, `PW_WORKERS=1` for serial runs, or `PW_CHROMIUM_EXECUTABLE` to use another Chromium installation. On a machine without a graphics card, `PW_VIEWPORT=800x500` keeps the game close to full speed; much smaller and specs that click fixed points miss the window. Specs that compare pixels need the normal size. The production smoke test checks the built game under `/web-gta/`. Test screenshots go to the ignored `artifacts/` directory.
