# Ooidget conformance suite

Headless tests for checking a runtime against the [Ooidget specification](https://ooidget.org/spec) without requiring a
drawing surface or pixel output. Each file in `tests/` is a JSON object `{ "section", "about", "cases": [ … ] }`, where
each case has a `name` and a `kind`:

| `kind` | Input | Expected output |
|---|---|---|
| `expr` | `src` (an expression or block), plus `s`, `ui`, and `env` (default `{}`) | `expect`: result as JSON, or `"error": true` when evaluation must fail (syntax error, sandbox violation, or budget exceeded) |
| `frame` | `frame` (a frame object), `parent` `[w, h]` | `expect`: `[x, y, w, h]` |
| `flex` | `layout` (a widget layout), `size` `[w, h]`, `items` (each `{ size: [w, h], basis?, flex?, min?, max?, align?, importance?, yield? }`) | `expect`: each item's `[x, y, w, h]` box relative to the container; optional `fade`: each item's retained share of its space (0 to 1) |
| `arrange` | `layout` (with `wrap` and `arrange`), `size` `[w, h]`, `items` (as in `flex`, plus `id`, `group`, `place`, and `prefer`) | `lines`: item IDs on each line in order; optional `expect`: item boxes in array order; optional `widths`: box widths by ID; optional `fade`, container `scale` (when nothing fits), `fits` (`false` when scrolling), `shown` (presentation by ID), and `placed` (selected placement candidate by ID). A case may also include root `orientation` and `held`: `{ lines }` by ID for an arrangement held during resize. |
| `fit` | `widget` (`size`, `minSize`, `maxSize`, `scaling`, `aspect`), `area` `[w, h]` | `expect`: `{ w, h, scale }`, the layout size in design units and display scale factor |
| `extensions` | `definitions` (name → `{ requires, enhances, features }`, matching the [registry](../registry/extensions.json)), `runtime` (name → supported version), `document` (`extensionsUsed`, `extensionsRequired`) | `expect`: `{ refused, missing, extensions }`, where each used extension has `{ supported, required, features }` (active features), following the specification's resolution algorithm |
| `motion` | `spec` (a motion definition: `duration`, `easing`, or `spring`), `steps`: list of `[timeMs, target]` | `expect`: after each step, `[value, stillMoving]`, with `value` rounded to 6 decimal places |
| `presence` | optional `spec` (a motion definition), `steps`: list of `[timeMs, shown]` | `expect`: after each step, `[presence, stillMoving]`, with `presence` rounded to 6 decimal places |
| `tokens` | `tokens`: DTCG token sets applied in order (later overrides earlier); `value` (any JSON) or `markup` (string) | `expect`: resolved value, or `null` if unresolved (object members and array items that fail to resolve are omitted); for `markup`, the string with each resolvable reference substituted |
| `value` | `tokens` (dotted name → value), `value` | `kindOf` (`"formula"`, `"reference"`, or `"value"`), `references` (unique token names read, in order), `expect` (evaluated number or color, or `null` if none) |
| `scene` | `components` (name → component document), `modules` (name → source), `root`, `size`, and `steps` (list of inputs) | After each step that specifies one: `expect` (subset of root state) or `ops` (subset of the draw list) |
| `drawlist` | `components`, `modules`, `styles`, `tokens`, and `root` (as in `scene`); `size` (host units), `zoom` (host units per design unit; default `1`, `0` = fit), `scale` (device pixels per host unit; default `1`), `state` (host state patch), `inputs` (scene steps) | `expect`: subset of the final frame's [draw list](https://ooidget.org/spec/draw-list) `{ spec, rect, zoom, ops, animating, skipped }`, with numeric tolerance 1e-4 |
| `paragraph` | `runs` (each `{ text, advances }`, where `advances` maps characters to widths and `"*"` is the default, with non-BMP characters assigning that advance to each UTF-16 code unit; or `{ text, box }` for an [inline box](https://ooidget.org/spec/layers#inline-boxes)), `width`, `options` (`breaking`, `align`, and breaking parameters; default `{}`) | `expect`: [paragraph](https://ooidget.org/spec/layers#paragraph-layout) lines, each `{ start, end, width, delta, hyphen }` (UTF-16 offsets across concatenated runs, natural line width, extra width per space, and whether the line breaks at a soft hyphen), with numeric tolerance 1e-4 |

## Selecting a profile

Run `node conformance/tools/profile.mjs Interactive` from the repository root. The command writes a JSON array of
nonempty suites to stdout. Each suite retains its `section`, `about`, and selected `cases`, plus the source `file`.
Use `Static`, `Interactive`, `Application`, `Full`, or `Embedded` with the capitalization shown.

[profiles.json](profiles.json) defines profile inheritance and the minimum profile for each file. A case's
`minimumProfile` overrides the file default. Include a case if its minimum is the selected profile or one of its
ancestors. For Embedded, also require `embedded: true`, which defaults to membership in the manifest's `embedded`
file list. Supply bounds and bundled fonts when preparing compiled fixtures. The separate application host draft
suite is outside these profiles.

## Scene and drawlist steps

A `scene` step can contain any of the following actions:
- `{ "frame": true }`
- `{ "modifiers": { shift, ctrl, alt } }` — modifier keys held from this step onward for pointer events
- `{ "down": [x, y] }`, `{ "move": [x, y] }`, `{ "up": [x, y] }`
- `{ "context": [x, y] }` — secondary click or long press
- `{ "wheel": [x, y, notches] }`
- `{ "key": { key, code, vk, shift, ctrl, alt, meta } }` (`vk` is the Windows virtual-key code)
- `{ "text": "…" }` — typed characters, delivered one UTF-16 code unit at a time
- `{ "apply": { … } }` — a state patch from the host

When multiple actions appear in the same step, they execute in the order listed above: modifiers, pointer events,
secondary press, wheel, key, text, and state patch.

A step may also declare expectations:
- `commands`: commands delivered to the host during the step.
- `commandStates`: one root state subset per command, in delivery order. Snapshot state on entry to each host
  callback, before running host code. A driver that cannot observe delivery time must report the case as unsupported.
- `selection`: root [text selection](https://ooidget.org/spec/layers#text-selection) after the step, matching
  `{ anchor, focus }` (each `{ path, layer, offset }`) as a subset, or `null` if none.
- `copied`: exact text last passed to the host's [copy](https://ooidget.org/spec/host#clipboard) hook during the step,
  or `""` if none.
- `menu`: open [context menu](https://ooidget.org/spec/layers#context-menu) after the step, matching
  `{ items, active }` as a subset—each item `{ label, shortcut, command, enabled }` or `{ separator: true }`, with
  `active` being the highlighted index or `-1`—or `null` if closed.
- `absent`: keys that must not exist in the root's state.

A `scene` or `drawlist` case may also specify `env`, the host [environment](https://ooidget.org/spec/expressions#the-environment)
(`platform`, `dark`, `windowFrame`).

### Font and host assumptions by test file

- `tests/editing.json`: multi-line text input cases; whenever results depend on font metrics, the case declares the
  character widths it assumes.
- `tests/selection.json`: text selection and context menus on selectable layers. These assume the reference core's
  fallback metrics when no font face is loaded: each character has width `0.5 * size` and line height is `1.35 * size`.
- `tests/copy.json`: copying table cells, using the same fallback metrics. Generated by `tools/copyref.py` (an
  independent model of the Copy specification)—add cases there rather than editing the JSON by hand.
- `tests/lines.json` and `tests/decorate.json`: use the same fallback metrics (font weights are not tested because the
  headless runner has no font faces).
- `tests/parts.json`: assumes a host that renders its own menus (receiving a part menu as the `$menu` command) and has
  no clipboard text. Runtimes that draw part menus themselves should run these cases in host-menu mode.
- `tests/children.json`: covers child layout motions, virtual lists, and overlay `shown` and `resized` events. Selecting
  a part menu item and host-initiated selection changes are not yet covered by the suite.

### Drawlist and paragraph details

A `drawlist` case uses a virtual clock starting at 0 ms and advancing by 16 ms before each frame: an initial frame, then
the optional `state` patch, then each input in `inputs` followed by a frame, and finally the frame whose draw list is
compared. Numbers are compared within 1e-4 (rather than 1e-9) to allow single-precision layout and rendering. Cases in
`tests/draw-list.json` check the draw list emitted to the renderer, not rasterized pixels—inline SVG markup and shaped
glyph runs are not compared.

A `paragraph` case (`tests/paragraph.json`) measures each code unit using the `advances` map in its run rather than a
font face, placing units sequentially by their advances (with soft hyphens taking zero width). Because results do not
depend on any font, every runtime that supports paragraph layout must match them within 1e-4. The paragraph cases in
`tests/draw-list.json` ("a paragraph: …") assume the fallback width of `0.5 * size` per unit. `tests/paragraph.json` is
generated by `python3 conformance/tools/plref.py`, an independent model of the Paragraph layout specification—add cases
there rather than editing the JSON directly.

### Matching rules

Subset matching succeeds when every key present in the expected object matches the corresponding value in the actual
object recursively, and arrays match element-by-element with identical lengths. Numbers are equal within 1e-9 unless a
case kind specifies a wider tolerance (such as 1e-4 for `drawlist` and `paragraph`).

### Authority and generation

Every test case is data whose expected output is derived from the [specification](https://ooidget.org/spec) (the Layout,
Motion, and Styles and Design Tokens chapters specify their algorithms in full). No implementation defines the expected
answers. `tests/layout-random.json` contains 1,000 randomized containers and 100 randomized fits to verify general
compliance with the layout algorithm, while `tests/layout-edges.json` covers edge cases omitted elsewhere. New cases
must be derived from the specification and checked against more than one runtime before merging; if a runtime disagrees,
check the specification rather than changing the expected output.

`tests/extensions.json` is generated by `tools/registry.mjs` from `registry/extensions.json`. It contains resolution
cases along with the fallback cases that runtimes without each registered extension must pass. Tests for an extension's
own behavior live alongside its definition (in this repo for `OOIDGET_` and `EXT_` extensions, and with the vendor for
others).

## Running the suite

- **Reference core (C++):** run `OOIDGET_CONFORMANCE=path/to/conformance ooidget_core_tests "[conformance]"` from a
  Release build. `OOIDGET_CONFORMANCE` points to this directory (containing `tests/`); if unset, the core looks for
  `ooidget-spec/conformance` next to its checkout. Missing cases skip with a message, or fail if configured with
  `-DOOIDGET_CONFORMANCE_REQUIRED=ON` (as in CI). The core also runs the suite compiled to WebAssembly.
- **Native host ([Ooidget/ooidget-native](https://github.com/Ooidget/ooidget-native)):** reads `OOIDGET_CONFORMANCE` the
  same way for its motion tests (defaults to `../ooidget-spec/conformance`, skips if missing) and GPU frame tests (no
  default, skips unless set).
- **Web runtime ([Ooidget/ooidget-web](https://github.com/Ooidget/ooidget-web)):** runs the core compiled to WebAssembly
  via `node --test tests/conformance.test.mjs`. Instead of `OOIDGET_CONFORMANCE`, it reads `OOIDGET_SPEC` pointing to
  the `ooidget-spec` root directory (default `../ooidget-spec`).

Runtimes report each case as passed, failed (showing actual vs. expected output), or unsupported (for features outside
their profile). The suite is MIT-licensed so any implementation can run it.

See [`app/README.md`](app/README.md) for the application host test cases, which platform runtimes run through their own
drivers.
