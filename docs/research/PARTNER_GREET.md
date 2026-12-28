# Paired NPC greetings

TASK_GREET_PARTNER (0823) now gives two on-foot NPCs coordinated approach, facing, handshake
and chat stages. It previously skipped SYN5's single site at SCM 1671665. That instruction
names the NPC in global byte offset 528 and the NPC in local 35, with bias 0.5 and style 5.
Both task records remain active until the pair finishes or is cancelled. Android MAIN's
mission 64 has the same instruction at 1730406 with global byte offset 524 and local 43.
The supplied 2.11.311 and browser scripts each have one greeting site.

## Android alignment

The ARM64 greeting constructor at `0x686058–0x6860b0` sets the alignment flag at +0x71
and task type 1203. The parent turns each participant toward the other after that
participant's walk completes (`0x6851f8–0x685228`). Task 920 then leads to a 50 ms
stand in phase 4 (`0x6854c4–0x6854f0`).

The peer checks at `0x685304–0x68538c` and `0x685448–0x6854ac` assign roles. A walker
that has to wait for its partner holds position. If both are waiting already, the first
to check takes the moving role. In phase 5, the stationary participant waits for the
other to reach phase 6 (`0x6853e8–0x685440`).

At `0x685568–0x685744` the moving participant checks the live horizontal separation.
The rounded distance must be strictly above 0.99 and below 1.01 metres. Outside that
interval, the target is one metre from the stationary partner along the line between
them. Each correction is at most 0.02 metres, followed by another 50 ms stand.
The code writes a local movement shift at +0x634, read by `CalculateNewVelocity`
at `0x589a14–0x589a98`. The 151-call abort check at `0x685c20–0x685c5c` applies
to the walk. A blocked alignment can keep retrying. The handshake sequence opens
with another turn toward the partner at `0x686204`.

## Native observations

The pinned iOS opcode-2000 table is `0x1001fd234`. The handler starts at `0x1001fb588`,
tail `0x1001fc67c`. It constructs two CTaskComplexPartnerGreet tasks through `0x100420a40`
(constructor body `0x10042094c`), assigning the first as lead speaker and the other as
listener, each with the other ped as partner. The derived vtable is `0x1005befb0`.

The parent CreateFirstSubTask (`0x100420308`) begins a 50-ms stand. ComputeTargetPositions
(`0x10042012c`) interpolates a shared centre with the supplied bias and normalizes the full
3D partner direction. A zero direction uses CVector's +X fallback. Horizontal distances below
0.7 shift the centre toward a 0.75-unit clearance, with bounded corrections; unresolved pairs
abort. The final targets are half a unit to either side of that centre. Walking uses move
state 4 and radius 0.1. Parent ControlSubTask (`0x1004203b8`) aborts a go-to on its 151st call.
CreateNextSubTask (`0x10041f988`) coordinates arrival, facing and final alignment with its peer.

GetPartnerSequence (`0x100420bc0`, style table `0x1004211c0`) first faces the partner, then
chooses the following group-52/GANGS clips:

| Style | Lead | Listener |
| ---: | --- | --- |
| 0 | hndshkaa | hndshkaa |
| 1 | hndshkba | hndshkba |
| 2 | hndshkca | hndshkcb |
| 3 | hndshkda | hndshkda |
| 4 | hndshkea | hndshkea |
| 5 | hndshkfa | hndshkfa |

Other styles omit the handshake clip. Each role also draws four delays of
`3000 + trunc(float32(float32((rand() & 65535) / 65536) * 4000))` milliseconds and a fifth
random low bit. After a one-second stand, the lead stands for the first delay and chats for
the second; the listener chats for the first and stands for the second. When the bit is set,
both add the third stand and fourth chat. Native DoHandSignal steps also occur in this sequence.
The PC reference's greeting sequence method is marked unreachable; these observations come
from the iOS executable rather than treating that placeholder as an implementation.

Reference identities are in [BUILDING_MODEL_SWAPS.md](BUILDING_MODEL_SWAPS.md). Ignored
disassemblies are `artifacts/native-partner-{next,greet-sequence}.asm`.

## Data, integration and limits

The published GTA3.IMG already carries gangs.ifp at offset 925761536, length 198656. Its
packed chunk is 1917, expanded offset 315392, SHA-256
`fbb234548949fac95846de0e0bf4835acf770c7d10b24663cc63a8a07d20ba2e`.
Existing animation loading supplies the handshake poses and PED/IDLE_CHAT.

The browser tracks arrival and facing separately for each participant. A correction
goes through the ped's normal movement sweep once, with a new distance check after
the stand. The handshake uses actual
animation progress, retaining a finished handshake frame while the other association runs,
and timed chat/stand orders for the postlude. Replacing or clearing either primary task,
losing a participant, or approach timeout clears both memberships and records. Ordinary task
records stay associated through the pair's internal pauses.

Player, vehicle-occupant and self-partner forms fail explicitly. The shared browser stages
do not reproduce the complete native task graph, animation callbacks, abort priorities,
streamed-animation references or IK. On level ground the browser applies the horizontal
shift directly in world space. The browser processes the script's first participant
first on tied arrivals. Native task scheduling and slope corrections can differ.
The native 151-call
limit is represented at the browser's thirty-Hz AI cadence. Slopes, collision interruptions,
every animation interaction and exact peer timing remain unverified. Hand-signal/finger
model steps and speech are not integrated here; SYN5's mission ped types have no gang hand
signal. The [connected replay](PIER_69.md) covers SYN5 completion.
Retail pose and timing parity remain unverified.

## Checks

The [alignment replay](../../tests/browser/partner-greet-alignment.spec.ts) delays
one walker and moves the other after arrival. It blocks the moving participant for
2.2 seconds, then verifies that both reach the F handshake with the first walker
still in place and the separation inside the strict interval. This stages the original
instruction with two street actors, independent of the connected mission replay.

[Helper checks](../../tests/native-partner-greet.test.ts) cover the exact spacing
limits, 2 cm correction, biased 3D targets, clearance corrections and aborts, coincident
positions, all six clip pairs and random postlude timing/roles. [Integration checks](../../tests/script-partner-greet.test.ts)
execute SYN5's original instruction, verify both records through all stages, exercise one
partner waiting, primary-task replacement, timeout, death and explicit player rejection.

The browser executes the original SYN5 instruction with real NPCs. Both walk into handshake
range and face one another; pausing one association keeps its peer's completed clip waiting.
The real chat postlude finishes both records. A second C-style greeting selects the distinct
CA/CB clips, and clearing one participant clears both. No skipped commands, script failures
or page errors occur in that focused run.

Two 120-second SYN5 opening probes (October 22) report no skipped commands, script failures
or page errors. Neither reaches the greeting instruction: the literal-coordinate probe waits
at the first character-distance objective, and the radar bot approaches its ally on the lower
dock but does not traverse the height difference. Both report 5% instruction-offset coverage,
not mission completion. Separate state sampling confirms the initial SYN5_AA audio finishes
and local stage 88 reaches 3; this is not a stalled dialogue. Results are saved as
`artifacts/port/syn5-greeting-{mission,bot}-opening-oct22.json`, with diagnostic state in
`artifacts/syn5-opening-diagnostic.log`. The historical sweep is preserved.
