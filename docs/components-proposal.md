# Proposal: parts, standard interactions, focus requests and overlays

Status: **historical.** A design note kept for the record of why the specification is the way it is. It is not normative and may disagree with the published specification (https://ooidget.org/spec, source in the ooidget-website repository, `routes/spec/`) and with the code: where they differ, the specification and the code hold. Repository names below are those of the time; ARCHITECTURE.md at the root of this repository gives today's.

Status: proposal, not normative. No conformance test covers any item below; each item lists the tests it would need.

This proposal is written against the Editor's Draft 0.1 (27 October 2026) pages [index](/spec), [document](/spec/document),
[layers](/spec/layers), [children](/spec/children), [interaction](/spec/interaction), [input](/spec/input),
[interface](/spec/interface), [styles-tokens](/spec/styles-tokens), [conformance](/spec/conformance),
[extensions](/spec/extensions), [embedded](/spec/embedded), [host](/spec/host), [processing](/spec/processing)
and [changes](/spec/changes). It uses their terms: *widget*, *interaction*,
*shared interaction*, *state patch*, *view*, *instance path*, *token set*. It does not repeat what they define.

## Already in the spec

| Topic | Where | Note |
|---|---|---|
| Profiles, and what an unknown feature falls back to | [conformance](/spec/conformance#profiles), [extensions](/spec/extensions#fallbacks) | Interactive requires interactions, which are ECMAScript. A script-free Interactive profile would conflict with [Embedded](/spec/embedded), which compiles scripts to bytecode or native code. Not proposed. |
| Declaring extensions | `extensionsUsed`, `extensionsRequired` ([extensions](/spec/extensions#extensions)) | |
| Shared interactions, `{ "use": name }`, arrays of interactions, `constrain` | [interaction](/spec/interaction#shared-interactions) | The member is `interaction`; `behaviour` is its earlier name. |
| `focusable`, Tab and Shift+Tab in tree order, focus leaving a widget | [input](/spec/input#focus) | |
| Enter and Space on a focusable instance: `click` | [input](/spec/input#input-model) | |
| `ui.focused`, `ui.focusVisible` (as `:focus-visible`) | [expressions](/spec/expressions#the-pointer-state) | The keyboard-only focus signal is specified. |
| Roles, names, values, the WCAG 2.2 audit with 24 design unit targets, 44 unit touch hit areas | [input](/spec/input#accessibility), [interface](/spec/interface#accessibility-audit) | |
| Tokens, themes as token sets, `env.themes`, `env.tokens`, `env.dark` | [styles-tokens](/spec/styles-tokens#themes) | Density is a token group by convention; `env.density` already means device pixels. Not proposed. |
| Capability queries | `env.hover`, `env.rotary`, `pointerType` ([expressions](/spec/expressions#the-environment)) | `env.script`, `env.text` and `env.pointer` are not needed: a script engine is a profile matter, text input belongs to Application, and `pointerType` tells the rest. |
| Native code of equal result in place of script | [embedded](/spec/embedded#compiled-bundles) step 3, [extensions](/spec/extensions#extension-modules) | |
| Binary assets in bundles | `assets` as `data:` URLs, `fonts` ([document](/spec/document#bundles)) | See item 7. |
| Tests a component carries | [interface](/spec/interface#tests) | Used below for "tests needed". |

## 1. Inheritance: `extends` and named parts

Status: proposal.

Why: the spec says a component is referred to by name and never copied, but a variant that differs from another by a
layer or a state default can only be a full copy. `use` layers and children compose by containment, not by
specialisation.

Where: Core. A row `extends` in the [widget object](/spec/document#the-widget-object), a common layer property `name` in
[layers](/spec/layers#common-properties), and one step in [Producing a frame](/spec/processing#producing-a-frame)
before the instance tree is built. It is also part of step 1 of the [Embedded compiler](/spec/embedded#compiled-bundles),
so a device carries only resolved components. Not an extension: an extension would need `extensionsRequired`, and an
older runtime would refuse a file it could mostly draw. A producer may write the resolved form, which every runtime
reads.

Rules:

- `extends` is a [name](/spec/document#names-and-namespaces) of one parent. A cycle, or a parent that does not resolve,
  means the component is not instantiated; as with any unresolved name, the referring child or layer is skipped and the
  runtime reports it to the host as a diagnostic.
- `state` and `regions` merge member by member, the child winning. A layer whose `name` equals a parent layer's replaces it
  in the parent's position; other layers are added on top. A layer without `name` is never replaced.
- `interaction`: an array in the parent comes first, then the child's; an entry with the same `use` replaces it in its
  place. A single interaction in the child replaces the parent's. Every other member is the child's, else the parent's.

Tests needed: state merge; layer replaced in place; layer added on top; chain of three; cycle; missing parent; two
equal `use` entries in an array; and a rendering test showing that a document and its resolved form draw the same pixels.

Finding: implemented as `extends` in the C++ resolver with these rules plus a `settings` member the spec does not
have (`ooidget-native/ComponentResolve.h`, read). The web runtime has no resolver of its own; it takes a bundle
already resolved (inferred: no `extends` in the web runtime's source).

## 2. Standard interactions

Status: proposal.

Why: the spec defines events but no control built on them. Without a common definition, every project writes press,
focus and list keys again, and two runtimes may differ in small ways. Standard ones can also be compiled natively on a
small device.

Where: not a new member. A standard package, named `@ooidget/std` as in [document](/spec/document#names-and-namespaces),
holds shared interactions (`pressable.interaction.js`, ...), and a new spec page, *Standard interactions*, defines each
as numbered steps. Controls compose them with the existing array form:

```json
"interaction": [{ "use": "@ooidget/std/focusable" }, { "use": "@ooidget/std/pressable" }]
```

A runtime MAY provide one natively, and then MUST produce the result of its source, as for an
[extension module](/spec/extensions#extension-modules).

Two additions to [composing interactions](/spec/interaction#composing-interactions) are needed:

- **`provides`.** An interaction module MAY export `provides`, an object of widget members it needs (`{ "focusable":
  true }`). They are merged under the widget's own members. Why: `focusable` is a widget member, and a shared interaction
  is only a function of settings, so every user would repeat it.
- **Derived events.** A handler of a composed interaction MAY raise `activate` or `cancel` by calling the handler of that
  name on the composed handler object (`this.activate?.(s, ui)`). Every interaction in the array, and the widget's own,
  hears it, and their patches merge as for any event. Why: `pressable` and `focusable` should not know what a control
  does; the control (or a later entry) answers `activate`. `activate` also names what Enter, Space and a click have in
  common, which input.md today states as a fallback to `click`.

The set that exists and would be specified:

| Name | Takes | Raises | Settings |
|---|---|---|---|
| `pressable` | a click, or a release | `activate` on release inside, `cancel` on release off the instance | none |
| `focusable` | Enter, Space | `activate`; provides `focusable` | none |
| `selectable` | arrows (`axis`), Home, End, typing a label's start | `activate (s, ui, item, index)` on Enter and Space; provides `focusable` | `items`, `current`, `label`, `selected`, `skip`, `wrap`, `axis`, `searchMs` |
| `popup` | `shown`, Escape | `cancel` on Escape; takes the focus when shown ([item 3](#3-focus-requests)); provides `focusable` | none |

None acts while the view's `disabled` is true. A release within 2 design units of its press, but off the instance,
raises nothing. Typing searches letters and digits only. Not proposed: `draggable`, `adjustable` and text editing. The
spec's `drag`, `wheel` and `snap` examples already show those as plain shared interactions, and text input belongs to
the Application profile.

Tests needed, using [test steps](/spec/interface#tests): for each interaction, the steps it names and the `expect` and
`commands` after them; `disabled`; the 2 unit rule; typing a label with a repeat letter; `provides` merged under a
widget that sets the same member; order of patches when `activate` is raised by two entries; and the same document
run through a native implementation and the source.

Findings: the implementation calls the list `behaviours` and resolves it into one `interaction` at load
(`ComponentResolve.h`, read); the spec's array form of `interaction` is the same idea and already composes in order,
so `behaviours` should be written as `interaction`. The C++ runtime also reads the array form with `constrain`
(`OoidgetHost.cpp` `behaviourSource`, read). The web runtime reads a single `{ use }` object only
(the web runtime's source, read); that its arrays are composed elsewhere is inferred from a comment in `OoidgetHost.cpp`.
The units read the pointer position as `ui.px` and `ui.py`; the spec names these `ui.x` and `ui.y` (read, web).

## 3. Focus requests

Status: proposal.

Why: the spec moves focus by press and by Tab only. A menu, popup or dialog that appears must take focus, and give it
back when it goes.

Where: [Interaction](/spec/interaction#commands). A state patch MAY carry `$focus`, which the runtime removes before it
applies the rest, as it does `$cmd`. The value is `true` (the instance whose handler returned), a string (the
[instance path](/spec/children#instance-paths) of an instance under it, relative to it) or `false` (back to the
instance that had focus before the request). When the instance that took focus goes away while focus is still inside it,
focus returns to where it was. A runtime embedded in a host moves the host's focus with it, as
[Focus](/spec/input#focus) does when focus leaves.

Tests needed: `true`, a path, `false`; return when the owner is removed by `when`; a request for an instance not
shown (ignored); two requests in a row, unwound in reverse; a patch with `$focus` and `$cmd`. The test steps cannot
observe focus today: a step member `focused`, the expected instance path, is needed.

Finding: both runtimes implement it with these rules (`OoidgetHost.cpp` `requestFocus`, `settleFocus`; the web runtime's source
`settleFocus`, read). The spec does not have it.

## 4. Key delivery until handled

Status: proposal.

Why: [Handling an event](/spec/processing#handling-an-event) calls the first handler found. A list row that handles
only the arrows then swallows every other key, and an enclosing control never sees its shortcut.

Where: step 2 of that algorithm, for `key` only: if the handler returns no patch and no command, the event continues to
the parent's handler. Pointer events keep today's rule, because changing it would change the meaning of existing
documents.

Tests needed: leaf returns nothing and parent's handler runs; leaf returns a patch and parent's does not; a command
stops it; a leaf without a handler.

Finding: both runtimes already bubble this way (`OoidgetHost.cpp` `key`, the web runtime's source `onKey`, read),
contrary to the processing page. They also pass the key as a name string with `ctrl` and `alt` in `ui`, where
[interaction](/spec/interaction#events) gives `key(s, k)` with `k` an object `{ key, code, shift, ctrl, alt, meta }`.

## 5. Overlays

Status: proposal.

Why: menus, dialogs and tooltips must draw over everything and take the pointer first, and close on a press outside.
`zIndex` orders siblings only. The `OOIDGET_app` extension lists menus, but has no page, and the mechanism is needed
below Application too.

Where: Core, three members on the [child entry](/spec/children#the-child-entry) and one event:

- `overlay`: `true`: drawn after every other instance of the root and hit first. Its room in a layout is unchanged.
- `dismiss`: what a press outside it does: a string names a member of the parent's view that is set to `null`; an object is
  applied as a state patch of the parent, which may carry a command.
- `shown(s, ui)`: a handler called once when the overlay comes into being, in that frame, and again each time it comes
  back after `when` was false.
- `$dismiss`: a patch member, next to `$focus`, that does what `dismiss` says.

Tests needed: press outside runs a string `dismiss` and an object `dismiss`; a press inside does not; `shown` once per
appearance and again after `when` toggles; an overlay is hit before a later sibling; `$dismiss` from a handler; with
item 3, `popup` takes focus on `shown` and returns it.

Finding: implemented in both runtimes (`OoidgetHost.cpp` `dismiss`, `settleFocus`; the web runtime's source, read).
In both, Tab with focus inside an overlay is offered to the overlay first, and `popup` answers it with `cancel`; this is not
what [Focus](/spec/input#focus) says Tab does. Open question 3.

## 6. Theme part overrides

Status: proposal.

Why: a theme that is only token sets leaves a component to branch on `env.tokens` for any difference of structure,
so the component must know every look in advance. Replacing named parts lets a theme change a layer the component
names, with the component unchanged.

Where: the extension `OOIDGET_parts`, stored in `extensions.OOIDGET_parts` of the
[theme object](/spec/styles-tokens#themes) (the object it extends, as [extensions](/spec/extensions#extensions) require):

```json
{ "name": "compact", "selectedTokenSets": { "base": "enabled" },
  "extensions": { "OOIDGET_parts": { "switch": { "layers": [{ "name": "face", "shape": "rect", "radius": 2,
      "effects": [{ "type": "fill", "color": "{color.face}" }] }] } } } }
```

Why an extension: a theme is DTCG tooling data, not part of the component model, and the fallback is acceptable: a runtime
without it draws the token-only look. So it need not be in `extensionsRequired`. It depends on item 1 (named layers).

Rules:

- Layers are replaced by `name`, in place, as in item 1. Active themes apply in the order of the token sets; a later
  one wins. When the active themes change, the runtime resolves again and redraws, as it already does for tokens.
- An override MAY change layers, tokens and sizes. It MUST NOT add or remove an interaction, change `role`, or remove a
  layer that a `regions` entry or `region` layer needs. A runtime ignores such a member and reports it.
- An Embedded compiler resolves the one theme the device uses.

Tests needed: a layer replaced under a theme; two themes in order; theme off restores the layer; unknown component or
part ignored; a forbidden member ignored and reported; reference images per theme; a runtime without the extension
draws the token-only look.

Finding: not implemented. The implementation reaches different looks with separate component sets that share token
names, selected by the host; neither `$themes`, `env.themes` nor `env.tokens` appear in `TokenResolve.h`,
the web runtime's source or `OoidgetHost.cpp` (searched, inferred).

## 7. Binary assets in bundles: a question

Status: proposal, undecided.

Today a [bundle](/spec/document#bundles) carries `assets` as `data:` URLs, which cost a third more than the bytes, and
the whole object is parsed before anything draws. Pictures are files fetched by URL, and
[fonts](/spec/document#fonts) are assets. An option is a packed form of a bundle: a ZIP archive
[ISO/IEC 21320-1] holding `bundle.json` and the files by name, with its own media type, in which an entry of `assets`
names a member. Packing and unpacking would be lossless, as for a project folder.

Recommendation: do not specify yet. Data URLs conform, an Embedded compiler decodes either, and no case has been
measured. If one is, the form carries no new asset semantics.

Tests it would need: pack and unpack without loss; an asset resolves to the same bytes as its `data:` URL; names with
folders; a duplicate name is an error; a missing member draws nothing, as a missing asset does.

## 8. Modifier and button state, select on edit

Three small additions, each already needed by a shell that takes its own pointer:

- `ui.ctrl`: true while Control (Command on macOS) is held, next to `ui.alt` and `ui.shift`, in every handler and
  expression that reads `ui`. A drag can then leave a grid while it is held.
- `ui.button`: which button began the press: 0 primary, 1 middle, 2 secondary. A handler can pan on the middle button
  and act on the primary one.
- `input.selectAll`: on an `input` layer, true selects the whole text when an edit begins, and a click in it does not
  place a caret. A number field can then be replaced by typing at once.

None changes what an existing document does.

## 9. `tooltipBeside`

A number expression on a component, next to `tooltip`. When present and not negative, the tooltip is placed that many
units past the component's right edge, vertically centred on it, in place of under it. It lets a control in a narrow
strip keep its tip clear of a neighbouring panel it would otherwise cover.

```json
{ "tooltip": "s.tip", "tooltipBeside": "s.past" }
```

An expression that does not evaluate to a number leaves the tooltip under the component, as if the property were absent.

## Where the implementations differ from the spec

Basis: *read* means the file was read; *inferred* means a search found nothing, or the file was not read. Paths are in
`ooidget-native` (C++) and `ooidget-web` (web).

| Topic | Spec | C++ | Web | Basis |
|---|---|---|---|---|
| Composing interactions | `interaction` array | array with `constrain`, and a `behaviours` list resolved by `ComponentResolve.h` | one `{ use }` object | read |
| `key` arguments | `key(s, k)`, `k` an object with `meta` | `key(s, name, ui)`; `ctrl`, `alt` in `ui`; no `meta` (`OoidgetHost.cpp` `offerKey`) | same (the web runtime's source `offerKey`) | read |
| Key delivery | first handler found | on until a patch or command | same | read |
| Tab | moves focus; leaving the widget at its ends | offered to the focused instance and its parents first; wraps (`moveFocus`) | same; wraps | read |
| Enter and Space on a focusable instance | `click` when no `key` handler | no `click` is called; a field begins editing | same | read for the key path, inferred overall |
| `focusable` on a child entry | only on the widget | read (`focusables`) | read | read |
| Pointer position | `ui.x`, `ui.y` | `ui.px`, `ui.py` used by units | `ui.px`, `ui.py` set | read (web), inferred (C++) |
| Handlers `dblclick`, `rotate`, `focus`, `blur` | defined | no match | no match | inferred |
| `context` | defined | called | called | read |
| 44 unit touch hit area | SHOULD | no match | no match | inferred |
| WCAG audit | SHOULD be offered | none found; one component set's own test checks 24 units | none found | inferred |
| `$themes`, `env.themes`, `env.tokens` | defined | no match | no match | inferred |
| Members the spec lacks | | `overlay`, `dismiss`, `provides`, `keys`, `wheelScroll`, `virtual`, `$focus`, `$dismiss`, `shown`, `ui.item`, per-session focus save and restore | the same, except the last (not searched) | read |
| `ui.focusVisible` | defined | matches: a press clears it, Tab or a handled key sets it | matches | read |

The members listed in the last two rows but not in items 3 to 5 (`keys`, `wheelScroll`, `virtual`) are not proposed
here.

## Open questions

1. Is naming layers enough, or must a child place a layer relative to a parent's?
2. Should the child's `interaction` array always follow the parent's, or should the child be able to drop an entry?
3. Should Tab inside an overlay close it and continue from where focus was, or move within it? The spec says Tab moves
   focus; menus conventionally close.
4. What is the mapping for a device with fixed controls only, such as an encoder and buttons, and no pointer? Input
   maps rotary input to `rotate` on the focused instance, but nothing says what is focused at start.
5. How small can a device be? [Embedded](/spec/embedded) sets 256 KiB of RAM and 1 MiB of flash; no runtime has run the
   standard interactions on one.

The list of standard components, such as a button or a tree, stays out of the spec; a shared library can define them
above it.
