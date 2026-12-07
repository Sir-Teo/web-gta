# Open gameplay gaps

The fidelity target is PC 1.0. Engine research also uses the pinned iOS package. See [asset provenance](ASSETS.md).

| Area | Remaining work |
| --- | --- |
| Campaign | Finish a playable run of every mission with its own objectives, NPC tasks, cutscenes, and cleanup. Use the [script census](port/CENSUS.md), [sweep results](port/STATUS.md), and [mission roadmap](port/ROADMAP.md) to find unverified sequences. |
| Side jobs and minigames | One Paramedic replay completed all 12 levels and 78 rescues with staged ambulance positioning, live patient pickups, hospital drop-offs, payouts, and the 176 health cap. Controller runs finished level 1 with and without the audio banks. The longest run also boarded both level 2 patients using regular driving inputs. A staged Vigilante replay cleared 12 waves, credited all 78 suspects as criminals, paid $32,500, unlocked 150 armour, and continued to level 13. Staged aim replays cleared the first wave with the Rhino's standard fire control and a rifle. The rifle replay verified that the script's forced-death flag kept the suspect in the driver's seat. A Los Santos junction replay checks the PC route seed with the vehicle level-transition bit clear and set. Verify both jobs with regular controls throughout. Finish the casino, rhythm, sports, and dating flows. |
| Interiors and customization | Expand ambient interior population and staff, complete clothing, haircut and tattoo model changes, and verify wardrobe and tuning-shop flows end to end. Some shop speech banks are unavailable. |
| Movement and vehicles | Compare movement, camera, and animation transitions with reference traces. Verify specialized vehicle controls, flight choreography, and vehicle damage across missions. |
| Population, police, and combat | Complete task and damage-event responses, population scheduling, cover behavior, roadblock placement, and pursuit and arrest exceptions. See [combat and population](research/COMBAT_AND_POPULATION.md) and [police](research/NATIVE_POLICE.md). |
| Audio | Complete speech selection and dispatch behavior. See [radio and speech asset limits](ASSETS.md). |
| Rendering and streaming | Match reference captures for remaining lighting, effects and equipment behavior. Measure frame pacing, memory and terrain handoffs on long routes and physical phones. |
| Mobile verification | Verify long sessions, browser interruptions, and controls in full missions on physical phones and tablets. Check cached play and recovery at the edge of downloaded terrain. |

Use the [engine census](port/ENGINE_CENSUS.md) for individual routines, the [fidelity audit](FIDELITY_AUDIT.md) for implementation evidence, and the [research register](research/SOURCES.md) for sources.
