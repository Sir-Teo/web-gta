# Native particle effects (effects.fxp)

The playable world loads `models/effects.fxp` and `models/effectsPC.txd` from the packaged world resources and runs the San Andreas FX system on them: 82 systems, 161 emitter prims and 36 rasters.

## Transcribed from the reversed game

Source: gta-reversed revision `0076f9017b4aeef7433957ac2bd8b6988e9df166`, `source/game_sa/Fx`.

- **Loading** (`src/assets/fxProject.ts`): `FxManager_c::LoadFxProject`, `FxSystemBP_c::Load` (version 109 fields, cull distance in 256ths, bounding sphere), `FxPrimBP_c::Load` (buffered prim matrix in int16 32767ths, four texture slots, blend IDs), `FxEmitterBP_c::Load` (LOD start/end in 64ths) and `FxInfoManager_c::Load` (TIMEMODEPRT only after emission infos). Each info uses its constructor's channel count and key storage: float keys, int16 thousandths (`FxInterpInfo32_c`), uint16 256ths (`FxInterpInfoU255_c`) or int16 128ths (`FxInterpInfo255_c`). Key times are uint16 256ths. Every channel rewrites the shared time array, so the last channel's times win.
- **Info evaluation**: every `FxInfo*_c::GetValue`, including time-mode-particle selection (`currentTime / length` otherwise), emission rate integration with the loop wrap, friction `pow(f, dt * 50)`, wind through `SetWindData`, jitter, noise, force, attract point and line.
- **Systems**: `FxSystem_c::Play`, `PlayAndKill` (only play mode 0), `Stop`, `Kill`, `Pause`, `SetConstTime`, `SetRateMult`/`SetTimeMult` (thousandths), `SetVelAdd`, `CopyParentMatrix`, `GetCompositeMatrix` and `AddParticle` (surface lighting below 0.6 lowers brightness to `1 - 0.6 + light`).
- **Emission**: `FxEmitter_c::CreateParticles` (LOD visibility, rate multiplier, wind/rain ranges, whole particles with sub-frame time and fractional carry) and `FxEmitter_c::CreateParticle` (life bias, box or sphere position, cone direction via `RotateVecIntoVec`, velocity override, `VelAdd`), plus the 1000-particle pool and `FreeUpParticle` for must-create systems.
- **Triggers**: `Fx_c::InitStaticSystems`, `CExplosion::AddExplosion` system selection and the four fuel bursts during the first 200 ms, `CFire::CreateFxSysForStrength`, `CWeapon::DoWeaponEffect` (`CreateMatFromVec`, copied parent, must-create, constant time 1), `CWeapon::AddGunshell`, `CVehicle::AddDamagedVehicleParticles` (650–250 health, constant time from health), `CAutomobile::ProcessCarOnFireAndExplode` fire at the engine dummy, `CVehicle::AddExhaustParticles`, `CAutomobile::DoHeliDustEffect`, damaged-aircraft overheat smoke and fire (authored bands at 65%/25% of the 800-health pool through the same car systems, fuselage-centre anchor; plane smoke ejectors are not reversed), and `cBuoyancy::AddSplashParticles` for aircraft and cars in water (`SimpleCalcBuoyancy`'s splash edges, where both footprint samples have the water line between half height and the top of the adjusted bounds, including the original's +X edge that reads the +Y row; `prt_watersplash` particles every half unit along the edge, pushed out from the body at the move speed capped to 0.1 units per frame and thrown up at 120 times the fall speed, `FxPrtMult_c(1, 1, 1, 0.1, 0.5, 1, 0.2)`, at the native 30 fps frame rate).

## Android particle timing and water sounds

The Android 2.11.311 project agrees with the packaged desktop data except for two gas systems. Touch mode applies those differences at load time. `teargasAD` reaches 6 particles/s at two seconds and `teargas` emits 10/s. Its last alpha key has time zero. Because the channels share key times, this selects RGBA (128, 128, 128, 30) from birth. Desktop keeps the packaged 15/s and 30/s rates and the colour fade.

- At `0x4de7f4` the rate integral visits each key in order. A duplicated timestamp can change the rate instantly. The last bright interval of `gunflash` ends at 25/256 s, where both the 1200/s and 0/s keys land. A frame that crosses the last key stops integrating there. Later frames use its value for the full interval.
- At `0x4da2b8–0x4da4cc` the emitter scales the integral by distance, the system rate and the current Visual Effects setting (half at low, three quarters at medium). It emits whole particles and carries the fraction forward. The separate manual `AddParticle` path retains its random quality check.
- At `0x4e1500–0x4e18e4` mode 0 plays through after the initial camera test. Modes 1 and 2 freeze their clocks outside the frustum or at the distance limit. On return only the emission interval gains 0.25 s. Mode 1 holds the last key. Mode 2 wraps, observing a delay only for a positive minimum interval. A one-shot still samples the crossing frame at time zero before its remaining particles drain.
- At `0x4d78d0` a hydrant uses a 25 m camera check and an unrotated frame. The two emitters already point up. At full strength they release 10 and 20 particles/s for ten seconds. The system owns event 137, shared with `water_fountain` and `water_fnt_tme`. The hiss and jet follow the system position. On stop the jet mutes and the hiss falls by 1 dB per positive playback update. Destruction cancels both.

The [project](../../tests/fx-project.test.ts), [system](../../tests/native-fx.test.ts), [hydrant](../../tests/native-hydrant-fx.test.ts) and [audio](../../tests/native-hydrant-audio.test.ts) checks cover these behaviours. The Android reference is static code and data, without a device capture.

## Motorcycle and quad fires

At `0x6b8e24–0x6b8eac`, a motorcycle below 250 health attaches `fire_bike` to the model's engine dummy. A quad uses the automobile branch and `fire_car`, including the vehicle velocity. Pedal cycles skip both. Between 250 inclusive and 650 exclusive, a motorbike can show engine smoke. Drowning suppresses the smoke. Shallow water alone leaves it visible.

The burn timer still advances on a sleeping motorcycle. It adds whole milliseconds per game frame and triggers a single explosion after passing 5,000 ms. Frozen vehicles and direct playback retain their previous holds. Each new flame posts the vehicle warning once. A scripted rider on a motorcycle or quad already at zero health can be thrown off without taking damage from that warning. The direction-zero launch keeps the actor's prior velocity. For seated script actors the host assumes zero independent velocity, while the player keeps the vehicle velocity.

The [burn timer and launch tests](../../tests/bike-burn.test.ts) cover those boundaries. The [vehicle effects tests](../../tests/vehicle-fire-fx.test.ts) and [browser audio check](../../tests/browser/native-vehicle-fire-audio.spec.ts) verify attachments, sound ownership and cleanup.

## Reconstructed (not reversed upstream)

These addresses are still `plugin::Call` in gta-reversed; the browser behaviour is a documented reconstruction that feeds the native blueprints:

- `FxEmitterBP_c::UpdateParticle` (0x4A21D0): life, movement infos, Euler integration, ROTSPEED per-particle direction and speed, float (clamp to water) and underwater (die when crossing the surface) handling. Ground collision reflects with BOUNCE, SPEEDMULT and BOUNCEERROR; the reversed body does not type-check dimensionally.
- `FxEmitterBP_c::Render` (0x4A2C40): screen-aligned quads rotated by the particle angle, SPRITERECT corners in size units, DIR/velocity-aligned quads, velocity trails (world trails read TRAILTIME as native frames, screen trails as milliseconds), FLAT quads, ANIMTEX raster slots, COLOURRANGE per channel random, COLOURBRIGHT symmetric brightness bias, size bias with one shared random, and non-self-lit particles scaled by `FxManager_c::Render`'s `(1 - DN balance) * 0.6 + 0.4`.
- The integer variants of `FxInterpInfo*_c::GetVal` use the same piecewise-linear search as the float version.
- `Fx_c::AddBlood`, `AddSparks`, `AddBulletImpact`, `AddDebris` and `TriggerGunshot`: particle counts, colours and speeds are reconstructions; surfaces pick their `SURFINFO.DAT` BULLET_FX column.

The iOS ARM64 world render passes a zero heat-haze mask at `0x1002408dc`. The emitter renderer recognizes info kind `0x4008` at `0x10027c408` and skips drawing that emitter in the normal pass at `0x10027c490`. All nine heat-haze emitter slots in the iOS effect definitions match the browser's loaded definitions. The browser skips these emitters before allocating geometry or updating vertex buffers. Their particles still count toward the shared pool and expire through the standard FX lifecycle. [iOS reference package](https://github.com/Google61/gta3sa.app/tree/67f70cb72eb207aeca650ea9e8c10b0e7dda166a)

Known gaps: wading feet emitting `water_splsh_sml` on an authored stride cadence because `TriggerFootSplash` is not reversed, wake particles, wood shatter and the prt_smoke render path (no SMOKE infos exist in the PC file). Boats are drivable now, with their spray, stern splashes and wake ribbon ([playable boats](PLAYABLE_BOATS.md)); glass shards come from the `CGlass` port (`src/simulation/nativeGlass.ts`); and `CWeather`'s wind and rain (`src/world/nativeWeather.ts`) reach the FX manager through `WorldFx.weather`.

## Verification

- `tests/fx-project.test.ts`: all 82 systems and 161 prims parse; quantized keys, info offsets, bounding spheres and prim matrices match the native storage.
- `tests/native-fx.test.ts`: one-shot explosion burst and self-destruction, pool cap, LOD/cull, overheat constant time, AddParticle brightness and colour storage, flamethrower emission direction and kill handshake.
- `tests/browser/native-fx.spec.ts` renders fire, a car explosion with fuel bursts, flamethrower and blood through WebGL (`artifacts/native-fx.png`). It checks that a live heat-haze emitter allocates no mesh and its companion flame still draws.
- In-game probes: rocket and molotov explosions, M4 impacts and shells, car overheat smoke → fire at the engine dummy → explosion_medium, flamethrower, extinguisher and spray can mists, and exhaust puffs while driving.
