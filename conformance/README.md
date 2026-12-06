# Ooidget conformance suite

Tests a runtime against the [specification](https://ooidget.org/spec), headless: no drawing surface, no pixels.
Each file in `tests/` is a JSON object `{ "section", "about", "cases": [ … ] }`; each case has a `name` and a `kind`:

| `kind` | Given | Expected |
|---|---|---|
| `expr` | `src` (an expression or a block), and `s`, `ui`, `env` (default `{}`) | `expect`: the value as JSON; or `"error": true` when evaluation must fail (syntax, the sandbox, the budget) |
| `frame` | `frame` (a frame object), `parent` `[w, h]` | `expect`: `[x, y, w, h]` |
| `flex` | `layout` (a widget's layout), `size` `[w, h]`, `items` (each `{ size: [w, h], basis?, flex?, min?, max?, align?, importance?, yield? }`) | `expect`: each item's box `[x, y, w, h]` as drawn, relative to the container; `fade` (when given): each item's share of its room, 0 to 1 |
| `arrange` | `layout` (with `wrap` and `arrange`), `size` `[w, h]`, `items` (as for `flex`, each with an `id`, and `group`, `place`, `prefer`) | `lines`: each line's item ids, in order; `expect` (when given): each item's box, in array order; `widths` (when given): boxes' widths by id; `fade`, `scale` (the container's, when nothing fits) and `fits` (false: it scrolls), when given; `shown`: each item's presentation by id; `placed`: each item's placement candidate by id. A case may give `orientation`, the root's, as the host would, and `held`: `{ lines }` by ids, the arrangement shown while the host resizes |
| `fit` | `widget` (its `size`, `minSize`, `maxSize`, `scaling`, `aspect`), `area` `[w, h]` | `expect`: `{ w, h, scale }`, the layout size in design units and the factor it is shown at |
| `extensions` | `definitions` (name → `{ requires, enhances, features }`, as the [registry](../registry/extensions.json) gives them), `runtime` (name → the version it provides), `document` (`extensionsUsed`, `extensionsRequired`) | `expect`: `{ refused, missing, extensions }`, each used extension `{ supported, required, features }` (its active features), as the spec's resolution steps give |
| `motion` | `spec` (a motion: `duration`, `easing` or `spring`), `steps`: each `[time in ms, target]` | `expect`: after each step, `[value, still moving]`, the value rounded to 6 decimals |
| `presence` | `spec` (a motion, when given), `steps`: each `[time in ms, shown]` | `expect`: after each step, `[presence, still moving]`, the presence rounded to 6 decimals |
| `tokens` | `tokens`: token sets in the DTCG format, the later over the earlier; `value` (any JSON) or `markup` (text) | `expect`: the value with its references resolved, `null` when it resolves to nothing (a member or list item that resolves to nothing is left out); or the markup with each reference that resolves replaced |
| `value` | `tokens` (dotted name → value), `value` | `kindOf` (`"formula"`, `"reference"` or `"value"`), `references` (the token names it reads, in order, each once), `expect` (a formula's number or colour, `null` when it has none) |
| `scene` | `components` (name → component file), `modules` (name → source), `root`, `size`; then `steps`, a list of inputs | after each step that has one, `expect` (the root's state, as a subset) or `ops` (the draw list, as a subset) |
| `drawlist` | `components`, `modules`, `styles`, `tokens` and `root` as for `scene`; `size` (the area, in host units), `zoom` (host units per design unit, default `1`; `0`: fitted), `scale` (device pixels per host unit, default `1`), `state` (a state patch from the host), `inputs` (a list of scene steps) | `expect`: the [draw list](https://ooidget.org/spec/draw-list) `{ spec, rect, zoom, ops, animating, skipped }` of the last frame, as a subset, numbers within 1e-4 |
| `paragraph` | `runs` (each `{ text, advances }`: `advances` maps a character to its advance, `"*"` any other; a character outside the BMP gives each of its two units that advance; or `{ text, box }`: an [inline box](https://ooidget.org/spec/layers#inline-boxes) of that width), `width`, `options` (`breaking`, `align`, and any of the breaking's parameters; default `{}`) | `expect`: the [paragraph](https://ooidget.org/spec/layers#paragraph-layout)'s lines, each `{ start, end, width, delta, hyphen }` (UTF-16 positions in the runs' texts, one after another; its natural width; what each space grows by; whether it ends at a soft hyphen), numbers within 1e-4 |

A step of a `scene` is one of: `{ "frame": true }`; `{ "modifiers": { shift, ctrl, alt } }` (the modifier keys held
from then on, as a pointer event finds them); `{ "down": [x, y] }`, `{ "move": [x, y] }`, `{ "up": [x, y] }`;
`{ "context": [x, y] }` (a secondary press: a right-click, a long press); `{ "wheel": [x, y, notches] }`;
`{ "key": { key, code, vk, shift, ctrl, alt, meta } }` (`vk` the Windows virtual-key code); `{ "text": "…" }`
(characters typed, each UTF-16 code unit in turn, as a keyboard's text input arrives); `{ "apply": { … } }` (a state
patch from the host). A step may combine them, in that order: the modifiers, pointer events, the secondary press, the
wheel, the key, the text, the patch. A step may also expect `commands`: the commands the host received from it;
`selection`: the root's [text selection](https://ooidget.org/spec/layers#text-selection) after it, `{ anchor, focus }`
(each `{ path, layer, offset }`) as a subset, or `null` for none; `copied`: the text the host's
[copy](https://ooidget.org/spec/host#clipboard) hook was last given during the step, exactly, `""` when it was given
none; `menu`: the [context menu](https://ooidget.org/spec/layers#context-menu) open after it, `{ items, active }` as a
subset - each item `{ label, shortcut, command, enabled }` or `{ separator: true }`, `active` the highlighted item's
index or `-1` -, or `null` when none is open; and `absent`: names the root's state must not have. A `scene` or
`drawlist` case may give `env`, the host's [environment](https://ooidget.org/spec/expressions#the-environment)
(`platform`, `dark`, `windowFrame`). The cases in
`tests/editing.json` type into multi-line inputs; where an answer would depend on the face's widths, the case says
which widths it assumes. Those in `tests/selection.json` select text in selectable layers and use the context menu
over it; they assume the widths a runtime with no face of the layers' family measures in the reference core: every
unit half the size wide, lines 1.35 sizes apart. Those in `tests/copy.json`, which copy tables' cells, assume the
same; they are written by `tools/copyref.py`, a model of the Copy prose independent of any runtime, as
`tools/plref.py` is of paragraphs: a case is added there, never to the file by hand. The cases in `tests/lines.json` and `tests/decorate.json` assume the
same widths (no case measures a weight: the runner has no face to tell one by). The scenes in `tests/parts.json` assume a runtime whose host shows its own menus, which receives a part's
menu as the command `$menu`, and no clipboard text; a runtime that draws part menus itself runs them as such a host.
`tests/children.json` holds motions in children's places, virtual lists and an overlay's `shown` and `resized`. No step yet chooses a part menu's item or
sets a selection as a host does, so the suite does not test them.

A `drawlist` case is run on a clock that starts at 0 and moves 16 ms before each frame: a frame; then `state`, when
given; then each input followed by a frame; then the frame whose draw list is compared. Its numbers are compared within
1e-4, not 1e-9, because a runtime may lay out and draw in single precision. Its cases, in `tests/draw-list.json`,
check the core's output to a renderer, not pixels: an SVG op's markup and the glyphs a renderer shapes are not
compared.

A `paragraph` case, in `tests/paragraph.json`, measures each unit by its run's `advances` instead of a face, the units
placed one after another by their advances, a soft hyphen with none: its answer depends on no face, and every runtime
that lays out paragraphs is held to it exactly. Its numbers are compared within 1e-4, as a draw list's are. The
draw-list cases of paragraphs (`tests/draw-list.json`, "a paragraph: …") assume what a runtime with no face of the
layer's family measures in the reference core: every unit half the size wide. `tests/paragraph.json` is written by
`tools/plref.py` (`python3 conformance/tools/plref.py`), a model of the Paragraph layout prose independent of any
runtime that works its answers: a case is added there, never to the file by hand.

Subsets: an expected object matches when every member it names is equal in the actual one (recursively; arrays
element by element, of the same length). Numbers are equal within 1e-9.

Every case is data. Its answer is what the [specification](https://ooidget.org/spec)'s prose gives (the Layout,
Motion and Styles and design tokens chapters state their steps in full); no implementation defines it. The cases in
`tests/layout-random.json` are a thousand random containers and a hundred random fits, so that a runtime that follows
the layout steps is held to them everywhere, not only at the cases written by hand; those in `tests/layout-edges.json`
cover features that the other files leave out. A new case is added with its answer worked from the prose, and checked
against more than one runtime before it is merged: a runtime that disagrees is a question for the prose, not a new
answer.

The cases in `tests/extensions.json` are written by `tools/registry.mjs` from `registry/extensions.json`: the
resolution cases, and for every registered extension the cases a runtime without it must pass. An extension's own
cases, in this format, are kept with its definition: here for `OOIDGET_` and `EXT_` extensions, by their vendor for
the others.

## Running it

- The reference core (C++): its test executable, `OOIDGET_CONFORMANCE=path/to/conformance ooidget_core_tests "[conformance]"`,
  from a Release build of the core. `OOIDGET_CONFORMANCE` is the suite's folder (the one holding `tests/`); unset, the
  core looks for `ooidget-spec/conformance` beside its own checkout. A missing suite skips the case with a message, or
  fails it when the core is configured with `-DOOIDGET_CONFORMANCE_REQUIRED=ON` (CI does). The core also runs the cases
  compiled to WebAssembly.
- The native host, [Ooidget/ooidget-native](https://github.com/Ooidget/ooidget-native), reads `OOIDGET_CONFORMANCE`
  the same way, in the tests that use the suite: the motion cases (default: `ooidget-spec/conformance` beside its
  checkout; skipped when absent) and the GPU frame cases (no default: skipped unless the variable is set).
- The web runtime, [Ooidget/ooidget-web](https://github.com/Ooidget/ooidget-web), runs the same core compiled to
  WebAssembly (`node --test tests/conformance.test.mjs`). It does not read `OOIDGET_CONFORMANCE`: it takes the spec
  checkout's folder (not the `conformance` folder) from `OOIDGET_SPEC`, default `ooidget-spec` beside its own checkout.

A runtime reports each case passed, failed (with what it got) or not supported (a `kind` or feature outside its
profile). The suite and its cases are MIT licensed, so any implementation may run it.

[`app/`](app/README.md) holds the cases of the application host interface, which each platform runtime runs through a
driver of its own.
