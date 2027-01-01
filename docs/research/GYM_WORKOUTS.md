# Ganton gym

The [workout replays](../../tests/browser/gym-counters.spec.ts) enter
GYM1 from Explore. They reserve one eligible visitor model, stage CJ
at the door and then at each machine's use point. The object brains
run from the published script archive. The test taps Enter, selects
the weight or level and interacts with the on-screen controls.

## Bench and dumbbells

Both scripts require Cross, release, Circle, release. The bench checks
local 26 at +3545 through +3759. The dumbbells use local 20 at +3686
through +3900. Tapping the second button first cannot start a lift.
The two touch buttons send script inputs. The highlight reads the
actual latch from the owner of the two counters. Losing either counter
ends that ownership. A missed tap cannot advance the display on its own.

The PC scripts keep power and reps. On touch the two visible rows
give reps and the selected weight, matching the mobile counter layout.
The tests check both the underlying rows and the HUD. A two-rep set
records 60 lbs at stat 46 or 30 lbs at stat 47. End set lets the
script return CJ to free movement. [Counter tests](../../tests/native-gym-counters.test.ts)
cover all twenty weight choices and interrupted ownership. The
[compact save test](../../tests/side-job-checkpoint.test.ts) covers
lighter subsequent lifts.

### Holding the weights

GYMBENCH +2485 puts KMB_BPRESS on hand node 6 at a local offset
of −0.1 m along the bone's up axis. GYMDUMB +2772 and +2813 use
nodes 6 and 5 for separate dumbbells without an offset.

Two failures were visible even with correct rep counts. A replacement
TASK_PLAY_ANIM released the old held pose while the next clip was
loading. CJ briefly stood up between strokes. The prop also used the
previous pose because the renderer samples the player after physics.
The largest observed bar-to-hand distance was 1.48 m. The dumbbell
error reached 0.74 m.

[Player tasks](../../src/simulation/playerScriptTasks.ts) now keep a
requested final pose through a direct animation replacement. Clearing
the task or failing to load its successor releases the pose. Before
drawing, both held slots follow the newly sampled hand matrices. The
browser tests sample through the reversals and require each prop to
stay visible and within 5 mm of the expected grip distance. They also
check at least 25 cm of vertical travel and a minimum 65 cm hand span
on the bar.

## Exercise bike and treadmill

The [circle control](../../src/input/GymCircle.ts) counts changes of
thumb sector in either direction. Each machine samples it once per
script update. Left and Right send the level inputs. The treadmill
also polls Up and Down at +2417 and +2434 but those branches do
nothing. Buttons 11 and 10 change the level at +2535 and +2673.

The treadmill arms only after a tick outside its two-unit entry area
(+942 through +972). Three instructions wait a total of thirteen game
seconds on first use. The script then waits for GYM_TREAD_GETON to
finish before it registers the three counters. Power starts at zero
on touch. The existing [mobile adjustments](../../src/engine/androidMissionOrders.ts)
keep the runner safe until the first positive tick. Both cardio
cameras preserve the 4:3 vertical field on wide displays, including
the mounting animation. The source script switches with the active
fixed shot.

Both browser engines raised the level from 1 to 2 and returned to 1
while the distance remained zero. Eight circles on the control raised
power and distance. On the bike a keyboard press hid the circle, a tap
restored it and Quit exercise ended the session. On the treadmill the
test let power drain, observed the fall animation and checked that
control returned with the counters cleared.

## Reproduction

```sh
npx vitest run tests/{gym-circle,native-gym-counters,native-gym-collision,player-script-tasks,scm-camera-commands,camera-projection,touch-gxt-text}.test.ts
npx playwright test tests/browser/gym-counters.spec.ts --workers=1 --retries=0
PW_WEBKIT=1 npx playwright test tests/browser/gym-counters.spec.ts --workers=1 --retries=0
```

Chromium uses touch contacts. WebKit uses taps and a mouse pointer
for continuous gestures. Long training sessions, gym access through
the story, physical device timing and matched PC captures remain open.
