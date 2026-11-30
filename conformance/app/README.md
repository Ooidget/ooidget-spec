# Application host cases

Tests a platform runtime against the [application host interface](https://ooidget.org/spec/app-host), headless: a
script of what an application and a person do to a window, and what must be observed. That section is a draft, so these
cases are in no conformance profile.

| File | What it is |
|---|---|
| `cases.json` | `{ "section", "about", "cases": [ … ] }` |
| `bundle.json` | The one bundle every case opens its windows from. |
| `fonts/` | A face for the text width case (a subset of JetBrains Mono, [OFL](fonts/JetBrainsMono-OFL.txt)). |
| `run.mjs` | Runs the cases and compares. |

## Running them

A runtime has a **driver**: a program given a script's file name, which prints what it observed as JSON and exits 0, or
says on stderr why a step cannot be done and exits non-zero.

```sh
node conformance/app/run.mjs <runtime> <driver command...>
```

- **native**: ooidget-native's `ooidget_app_drive` (`app/tests/Drive.cpp`); its CTest `ooidget_app_case_tests` runs
  this: `node conformance/app/run.mjs native <build>/ooidget_app_drive`.
- **web**: ooidget-web's `tests/app-drive.mjs`; `node --test tests/app-cases.test.mjs` there runs the cases through it
  (`runCase(runtime, case, drive)`, the driver a function).

## A script

`{ "fonts": [[family, file]], "bundle": file, "steps": [ … ] }`; `run.mjs` writes it from a case. Each step is an object
of one member. Points and sizes are in design units. A driver's clipboard is its own, never the system's.

| Step | What is done |
|---|---|
| `"open": { "root", "width", "height", "state"? }` | A headless window, in place of the one before. |
| `"draw": null` | A frame. A native headless window is laid out only by one, so a case draws before pointer input. |
| `"set": patch`, `"trySet": patch` | State set. `set` fails the script when refused; `trySet` records `accepted`. |
| `"call": { "method", "arguments"? }` | A method of the root called; `accepted`. |
| `"keep": name` | The window's state now, kept under that name. |
| `"root": { "root", "state"?, "kept"? }` | Another root asked for, with that state or the one kept under that name; `accepted`. |
| `"themes": [names]`, `"environment": members` | The window's themes; the application's environment overrides. |
| `"click"`, `"shiftClick"`, `"rightClick"`, `"down"`, `"move"`, `"up": [x, y]`, `"wheel": [x, y, notches]` | The pointer. |
| `"key": "Enter"`, `"Ctrl+C"` … | A key down: `Tab`, `Enter`, `Escape`, `Backspace`, `Home`, `End`, `Left`, `Right`, `Up`, `Down`, `F2` or one letter, with `Ctrl+` and then `Shift+` or not. |
| `"type": text` | Text typed (ASCII). |
| `"select": selection or null`, `"copy": text` | The selection set; the application's own copy, `copied`. |
| `"refuseClipboard": true` | The clipboard takes nothing from now on. |
| `"resize": [width, height]`, `"paint": true` | The area, as the window system resizes it; a frame that tells the size. |
| `"measure": { "text", "size", "family"?, "weight"? }` | The application's text width, appended to `widths`. |
| `"post": label`, `"loop": true`, `"free": true`, `"close": true` | Work posted that appends its label to `ran` (`posted`: accepted); the loop's turn; the application freed; the window closed. |
| `"onCommand": { "command", "root", "state", "set"? }` | From now on, when the window sends `command`, its handler asks for that root, then sets `set`. |
| `"addModules": bundle` | The bundle's code modules added to the application; `accepted`. |
| `"moduleCall": { "module", "function", "argument"? }` | A module's function called (no argument: `null`); `answered`, and `result` (`null` when not). |
| `"observe": name` | What there is now, kept under that name. |

## Observations

`{ name: observation }`. An observation holds: `root`, `state`, `editing`, `cursor` (`"ibeam"`, `"arrow"` or
`"other"`), `selection`, `size`, `minTrackSize` (`[0, 0]`: none); and, all so far, `commands` (each `"method
{params}"`), `from`, `changes` (the patches reported), `roots` (those reported shown), `resizes`, `ran`, `widths`,
`clipboard`, `closed`; `accepted`, `copied`, `posted`, `answered` and `result` of the last step that says; and, once `onCommand` has asked for
its root, `switched`: `{ accepted, rootInside` (the root inside the handler)`, stateInside` (the state there, after the
ask)`, leaving` (the commands told before the new root was shown)`, toldAfter` (the changes told since, as text) `}`.
Of a closed window only what it was told is observed. A driver may add members of its own.

## A case

```json
{ "name": "…", "fonts": [["mono", "fonts/JetBrainsMono-Regular.ttf"]], "steps": [ … ],
  "expect": { "observation": { "member": value, "state.name": "Bea" } },
  "deviations": { "native": { "why": "…", "expect": { "observation": { "member": value } } } } }
```

Each expected member is named by its dotted path in the observation and must equal what is there, whole: objects and
arrays member by member with no others, numbers within 1e-3, `commands` and `leaving` as `[method, params]`. A member
that is not there equals `null`.

A runtime that differs from the specification is named in the case's `deviations`, with `why`, and either `expect` (what
it does instead, member by member, over the specification's) or `fails` (text its driver's failure must hold: it cannot
do a step). No case is skipped: a deviation is checked as exactly as the rest, so one that is mended fails until its
entry goes.
