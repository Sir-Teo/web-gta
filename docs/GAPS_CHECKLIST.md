# Open gameplay gaps

The fidelity target is PC 1.0. Engine research also uses the pinned iOS package. See [asset provenance](ASSETS.md).

| Area | Remaining work |
| --- | --- |
| Campaign | Finish a playable run of every mission with its own objectives, NPC tasks, cutscenes, and cleanup. Use the [script census](port/CENSUS.md), [sweep results](port/STATUS.md), and [mission roadmap](port/ROADMAP.md) to find unverified sequences. |
| Side jobs and minigames | Finish end-to-end verification of Paramedic, Vigilante, and the remaining casino, rhythm, sports, and dating flows. Trace Vigilante's level-transition switch and criminal flags. |
| Interiors and customization | Expand ambient interior population and staff, complete clothing, haircut and tattoo model changes, and verify wardrobe and tuning-shop flows end to end. Some shop speech banks are unavailable. |
| Movement and vehicles | Compare movement, camera, and animation transitions with reference traces. Verify specialized vehicle controls, flight choreography, and vehicle damage across missions. |
| Population, police, and combat | Complete task and damage-event responses, population scheduling, cover behavior, roadblock placement, and pursuit and arrest exceptions. See [combat and population](research/COMBAT_AND_POPULATION.md) and [police](research/NATIVE_POLICE.md). |
| Audio | Complete speech selection and dispatch behavior. See [radio and speech asset limits](ASSETS.md). |
| Rendering and streaming | Match reference captures for remaining lighting, effects and equipment behavior. Measure frame pacing, memory and terrain handoffs on long routes and physical phones. |
| Mobile verification | Verify long sessions, browser interruptions, and controls in full missions on physical phones and tablets. Check cached play and recovery at the edge of downloaded terrain. |

Use the [engine census](port/ENGINE_CENSUS.md) for individual routines, the [fidelity audit](FIDELITY_AUDIT.md) for implementation evidence, and the [research register](research/SOURCES.md) for sources.
