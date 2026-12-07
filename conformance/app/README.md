# Application host test cases

Headless test cases for checking a platform runtime against the
[application host interface](https://ooidget.org/spec/app-host). Each case scripts a sequence of application calls and
user inputs on a window and asserts the observed results. Because the application host chapter is still a draft, these
cases are not yet part of any conformance profile.

| File | Description |
|---|---|
| `cases.json` | Test definitions in `{ "section", "about", "cases": [ … ] }` format. |
| `bundle.json` | Shared component bundle used by all cases. |
| `fonts/` | Font file for the text-width test (a subset of JetBrains Mono, [OFL](fonts/JetBrainsMono-OFL.txt)). |
| `run.mjs` | Test runner and comparator. |

## Running the cases

Each runtime supplies a **driver**: an executable that takes a script file path, runs the steps, prints the observed
results as JSON to stdout, and exits 0 (or writes the failure reason to stderr and exits non-zero if a step cannot run).

```sh
node conformance/app/run.mjs <runtime> <driver command...>
```

- **native:** `ooidget-native`'s `ooidget_app_drive` (`app/tests/Drive.cpp`). Its CTest `ooidget_app_case_tests` runs
  `node conformance/app/run.mjs native <build>/ooidget_app_drive`.
- **web:** `ooidget-web`'s `tests/app-drive.mjs`. Run `node --test tests/app-cases.test.mjs` there, which calls
  `runCase(runtime, case, drive)` using an in-process driver function.

## Script format

`run.mjs` generates a script file `{ "fonts": [[family, file]], "bundle": file, "steps": [ … ] }` from each case. Every
step is a single-key object. Coordinates and sizes are in design units. Drivers use an isolated in-memory clipboard
rather than the system clipboard.

| Step | Action |
|---|---|
| `"open": { "root", "width", "height", "state"? }` | Open a headless window, replacing any previous window. |
| `"draw": null` | Render a frame. Native headless windows compute layout only when drawn, so cases draw before sending pointer input. |
| `"set": patch`, `"trySet": patch` | Apply a state patch. `set` aborts the script if rejected; `trySet` records the boolean result in `accepted`. |
| `"call": { "method", "arguments"? }` | Invoke a method on the root component; records `accepted`. |
| `"keep": name` | Snapshot the current window state under `name`. |
| `"root": { "root", "state"?, "kept"? }` | Switch to a different root component with the given `state` or a previously kept snapshot; records `accepted`. |
| `"themes": [names]`, `"environment": members` | Set the window's active themes or override application environment fields. |
| `"click"`, `"shiftClick"`, `"rightClick"`, `"down"`, `"move"`, `"up": [x, y]`, `"wheel": [x, y, notches]` | Send pointer input. |
| `"key": "Enter"`, `"Ctrl+C"` … | Send a key-down event: `Tab`, `Enter`, `Escape`, `Backspace`, `Home`, `End`, `Left`, `Right`, `Up`, `Down`, `F2`, or a single letter, optionally prefixed with `Ctrl+` and/or `Shift+`. |
| `"type": text` | Type ASCII text. |
| `"select": selection or null`, `"copy": text` | Set text selection, or copy `text` via the application API (records `copied`). |
| `"refuseClipboard": true` | Configure the mock clipboard to reject all subsequent writes. |
| `"resize": [width, height]`, `"paint": true` | Resize the window area as the window system would, or trigger a paint pass that reports the current size. |
| `"measure": { "text", "size", "family"?, "weight"? }` | Measure text width via the application API and append the result to `widths`. |
| `"post": label`, `"loop": true`, `"free": true`, `"close": true` | Post work that appends `label` to `ran` (records `posted`); run one event-loop turn; free the application; close the window. |
| `"onCommand": { "command", "root", "state", "set"? }` | Register a handler that, upon receiving `command`, switches to `root` with `state` and then applies `set`. |
| `"addModules": bundle` | Load the code modules from `bundle` into the application; records `accepted`. |
| `"moduleCall": { "module", "function", "argument"? }` | Call an exported module function (passing `null` if no argument is given); records `answered` and `result` (`null` if unanswered). |
| `"observe": name` | Record a snapshot of the current observable state under `name`. |

## Observations

The driver outputs a JSON object mapping each observation name to a snapshot. Each snapshot contains:
- Current window state: `root`, `state`, `editing`, `cursor` (`"ibeam"`, `"arrow"`, or `"other"`), `selection`, `size`,
  and `minTrackSize` (`[0, 0]` if none).
- Cumulative logs recorded so far: `commands` (each formatted as `"method {params}"`), `from`, `changes` (reported state
  patches), `roots` (roots reported as shown), `resizes`, `ran`, `widths`, `clipboard`, and `closed`.
- Last step results: `accepted`, `copied`, `posted`, `answered`, and `result` from the most recent step that produces
  each field.
- `switched` (populated after an `onCommand` handler requests a root switch): `{ accepted, rootInside, stateInside,
  leaving, toldAfter }`, capturing whether the switch was accepted, the root and state seen inside the handler after
  requesting the switch, commands emitted before the new root was shown, and state changes reported afterward (as text).

Once a window is closed, only the events already delivered to it are observed. Drivers may include extra fields of their
own.

## Case format

```json
{ "name": "…", "fonts": [["mono", "fonts/JetBrainsMono-Regular.ttf"]], "steps": [ … ],
  "expect": { "observation": { "member": value, "state.name": "Bea" } },
  "deviations": { "native": { "why": "…", "expect": { "observation": { "member": value } } } } }
```

Expected fields are addressed by dotted path inside an observation and must match exactly: objects and arrays must have
identical keys and elements with no extras, numbers must match within 1e-3, and `commands` and `leaving` are compared as
`[method, params]` pairs. Missing fields compare equal to `null`.

Known runtime deviations from the specification are recorded under `deviations` with a `why` explanation and either an
`expect` override (per-field overrides on top of the spec expectation) or a `fails` substring (text that must appear in
the driver's error output when a step is unsupported). No cases are skipped: deviations are asserted strictly, so once a
runtime bug is fixed, the test fails until its deviation entry is removed.
