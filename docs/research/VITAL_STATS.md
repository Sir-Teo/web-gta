# Vital stats and the scripted button

Holding the stats control displays CJ's persistent attributes in place of the radar. RYDER3 can disable the button during a scene. Ending a mission also enables the button again, even if the mission never executes its own restore instruction.

## Script and pad lifetime

The supplied Android 2.11.311 ARM64 library was inspected statically. The handler for `0960 SET_PLAYER_DISPLAY_VITAL_STATS_BUTTON` at `0x445f38–60` and `0x446f68–70` gets the specified pad and stores the inverse of the enable operand at offset `0x133`. `CPad::GetDisplayVitalStats` reads this byte at `0x49f6c8`. Mission cleanup clears it on pad zero at `0x40e5d8–e4`. The browser uses the same [pad flags and cleanup](../../src/engine/ScmPads.ts) as the other script-controlled buttons.

Decoding MAIN, all mission blocks and the streamed scripts found three uses in each release, all in mission 25, RYDER3. Offsets are decimal byte positions in the corresponding SCM file.

| Action | Web main.scm | Android mainv1.scm |
|---|---:|---:|
| Disable | 798357 | 857380 |
| Enable | 803244 | 862273 |
| Enable during cleanup | 807386 | 866415 |

The PC reference at revision `0076f9017b4aeef7433957ac2bd8b6988e9df166`, `Hud.cpp` lines 349–355 and `Pad.cpp` lines 1050–1055, excludes vehicle occupants from the shoulder-button display. Tab and the mapped controller button retain that behavior. Android `CHud::Draw` at `0x514030–a0` checks the radar and camera gates and reads the held control without the PC vehicle check. Holding the browser's touch status readout can therefore show riding skills.

## Panel contents

Android `CWidgetVitalStats::Draw` at `0x726384` supplies the [row selection](../../src/ui/nativeVitalStats.ts). Its GXT key array at `0x835250` names the first row `STAT068` (Respect) while the stat index array at `0x26df24` supplies 64 (total respect). The other four normal rows are Stamina, Muscle, Fat and Sex appeal. The header uses `FEH_STA` and `DAY_%d` from the game clock at `0x726774–7f0`.

- The second row uses stamina on foot. In vehicles the branches at `0x726440–488` and `0x726bdc–c44` select flying skill 223, motorcycle skill 229, cycling skill 230 or driving skill 160 for the other classes.
- The swim task adds lung capacity 225 and takes priority over the current weapon. Otherwise weapons 22–32 add `CURWSKL`. Other cases draw five rows (`0x7264b0–4e8`, `0x726bc4–bd8`).
- The Tec-9 and Micro SMG share stat 75. The weapon bar rounds down to completed training intervals, allowing one tenth of a single skill increment for accumulated error. For stat index `s`, one interval is the product of the published `AR_STATS.DAT` entries `s−57` and `s−23`. Values strictly above 999 display full (`0x726a50–bc`). The browser retains the actual training value and updates only the displayed bar.

## Weapon training and notifications

Android `CWeaponInfo::GetSkillStatIndex` at `0x703498–b4` maps weapons 22–31 to stats 69–78 and weapon 32 to stat 75. The Android and packaged copies of `AR_STATS.DAT` have identical rows 12–21 and 46–55. [Weapon training](../../src/weapons/weaponTraining.ts) shares these rates between [practice](../../src/simulation/Progression.ts) and the panel while the data loads. Each loaded value takes precedence over its startup default.

For single-player hits, Android `CStats::UpdateStatsWhenWeaponHit` at `0x4bf904–0x4bfa10` skips capped skills, then awards the increment for the current stat. The notification uses a separate counter. Both the previous skill slot (`0xa14944`) and counter (`0xa14934`) start at zero. Switching slots clears the counter after awarding the hit. Staying in the same slot increments the counter while its previous value is at or below the interval. Once the previous value exceeds the interval, the game requests a notice for that count times the increment and clears the counter.

This makes the first pistol notice due on hit 52. Starting with the silenced pistol switches slots, so the first notice is due on hit 23. At that point the skill is 115, the notice reports a gain of 105 and the rounded Vital Stats bar shows 100. Switching between the Tec-9 and Micro SMG preserves both the skill and the counter. Practice persists in saves. The notification counter lives in the current session.

[Progression tests](../../tests/progression.test.ts) cover those boundaries and the cap. A [Chromium test](../../tests/browser/weapon-skill-progress.spec.ts) sends hits through the game's weapon callback and checks the localized skill message, both bars and expiry. This isolates training from the existing collision and hit eligibility rules.

## Which target earns practice

For weapons 22–32, Android `DoBulletImpact` exits on a clean miss (`0x6ff1e0–f8`). On contact, it checks the shooter's registered lock at `+0x8e0` before falling back to the struck entity (`0x6ff2ec–f4`). Damage and crime reports still identify the actual victim. `SetWeaponLockOnTarget` registers the lock at `0x591ba0–b8`, and `ClearWeaponTarget` clears it at `0x5b7c14`. Free aim uses a separate field at `+0x8e8`.

The [browser host](../../src/main.ts) rechecks the live on-foot touch selection at impact. A valid lock on a pedestrian, occupant or prop can earn practice even when the bullet strikes a wall. An ineligible locked prop can also prevent practice. When the bullet hits the locked prop itself, each impact checks its remaining health. [Lock tests](../../tests/weapon-lock-training.test.ts) cover both directions, release, clean misses and pellet counts.

In [staged Chromium checks](../../tests/browser/touch-foot-targeting.spec.ts), an off-axis pistol shot at an ATM with its collision damage effect disabled earns 0.8 while locked on a pedestrian and zero after release. Each shot removes 50 ATM health and leaves the pedestrian unharmed. The same suite checks a roof attachment at extended range. [Seat checks](../../tests/browser/touch-seat-flags.spec.ts) confirm a fatal driver hit earns practice once. During the two-second coast the patrol retains its driver, but only the living passenger remains targetable. [Gang crew tests](../../tests/gang-seated-kills.test.ts) check the same timing.

## Shotgun contacts

The comment above the shotgun rows of `AR_STATS.DAT` specifies a skill increment per pellet. Android `FireInstantHit` at `0x6fafcc–0x6fb050` counts contacts, then calls `DoBulletImpact` for each contact. The last call carries the accumulated hit count. The practice check runs before damage at `0x6ff2cc–0x6ff3ec`. A pedestrian must be alive and outside CJ's group. The [pedestrian test](../../tests/browser/ped-bullet-blood.spec.ts) confirms that a pistol still earns 0.8 if bullet protection prevents damage. A vehicle must have positive health, accept damage, lack bullet protection and be unwrecked. The [vehicle flag test](../../tests/browser/vehicle-damage-flags.spec.ts) checks the M4 counter on cars, bikes, boats and aircraft.

For pedestrians and vehicles, the [weapon system](../../src/weapons/WeaponSystem.ts) uses the existing pellet contacts to train a skill while applying damage once. A pump shotgun that lands seven of its fifteen pellets earns 4.2 points. This also advances the notification counter by seven. A successful tyre burst on an eligible vehicle counts once. For a shot transferred from the vehicle body to an occupant's head, the browser samples the occupant's collision spheres for practice and falls back to the head sphere if necessary. This approximation preserves the existing single head-hit damage. Without a lock or readable rider health, practice depends on the host accepting the hit. Secondary rays remain unverified.

[Shotgun tests](../../tests/shotgun-training.test.ts) cover the three shotguns, misses, riders, passengers, crew, tyres and protected vehicles. The [browser test](../../tests/browser/weapon-skill-progress.spec.ts) shoots at an empty Boxville, counts hits from health loss and checks the resulting skill stat. It leaves the random spread enabled.

## Shooting objects

Android `DoBulletImpact` at `0x6ff328–350` checks positive health, a nonzero collision damage effect and a collision damage multiplier of at least 0.5. These are the live health at `+0x1b8`, the effect byte at `+0x1a8` and the float at offset `0x18` in the data record referenced by `+0x1c4`. The data loader at `0x551780–854`, `SetObjectData` at `0x53cec0–f4` and the health subtraction at `0x53a57c–5a4` confirm the fields. The APK and [published OBJECT.DAT](../../public/play/world/files/object.dat) agree on these two data columns for all 994 definitions before the terminator. Of these, 298 pass both data checks. A script can temporarily disable the effect with `07F7` and still reduce health.

The [object impact loop](../../src/simulation/nativeObjectDamage.ts) checks eligibility before each hit. A regular bullet applies one impact. A shotgun applies each contacting pellet, then the original centre hit for an object. At `0x6fb068–7c`, entity type 4 branches to `0x6fae98–b0` for that final `DoBulletImpact` with the original contact and a zero pellet flag. Even a loose prop takes the ordinary 50 damage after the push at `0x6ff9e8–0x6ffa08`. Breakables use their gun-break settings. Once a prop loses collision, the remaining impacts cannot train the weapon. This uses the browser's existing physical prop and script-object lookup. The glass-pane handler remains separate.

[Unit tests](../../tests/object-weapon-training.test.ts) check the inclusive threshold, the final centre hit, destruction and NPC fire. [Chromium tests](../../tests/browser/weapon-skill-objects.spec.ts) shoot a Grove Street cardboard box and a scripted CAT2 ATM. The ATM loses 50 health per impact. Two pistol hits leave 900 health, so the two shotgun blasts together earn 18 increments, or 10.8 points. The [assisted CAT2 bank replay](../../tests/browser/cat2-bank.spec.ts) also verified all three ATMs and their cash pickups through stage 29. It stopped before the escape.

## Verification and scope

[Unit tests](../../tests/native-vital-stats.test.ts) check the pad lifetime, row choices and interval boundaries. [Chromium tests](../../tests/browser/vital-stats.spec.ts) execute the packaged RYDER3 switch instructions, a mission termination and the FUDHLP3 tutorial in staged free roam. They check the Tec-9 bar, a mounted BMX with touch and keyboard controls, the held shoulder button, touch cancellation and screenshots at two phone sizes. These checks cover the scripted HUD behavior in Chromium. They do not replay all of RYDER3 or validate physical phone hardware. The web layout retains its own fonts and touch hit regions.
