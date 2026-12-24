# Customs Fast Track

The first visit to the ship in mission 69 (STEAL4) exposed three separate physics errors. The browser could leave a taut hook suspended beside the ship, kick a newly revealed car up onto the container, or damage it before its first drive. The fixes apply to rope weights and temporarily ignored collision pairs across the game.

## What changed

- **Hook motion.** Rapier had advanced the weight but the rope solver still read the last script transform. When a position rounded just outside the rope length, the correction could repeatedly put the hook back in the same spot. [ScriptObjectViews](../../src/simulation/ScriptObjectViews.ts) now synchronizes active hook and load bodies before the constraint runs. Pending script writes take precedence. Only the usual update advances the settling timer.
- **Wheel contact.** The chassis contact filter could suppress a container while the suspension still treated it as road. [WorldCar](../../src/simulation/WorldCar.ts) now checks the same body pair for each suspension query. In an isolated two-car check, the station wagon and Jester used to end above 6 m. With the pair filtered they settled at 3.27 m and 3.23 m, on four wheels.
- **First impact.** A car and its container can finish loading between two script ticks. Physics used to run once before the interpreter retried the collision command. The station wagon lost more than half its health in that single step. [ScmMission](../../src/simulation/ScmMission.ts) now records the pending pair on the object. [The world loop](../../src/main.ts) binds it before the first wheel queries and contact solve. Separation or deletion still ends the exception.

## Reference checks

The PC links below use gta-reversed revision `7beed6d04d`. Android addresses are virtual addresses in the supplied modified 2.11.311 arm64 `libGame.so` with SHA-256 `4c6a7445e30b27afdda781302e4db9bac89c28fc1181b68b1eef16f84d6a282e`.

| Behavior | PC source | Android arm64 |
| --- | --- | --- |
| Use the weight's current position for the rope constraint | [CRope::Update](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Rope.cpp#L393-L405) | 0x4B8230–0x4B8254 selects the matrix or placement position and calls UpdateWeightInRope. |
| Check the ignored body in either direction | [CVehicle::SpecialEntityPreCollisionStuff](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Entity/Vehicle/Vehicle.cpp#L492-L496) | 0x6D9B74–0x6D9B88 checks both pointers. At 0x6D9CF8 it sets the ignored result and flag 0x1000. |
| Suppress suspension lines on that pair | [CAutomobile::ProcessEntityCollision](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Entity/Vehicle/Automobile.cpp#L1735-L1742) | 0x6AFFF8 tests the flag byte. 0x6B002C clears the line count and 0x6B02D0 restores it. |

[CPhysical::ProcessCollisionSectorList](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Entity/Physical.cpp#L3961-L3971) releases either ignored reference when the bounds separate.

The PC and Android mission scripts agree on the following checkpoints. Offsets are decimal positions in `main.scm` and `mainv1.scm`.

| Check | PC | Android |
| --- | --- | --- |
| First, second and third drop zones | 1770628, 1772927, 1775924 | 1829290, 1831585, 1834422 |
| Choose the load on a repeat visit | 1772460–1772488 | 1831118–1831146 |
| Ignore the second and third open containers on the first visit | 1774029, 1776936 | 1832687, 1835434 |
| Set the Jester to 2,000 health | 1779258 | 1837748 |
| Calculate the reward from integer car health divided by 1,000 and multiplied by 5,000 | 1789606–1789642 | 1848096–1848132 |
| Pay the player, award five respect, advance progress and register STEAL_4 | 1795394–1795440 | 1853884–1853930 |

## Reproduction

The [swing test](../../tests/browser/crane-swing.spec.ts) starts at the edge of the rope's reach and requires the hook to return under a stationary arm. The [dock test](../../tests/browser/dock-car.spec.ts) issues the command while the vehicles are loading. It checks health, vertical travel, sideways drift and contact with the ground. The [crate and helicopter tests](../../tests/browser/script-object-car-collision.spec.ts) check that the exceptions expire.

The [full replay](../../tests/browser/steal4-crane.spec.ts) launches the first-visit branch with city access, assisted player travel and car entry, an M4 and assisted aim. It steers, raises, lowers and releases through keyboard input. The original script handles all three reveals, the attackers, Cesar and the garage. It checks the health-based payment, mission key, respect, progress and control on return.

This covers the browser with static PC and Android comparisons. Normal campaign entry, the branch where the second container holds the Jester, unaided play, and timing on an Android device remain unverified.
