# Gym counters

On touch screens the bench and dumbbell HUD shows **Reps** followed by **Weight**. The weight is the one CJ selected, visible before his first completed lift. Desktop and controller play with the desktop HUD keeps the original power bar followed by reps.

## Why the two versions differ

The supplied Android scripts and the published PC scripts both register two adjacent counters after the lifting animation request, before entering exercise state 5. Only the Android pair includes a weight. Offsets below are decimal bytes within each streamed SCM file. Global numbers are ScriptSpace byte offsets.

| Script | Android `scriptv1.img` | Web `script.img` |
| --- | --- | --- |
| `gymbench.scm` | 3398 copies weight 40424 to 12820. 3406 registers reps 40420, then 3424 registers weight 12820. | 3175 registers power 7272, then 3193 registers reps 34952. |
| `gymdumb.scm` | 3303 copies weight 40548 to 12820. 3311 registers reps 40516, then 3329 registers weight 12820. | 3354 registers power 7272, then 3372 registers reps 35052. |

The bench reads the selected menu row into local 21 at 1790 and adds one at 1798. The ten choices are 40, 60, 80, 100, 120, 160, 200, 240, 280 and 320 lb. The dumbbell script reads a zero-based row into global 35056 at 2063. Rows 0–9 give 20–110 lb in increments of 10.

The PC globals used for best-lift statistics only receive the weight during a successful rep, at 4101–4231 on the bench and 4265–4391 for dumbbells. Reading those globals at the start can show a previous set's weight. Reading the menu selection continuously also fails during dismount, when the script resets it before clearing the counters.

## Presentation and verification

The browser snapshots the selection when the second registration succeeds and the same streamed script owns the power row. Clearing or interrupting either row releases the snapshot. The touch HUD reorders fresh display rows only. Counter slots, ownership, raw globals, exercise input and animation timing stay with the published scripts.

Android ARM64 `CWidgetMissionTimers::Draw` at 0x365ed4–36609c recognizes the `GYM1_72` label and looks up the weight's GXT value. The bench uses `GYM1_8` through `GYM1_17` in menu order. Dumbbells use suffixes 26, 27, 8, 29, 9, 31, 10, 33, 11 and 35, reusing the bench labels for shared weights. The browser reads those keys from the loaded text table.

`tests/native-gym-counters.test.ts` replays the shipped counter registrations for all twenty selections and checks ownership, cleanup, stale selection changes and the original desktop rows. `tests/browser/gym-counters.spec.ts` selects 60 lb on the Ganton bench's touch menu, checks the zero-rep display and exits. The existing desktop workout in `tests/browser/interior-shops.spec.ts` completes actual reps.
