# Aircraft gun hard points and velocity lead

Ordinary aircraft gun traces now start at the model's gun dummy or the native
model hard point. The old host position was the fuselage centreline, up to six
units forward according to its collision radius. That point put Rustler fire
between the wings and Hunter fire above its actual gun.

PC CVehicle::GetPlaneGunsPosition (0x6D4290) first returns a nonzero model dummy
at DUMMY_VEHICLE_GUN (13). CVehicleModelInfo::PreprocessHierarchy obtains the
dummy's translation and transforms it through its parents, excluding the clump
root. The pinned aircraft hierarchy descriptors identify this dummy as
`miscpos_a`, hierarchy ID 13, flags 9. The host captures its immutable model
position once when WorldPlane is constructed.

Absent an active dummy, the native positions are right/forward/up:

| Model | Position |
| --- | --- |
| Hunter | 0, 4.41, -1.27 |
| Seasparrow | -0.5, 2.4, -0.785 |
| RC Baron | 0, 0.45, 0 |
| Rustler | 2.19 + 0.2 × (gunId - 1), 1.5, -0.58 |
| Maverick / Police Maverick | 0, 2.85, -0.5 |
| Hydra | 1.48, 0.44, -0.52 |
| Cargobob | 0, 6.87, -1.65 |
| Tornado / unsupported fallback | 0, 0, 0 |

The source refers to Hunter's offset through the missing PC VehicleGunOffset
global. Its pinned executable initializer supplies that value. The other
constants and Rustler spacing agree with the reversed PC function. These
float32 values are initialized by MOVZ/MOVK instructions, rather than stored
as a contiguous float table. The ordinary Hunter position differs from
FIRE_HUNTER_GUN's separate `(0, 4.8, -1.3)` offset, which remains distinct.

FirePlaneGuns (PC 0x6D4D30) advances Rustler's two-bit hard-point cycle before
querying its position: 1, 2, 0, then 1 again. Rejected cooldown attempts leave
it alone, and aircraft retain independent cycles when control changes.
The native world trace origin adds a full timestep of move speed after the
vehicle transform. Browser velocity in metres/second times the current fixed
step in seconds gives the same unit conversion. Scripted Hunter firing retains
its separately supplied native timestep and offset.

The PC implementation returns a nonzero model dummy before Rustler spacing;
this branch order is preserved. The pinned mobile routine instead reaches
its Rustler offset after loading the dummy, so its instruction trace is not
substituted for this PC branch.

Sources at revision 4281f82d8af83e14935ac84a69dfd1ceebb9f256:
[Vehicle.cpp](https://github.com/gta-reversed/gta-reversed/blob/4281f82d8af83e14935ac84a69dfd1ceebb9f256/source/game_sa/Entity/Vehicle/Vehicle.cpp),
[VehicleModelInfo.cpp](https://github.com/gta-reversed/gta-reversed/blob/4281f82d8af83e14935ac84a69dfd1ceebb9f256/source/game_sa/Models/VehicleModelInfo.cpp),
[VehicleModelInfo.h](https://github.com/gta-reversed/gta-reversed/blob/4281f82d8af83e14935ac84a69dfd1ceebb9f256/source/game_sa/Models/VehicleModelInfo.h).
The [constant and descriptor capture](plane-gun-positions-capture.json) checks
the pinned executable hash and the instructions connecting the Hunter global
and dummy field to GetPlaneGunsPosition. It is reproducible:

```
node scripts/content/capture-plane-gun-positions.mjs [path-to-pinned-executable]
```

Units compare all nine captured records, dummy precedence, float32 Rustler
spacing, parent/root transforms, invalid hierarchy rejection, independent
accepted-shot cycles and transformed/velocity-led origins for all five armed
host models. The live model check uses original Hunter, Seasparrow, RC Baron,
Rustler and Hydra assets. Its independent Three transforms agree with every
emitted origin. The outgoing original car/bike occupant check and original
0541 command also pass with the new positions.

The existing attacking Hunter fixture originally spawned its body 0.5 below
the fixed Hydra target's centre. Its native gun was then 1.77 below the target,
and it fired 148 rounds without a damage call. The fixture now aligns only the
initial muzzle height with the target's body centre, using gunPosition's native
offset. The enemy still flies under HELI_ATTACK_PLAYER, with the same gun,
rocket and real-damage requirements. The settled run records six gun calls,
two rockets and two enemy aircraft-damage calls. Its first recorded tracer meets
the target's fuselage. All 21 supported aircraft also pass original-model
construction and disposal after the new dummy cache is installed.

## Paired shots and aim

Rustler and Hydra fire two rounds per accepted trigger. The second uses the
same hard point with its local X reversed before the transform. Each round
gets a separate trace. The firing timestamp, controller feedback and
Rustler cycle advance once per trigger. Hunter, Seasparrow and RC Baron
remain single shots.

The [matching PC implementation](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Vehicles/Vehicle.cpp#L6788-L6824)
agrees with Android arm64. The first shot at 0x6e70f0 precedes a fresh
lookup at 0x6e7124, X negation at 0x6e7128 and firing at 0x6e718c.
The [other PC reconstruction](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Entity/Vehicle/Vehicle.cpp#L3020-L3056)
reuses a point. The browser follows the two sources that agree.

Android FireInstantHit selects the driver or remote player at 0x6fa710–0x6fa774
and 0x6fa8d8, then calls DoDriveByAutoAiming at 0x6fa8f0. The aircraft
branch considers up to 16 nearby peds and 16 vehicles independently.
It divides distance from the shot line by the greater of five units and
distance from the aircraft (0x6fe538–0x6fe544). The [PC model angles](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Vehicles/Vehicle.cpp#L6300-L6327)
gate the correction. The first collision along the resulting ray still
determines impact. Missiles use their own targeting.

The [unit checks](../../tests/plane-gun-position.test.ts) include independent
targets on opposite sides, model angle limits and remote control. The
[browser checks](../../tests/browser/plane-gun-position.spec.ts) cover all
five gun models. Candidate order comes from browser entity pools. Crowded
sectors, dispersion, attached flashes, casing details and retail PC firing
traces remain open.
