# Porting pipeline

The game already runs the original `main.scm`: every one of its 1,455 commands dispatches. What is left is
making each command *behave* like the original, and building the engine systems those commands reach. This
pipeline takes stock of all of it at once, runs the missions headless, and ranks what to port next. It is how the
rest of the game is ported without waiting for a bug report per mission.

```sh
npm run port -- census                 # static census: docs/port/CENSUS.md, census.json   (~3 s)
npm run port -- sweep 2,11,12          # headless mission sweep: artifacts/port/sweep.json (minutes per mission)
npm run port -- sweep story --seconds 600   # every mission (hours)
npm run port -- report                 # docs/port/STATUS.md from both
npm run port -- all 2,11               # all three
npm run port -- sweep 11 --bot         # the objective bot plays from the radar (SWEEP_BOT)
npm run port -- engine                 # engine census: docs/port/ENGINE_CENSUS.md
```

## Stage 1: census (`scripts/port/census.mjs`)

It decodes every instruction of MAIN, the 135 mission blocks and the 78 streamed scripts of `script.img` (the shops,
gyms, machines and casino games, listed right after MAIN) with the game's own decoder (loaded from `src/`
through Vite, so it can never disagree with what the game runs) and classifies each command two ways.

**How the port answers it**, read from the source:

| Status | Meaning |
|---|---|
| `core`, `nop` | the interpreter's own commands and the 242 PC no-ops |
| `faithful` | dispatches, and nothing in its handler or its `ScmMission` adapter says otherwise |
| `authored` | the handler's or adapter's comments say it is an authored stand-in (`AUTHORED`, "stands in for", "approximation", "the browser has no …") |
| `silent` | it calls an optional host member that no layer implements, so it does nothing |
| `skipped` | a required `ScmWorldCommands` member is missing: the game skips the command (its output variables read as nothing found, -1 for a handle and 0 for a number, a condition as false) and the mission runs on without it. The outputs come from `src/engine/scmCommandSignatures.ts`, generated from the Sanny Builder library by `node scripts/port/signatures.mjs` |
| `stops` | the command has no handler at all, so the thread gives up there (the streamed scripts still use a few) |

**What the reference offers**, from a gta-reversed checkout (`source/game_sa/Scripts/Commands/*.cpp`):
`handler` (reversed, with the function's file and line, and whether its body still calls into the executable),
`handler-disabled` (written, registration commented out), `nop`, `unimplemented`, or `absent`. The Sanny Builder
library (fetched once from raw.githubusercontent.com into `scripts/port/.cache`) adds each command's description.

The **work queue** in `CENSUS.md` lists every `authored`, `silent`, `skipped` and `stops` command, earliest launch first, then
by instruction sites. A row marked *portable* has a reversed handler to translate.

The census reads source, not behaviour: `faithful` is a claim to check in play, not a proof.

## Stage 2: sweep (`tests/browser/mission-sweep.spec.ts`)

A Playwright spec, skipped unless `SWEEP`, `SWEEP_VERIFY_INTRO2`, or `SWEEP_VERIFY_SWEET4` is set. It boots the game, ends the opening, and launches each mission as
MAIN would (`LOAD_AND_LAUNCH_MISSION_INTERNAL`) from free roam. An autopilot stands in for the player where a static
reading allows: while the mission thread waits in a loop, CJ (and the characters the same condition group tests,
with the bike or car they ride) is put at the literal coordinates of the locate or area tests round the wait,
rotating through the candidates every fifteen seconds while the thread stays put; a loop waiting for CJ in a car or bike it names puts him in it; CJ is kept alive and unwanted.
Only fully literal coordinates become destinations; 2D and 3D area boxes use their respective corner layouts.
An interior destination near a linked, enabled entrance routes CJ to that entrance in the current area, so the
normal ENEX transition loads the interior and updates its area and stack. Movement waits while script control
is off, a cutscene runs, or an entrance transition is active.
It records, per mission: how far into its block the thread was seen, whether it ended, any command the port gave up
on, page errors, and the loop it was left waiting in.

The autopilot cannot drive a chase, win a fight or pick a menu item, so a mission it cannot finish is reported with
where it waited. `SWEEP_PLAYER_ONLY=1` moves CJ alone and leaves the mission's own characters to get where the
script sends them, as they must for a player; a mission that then waits on a homie or a chase car shows where an NPC
task is not doing its part. Each result also lists the commands the game skipped in that mission. The headless renderer runs the game several times slower than real time; give each mission
minutes, not seconds.

For missions that rely on a wanted level, `SWEEP_NATIVE_STATE=1` enables the
objective bot without the sweep's health, wanted, or locate overrides. It
writes `artifacts/port/native-state-sweep.json` so the ordinary sweep is preserved.
Set `SWEEP_REPORT_PATH` to write a replay to a separate file without overwriting its default report.

For Wrong Side of the Tracks (`SWEEP=29`), the replay driver first pulls the
Glendale forward out of Smoke's driveway before handing off to the road
planner. In the baseline, the road task reversed toward the house and got
stuck. Once both actors are on the original Sanchez, the driver uses
keyboard input along the south side of the tracks and through the first
bend, then follows the right shoulder north. In one native-state replay with
the PC ray reach, Smoke landed 11 hits on roof actor `36@` (500 to 280 health).
A later replay reached the parked-car crossing with both riders aboard.
The train got away in both and the script reported `M_FAIL`. After the
train's collision wake-up was fixed, the original parked-car explosion
triggered in two assisted runs, but rider ejections still led to `M_FAIL`.
Only the chase segment uses keyboard steering; the replay still assists
driving and boarding and skips cutscenes. A passing sweep test is not a mission pass:
the report's `passed` field must be `SMOKE_3`, which also triggers the
reward and cleanup assertions. The report's `smoke3Trace` records the
parked car's collision availability, bike handoffs and solver-step ejections.

For the SWEET4 failure trace, add `SWEEP=17 SWEEP_TRACE_SWEET4=1` to a
native-state sweep. `artifacts/port/sweet4-trace.json` records the first true
crew/car death check, the player state when the mission thread ends, and
Greenwood health losses, including the type and source of any nearby blast.
Pursuit samples record wall time separately from game time, the bot's last
requested order, the live mission and applied pedals. `roadControl` reports
the signal clock, light and bridge stops, and the traffic speed limit when
road-follow steering controls the pedals. The limit includes the scripted
driver's style-specific vehicle, pedestrian, and road-barrier scans.
`pursuitTail` keeps the last 64
pursuit samples even if the car never reaches Idlewood. `pursuitFirstApproach`
retains the first 32 near-bay samples even if a long stall fills the rolling
`pursuitApproach` trace.
It also records mission rewards, respray and wanted stats, and player
control before and after the replay. If the native-state replay reports a
SWEET4 pass, it checks those results against
the original mission's rewards and cleanup.
Add `SWEEP_SWEET4_STANDOFF=1` to try a more cautious Glen Park driving route:
the bot stays back and lets the passengers shoot instead of driving up to a
Ballas blip. If no firing position is found, the bot checks intermediate
bearings for narrow gaps. In the lower park it takes short direct legs
toward the southern road, rebuilding them if a ram pushes the car away.
From the recorded displacement north of that corridor, it checks for
solid ground and fixed obstacles before picking a short leg back into it.
It pulls away along the eastbound lane before rejoining the road route.
It treats the flashing spray-can icon and nearby approach marker as one
destination. At Idlewood it brakes for a fast approach before issuing the
short tasks that line up the car for the bay. On the
return marker it backs
through the reopened door before driving toward Grove Street. These are
replay routes, not production AI changes. Tracing logs the selected firing positions, cached
rider sight, initial pursuit route and final bay approach in
`artifacts/port/sweet4-standoff-trace.json`.

The archived `artifacts/port/sweet4-drive-blocker-trace.json` is a full
assisted pass, not a staged respray. Check `results[0].passed` for `SWEET_4`
and compare `sweet4Before` with `sweet4After` for its rewards and cleanup;
a successful Playwright exit alone does not establish a mission pass.

For a strict full SWEET4 replay:

```sh
SWEEP_VERIFY_SWEET4=1 SWEEP_SECONDS=600 npx playwright test tests/browser/mission-sweep.spec.ts --project=parallel --workers=1 --retries=0
```

This selects mission 17 with native state, tracing, and the assisted standoff route. It fails unless the game
records `SWEET_4`, $500, +6 respect, two stars evaded, one respray, one mission pass, and normal player control
after cleanup. The pursuit driver skirts vehicles but stops for lights and bridges. The latest strict run
cleared all 16 enemies, then ended in a seated arrest before Idlewood. This command is a failing reproduction,
not proof of a complete playthrough.

For the stricter INTRO2 replay:

```sh
SWEEP_VERIFY_INTRO2=1 npx playwright test tests/browser/mission-sweep.spec.ts --project=parallel --retries=0
```

The replay launches INTRO2 directly with the $350 that INTRO normally awards.
The objective bot leaves each shop after one purchase and runs without the
sweep's locate fallback or in-mission health and wanted overrides. The replay
checks both purchases against spending stats and cash, the `INTRO_2` pass
registration, the respect reward, and the return of player control outdoors.
Output goes to `artifacts/port/intro2-replay.json`.
The bot still uses assisted player movement and skips cutscenes; this is not a
keyboard-only playthrough or a check of hairstyle rendering.

For the staged SWEET4 pursuit-to-finale checkpoint:

```sh
npx playwright test tests/browser/sweet4-respray.spec.ts --project=parallel --workers=1 --retries=0
```

The test lets the mission create and board its crew, then skips the Glen Park waves by resuming at the
original pursuit setup and retiring the skipped objective marker. It places the occupied Greenwood
outside the shop with random traffic and police spawns disabled, then follows the live Pay 'n' Spray
marker into the bay. The script sets two stars, which hold in the city without a police witness and clear
at the garage. The approach deadline is measured in game time so the car can wait through a real signal
cycle. The test assists the final return placement and checks the original respray, mission rewards, and
cleanup. It is not a full replay.

## Stage 3: report (`scripts/port/pipeline.mjs report`)

`STATUS.md` joins the two: per mission the census counts and the sweep's result, then the next commands to port.

## Can the whole game be ported in one go?

Not by a mechanical translation, and it is worth being plain about why:

- **There is no complete source to translate.** gta-reversed, the reference this project ports from, is a
  reverse-engineering in progress: many engine routines and 715 script commands are still `plugin::Call` into the
  retail executable or registered as unimplemented. Those behaviours exist only as x86 machine code, and an
  automatic x86-to-TypeScript translation of a whole game engine (with its D3D9 renderer, streaming and audio
  hardware paths) is not something any tool does reliably.
- **Some data is not in the published depot.** Cutscenes (`anim/cuts.img`), music and cutscene streams
  (`AUDIO/STREAMS`) are absent, and the hosts the content scripts use are not reachable from every environment. No
  code port brings those back. Mission dialogue (`AUDIO/SFX/SCRIPT`) is taken from the iOS port's bundle instead
  (`SCRIPT.osw`, packaged by `scripts/content/package-script-speech.mjs`), which also holds the cutscene archive and
  the stream packs.
- **Compiling the reference to WebAssembly** does not work either: gta-reversed is a DLL that hooks into the retail
  executable and cannot run without it.

What does scale is this pipeline: the census shows every gap at once, the reference column says which ones have a
reversed function to translate, and the sweep shows which ones actually stop a mission. Each queue item is small,
self-contained and testable, which makes it suitable for fanning out to parallel agents (one command family per
agent, each with its spec), then re-running the census and sweep to confirm.
