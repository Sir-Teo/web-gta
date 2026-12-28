# Timed attacks on foot

The packaged web scripts and Android 2.11.311 scripts each contain 34
`TASK_KILL_CHAR_ON_FOOT_TIMED` (07A5) instructions. There are 28 in
the missions and six in streamed scripts. SYN6 uses four seconds at
web mission offsets 8724, 8886 and 8985 (Android 8664, 8826 and 8925).

## Which clock runs

The Android handler passes the signed duration to `CTaskComplexKillPedOnFoot`
(0x43c164–18c). The constructor saves that duration at +0x3c and the
current game clock at +0x38 (0x619ee0–f0c). Cloning calls the constructor
again (0x625300–318), so a later sequence step starts with a fresh clock.

`ControlSubTask` (0x61abfc–ac68) skips timeouts below one millisecond.
For positive durations it requests an urgent abort only when the unsigned
millisecond clock is **strictly greater** than the 32-bit sum of start
and duration. The check precedes the target health test and still applies
during [signalling](SIGNAL_AFTER_KILL.md). The browser checks the deadline
on the next active update, including for attached gunners. Time spent in
another area counts. The browser advances to the next order directly
instead of modelling the native zero-duration stand task after the abort.

Ordinary 05E2 and the [0634 crouch variant](VERTICAL_BIRD.md#crouching-under-orders)
pass −1 (0x42d4ec–514 and 0x42d304–32c). The latter's delay controls the
armed subtask. Both script sets have 25 mission uses of 0634 plus one
in the streamed bouncer script. Only the flag-4 path checks the timer
independently. The flag-1 path also requires a pulse from the parent
(0x61e398–404). Its trigger remains unverified.

## Checks

The [live regression](../../tests/browser/script-kill-timed.spec.ts) runs
the packaged SYN6 instruction at web file offset 1641291 on both a
Maverick gunner and a foot guard. It changes their visible area for
1.8 seconds and checks both task statuses before and after four seconds.
The check covers this staged command only.
Unit checks cover [nonpositive times](../../tests/native-scripted-ped-tasks.test.ts),
[the exact deadline](../../tests/script-driveby-native-collision.test.ts)
and [activation and signalling](../../tests/signal-after-kill.test.ts).
