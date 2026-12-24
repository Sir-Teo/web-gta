# Vehicle upgrades in storage and damage in campaign saves

Two save paths own different vehicles. A hideout stores a released car and
its fittings. A campaign checkpoint can keep a parked vehicle still owned by
a script. Damage on that parked vehicle used to disappear even though its
health survived.

## Garage restore order

The supplied modified Android 2.11.311 arm64 library and the pinned PC
sources agree on the order. The Android addresses are static observations.

| Evidence | Effect on the web game |
| --- | --- |
| Android CStoredCar::StoreCar at 0x3f72e4 and the PC [flags](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/garages.h#L18-L25) and [writer](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/garages.cpp#L2087-L2132) | [Storage](../../src/simulation/storedVehicles.ts) keeps the stereo, hydraulics and nitro bits separately from the fitted models. Older records with the stereo or hydraulic kit still work. |
| Android CStoredCar::RestoreCar at 0x3f7560 and the PC [streaming checks](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/garages.cpp#L2134-L2156) | [WorldFleet](../../src/simulation/WorldFleet.ts) waits for the car, upgrade models, linked parts and paint dictionary. A rejected request can retry while the garage retains the record. Parts with no drawable model remain valid. |
| SetupUpgradesAfterLoad at 0x3f7b2c, SetRemap at 0x3f7b38 and the [PC restore](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Control/garages.cpp#L2255-L2277) | [Refitting upgrades](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Vehicles/Vehicle.cpp#L5938-L5949) gives a nitro kit its default charge. The saved count overrides it afterward, including an empty bottle. Android copies the count at 0x3f7b50–54. |
| Android flag and four colour bytes at 0x3f7b4c–78 and [PC remap handling](https://github.com/Almamu/gtasa-pc-matching/blob/7703484ad4faf6b1ecccce98122eec8ce0a95c26/src/Game/Vehicles/Vehicle.cpp#L798-L815) | The garage paintjob keeps the saved primary colour when its texture arrives. Applying a fresh paintjob later can turn the primary colour white again. |

The [Sultan test](../../tests/browser/garage-upgrades.spec.ts) installs
four upgrades, repaints the car and spends a charge before closing the
garage. It checks all four wheel models, the texture, four colour indices
and remaining charges after a reload and a failed wheel request. A second
garage cycle covers a spent kit and a different paintjob.

## Saving while the door is closed

Web storage can write the garage between two downloads. In the
[two-car test](../../tests/browser/safehouse-garage.spec.ts) the Buffalo
loaded first. Clearing its slot immediately left only the other car in
local storage. [ScmGarages](../../src/engine/ScmGarages.ts) now remembers
which cars are standing inside, skips them on retry and clears the row
when the door can start opening. This timing rule addresses a web save
failure. It was not observed on a phone.

## Parked mission vehicles

Android CAutomobile::Save at 0x565fa4 writes 24 more bytes from offset
0x758 after the base vehicle. Load reads the same block at 0x566044–4c.
The [PC implementation](https://github.com/gta-reversed/gta-reversed/blob/7beed6d04dc4a113dcce06e096c1d432882896de/source/game_sa/Entity/Vehicle/Automobile.cpp#L3425-L3437)
names the damage manager. The [campaign table](../../src/simulation/campaignVehicles.ts)
records the web model's seven panel, six door, four light and four wheel
states plus the visible damage flag. It checks each array before replacing
the campaign. Earlier saves can omit this field. [WorldCar](../../src/simulation/WorldCar.ts)
updates component visibility and tyre state without replaying an impact.

The [Angel Pine check](../../tests/browser/campaign-vehicles.spec.ts) locks
a damaged Buffalo and reloads it twice. A newly applied collision on a
locked car could change a missing door into a closed one. The test checks
the actual bonnet and door meshes as well as the flat tyre and saved values.

This covers the damage states available in the web car. It does not store
hinge angles, detached debris, suspension motion or an in-progress nitro
burn. There is no evidence here for copying the garage's entire upgrade
list into an ordinary [campaign vehicle save](CAMPAIGN_VEHICLES.md).
