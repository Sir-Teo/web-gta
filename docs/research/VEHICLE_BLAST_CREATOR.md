# Delayed vehicle explosion creators

Bikes, boats and aircraft previously kept the delayed explosion timer without
its creator. Their main-loop blast therefore ran as non-player damage even when
CJ's blast destroyed the vehicle. Aircraft follow-up rockets also lost the
creator supplied to their initial explosion.

The game passes the original creator to `BlowUpCar` on timer expiry.
When that call destroys the vehicle immediately, the explosion and its
follow-up rockets use the same creator. The first call for an NPC aircraft
may instead start a crash mission. A later ground impact then reads the fire
creator from a different field.

In the Android build, the timer uses +0x668 (0x6db93c, 0x6dbaf8).
A nonlethal weapon hit crossing below 250 health can set the fire creator
at +0xb58 (0x6db95c–0x6db998). Helicopters also inherit the automobile
collision ignition path (0x6a5580–0x6a55c4). Ground impact, fire timeout
and random burning-aircraft rockets read that fire field (0x6a4110,
0x6a420c, 0x6a4514). A lethal weapon hit alone leaves it unset.

Entering an aircraft now synchronizes the seated player's pose without
calling the full physics update. Running that update at entry could spend
the final 13 ms of an armed timer before the normal game loop had a chance
to receive the explosion event. The [boarding checks](../../tests/aircraft-rotor-contact.test.ts)
cover pilot and passenger entry on a Rustler. The same separation on
[bikes and boats](../../tests/boat-bike-entry.test.ts) preserves a pending
collision sample and hands a queued explosion to the game loop once.

The timer creator is separate from the last damage entity. InflictDamage always
writes its supplied creator to the bomb field, including null; it must not reuse
a previous attacker retained by a later source-less hit. The host currently
preserves the player/non-player distinction, without introducing full native
entity-reference registration for NPC creators.

`scripts/research/native-vehicle-bomb-creator.py` captures the pinned iOS executable
in Unicorn 2.1.4, verifying SHA-256
`9bc5884cc0f671ad426b2d8143ec3db3a88c78ab756685ed4352af7a08471e78`:

- Twenty cases execute InflictDamage's timer/creator fragment at
  `0x1004787c4`–`0x10047880c`, supplying only rand and reference registration.
  They cover null, player, player vehicle and another creator, with five random
  values. The native timer is `(rand & 0x7ff) + 1000`; a null creator replaces
  the old pointer without registering a reference.
- Fifty-two cases execute all of ProcessDelayedExplosion at `0x1004788f8`.
  Only the virtual BlowUpCar call is intercepted. Native arithmetic, the timer
  store and creator passed to destruction all execute. Cases include zero and
  expired timers, fractional steps, boundary rounding and negative/large steps.
- The timer uses a float32 step and scale, a float32 product and unsigned
  truncation. The shared helper now follows those operations. For example,
  step 0.06 subtracts zero, whereas the old double calculation subtracted one;
  a negative step cannot increase the timer.
- The pinned PC ProcessDelayedExplosion also passes m_pWhoDetonatedMe to
  BlowUpCar. Explosion.cpp's aircraft follow-up branch explicitly passes the
  original m_pCreator to the new rocket explosion.

`tests/browser/delayed-vehicle-blast.spec.ts` exercises player and
non-player creators with a PCJ-600, Tropic, RC Baron and Maverick. It
checks the timer handoff and the actual explosion callbacks separately.
The controlled blasts use the normal game loop. Observations are saved
in `artifacts/delayed-vehicle-blast.json`. Full NPC reference lifetimes
remain outside these checks.

See also the captured
[weapon damage gates](VEHICLE_DAMAGE_GATES.md) and the later
[destruction immunity/status captures](VEHICLE_DESTRUCTION_GATES.md). The latter
cover protected timer expiry and destruction after nearby-fire cleanup restores
health, while retaining the creator handoff described here.
