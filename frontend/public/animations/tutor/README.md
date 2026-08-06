# Tutor mascot (Rive)

Runtime file for the Hatch learner coach avatar.

| File | App path |
| --- | --- |
| `salesnest.riv` | `/animations/tutor/salesnest.riv` |

Wired in `src/features/hatch-course-rooms/screenFlow/tutorShell/coach/tutorRiveConfig.ts`.

## State Machine 1 inputs

| Name | Type | Role |
| --- | --- | --- |
| `isTalking` | boolean | `true` while coach TTS is audible |
| `correct` | trigger | Correct answer / celebrate |
| `wrong` | trigger | Wrong answer |

## Required SM graph

- Entry → idle
- idle ↔ talking (`isTalking` true / false) — Loop the talking timeline
- idle → correct (`correct` trigger)
- idle → wrong (`wrong` trigger)
- talking → correct / wrong (same triggers; recommended)
- correct → idle (on Animation End)
- wrong → idle (on Animation End)

Feature-local still (PNG fallback / design ref) lives next to the coach code:

`src/features/hatch-course-rooms/screenFlow/tutorShell/coach/animations/tutor-mascot.png`
