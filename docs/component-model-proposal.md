# Proposal: a component model for reusable, extensible components

Status: **historical.** A design note kept for the record of why the specification is the way it is. It is not normative and may disagree with the published specification (https://ooidget.org/spec, source in the ooidget-website repository, `routes/spec/`) and with the code: where they differ, the specification and the code hold. Repository names below are those of the time; ARCHITECTURE.md at the root of this repository gives today's.

Status: proposal, not normative. Written 2026-11-28 against the Editor's Draft 0.1. It builds on [components-proposal.md](components-proposal.md) (items 1 `extends` and 6 theme part overrides)
and supersedes them where they differ.

## Goal

Components you define once and run unchanged on Windows, macOS, Linux, the web and later iOS, Android and devices; that
**compose** (a date picker is a field, a popover and a calendar), **inherit** behaviour and rendering (a booking calendar
is a calendar with prices), and that anyone using them can **customise** to their own needs without forking the
library: a look, a part, a behaviour, a whole new variant. Authored, previewed and extended in an authoring tool by
drawing, by assembling and by code.

Two references, and what each teaches:

| | GTK 4 (e.g. `GtkCalendar`) | shadcn/ui (e.g. Calendar) | Ooidget takes |
|---|---|---|---|
| Unit | A class in a hierarchy (`GtkWidget` → `GtkCalendar`) | A source file copied into your project | A component (data + code modules), referenced by name |
| Reuse | Subclassing, overriding virtual methods | Composition of primitives (React DayPicker, Radix/Base UI) | Both: `extends` and composition by children |
| Public surface | Properties, signals, actions | Props, callbacks, `classNames`, `components` | `interface.props`, events (commands), methods, **parts** |
| Restyling | CSS nodes and style classes per part (`calendar > header > button`) | Tailwind classes per part, CSS variables | Tokens and themes (exist), **part overrides** |
| Variants | Style classes | `cva` variants (`size`, `variant`) | **`interface.variants`** |
| Replacing a piece | Subclass, or composite templates | Pass a component for a part (`components={{ DayButton }}`) | **Replaceable parts with a contract** |
| Ownership | Library-owned | You own the copy | Reference by default, **eject** to own |
| Cross-platform | One toolkit, several backends | Browser only | One core resolves everything; every renderer draws the same draw list |

## What exists today

- **Composition:** children with `props`, `bind`, `each`/`bindItem`, `when`, frames and flex layout; `use` layers for
  static drawings ([children](/spec/children), [layers](/spec/layers#use)).
- **Behaviour as traits:** an `interaction` array of shared interactions applied together, with `constrain` adjusting what
  the others do ([interaction](/spec/interaction#composing-interactions)). This is already better than single
  inheritance for behaviour.
- **Public surface:** props as JSON Schema, events, methods, tests ([interface](/spec/interface)).
- **Look:** styles, DTCG tokens, themes as token sets ([styles-tokens](/spec/styles-tokens)); per-platform kits
  (`ooidget-native/kit`: WinUI, macOS) as separate component sets sharing token names.
- **Inheritance, implemented but not specified:** `extends` in the core's resolver (`ComponentResolve.h`): state and
  settings merged, layers replaced by `name`, `behaviours` merged by `use`, plus `with` templates. Used by an authoring tool's own
  interface (`ed_bar extends tonal_floating_bar`). The web runs the same core as WebAssembly, so it has it too.
- **Missing:** a spec for any of the above inheritance; a public notion of parts; per-instance customisation of a used
  component's internals; variants; replaceable parts with a contract; content placed into a component by its user; a
  component library with versions; an authoring tool flows for any of it.

## The model

Six mechanisms, smallest first. All of them are resolved by the core into plain components before layout (as `extends`
already is), so no renderer and no platform ever sees them: cross-platform behaviour is guaranteed by construction, and
the [draw list](/spec/draw-list) stays the only contract with renderers.

### 1. Parts

A **part** is a named layer or child of a component: `"name": "header"`. A component lists its public parts in
`interface.parts`, each with what may be changed:

```json
"interface": {
  "parts": {
    "header":   { "about": "Month title and the previous / next buttons", "kind": "child" },
    "title":    { "kind": "layer", "overridable": ["font", "color", "size", "align"] },
    "day":      { "kind": "child", "replaceable": "calendar_day" },
    "selection":{ "kind": "layer", "overridable": ["effects", "radius"] }
  }
}
```

Parts are to Ooidget what CSS nodes are to GTK and the `classNames` keys are to shadcn: the stable names a user may
target. A part not listed is private: changing it is possible only by ejecting (below), and a library may rename it
without a major version. `overridable` absent means any member except those structure depends on (`name`, `use`,
`each`, `regions` a hit-test needs).

### 2. Inheritance: `extends`

Specify what the resolver does today, with three changes:

- Layers and children both merge by `name`; a new named part may be placed `"before": "part"` or `"after": "part"`
  instead of on top (open question 1 of the earlier proposal).
- Interactions merge by an entry's `name` (default: its `use`), and a child may remove one: `{ "name": "snap",
  "remove": true }` (open question 2).
- `interface` merges too: a child inherits props, events, methods, parts and variants, and may add to them; it may not
  remove a prop or event (substitutability: whatever drives a calendar drives a booking calendar).

`with` templates stay, as the way to stamp out repeated parts. One parent only: behaviour reuse beyond that is what the
interaction array is for (mixins), and look reuse is what styles and tokens are for.

### 3. Part overrides on an instance

A child entry, and a `use` layer, may customise the parts of the component it uses, without a new component:

```json
{ "use": "calendar", "props": { "mode": "range" },
  "parts": {
    "title":     { "font": "{font.display}", "size": 18 },
    "selection": { "effects": [{ "type": "fill", "color": "{color.accent}" }] },
    "day":       { "use": "day_with_price" }
  } }
```

This is shadcn's `classNames` and `components` props, in data. A theme may carry the same overrides for every instance
(the earlier proposal's `OOIDGET_parts`, now core rather than an extension, since resolution is the same step). Order:
component, then theme, then instance; later wins. An override of a member the part does not allow is ignored and
reported.

### 4. Replaceable parts with a contract

A part marked `"replaceable": "calendar_day"` may be given another component. The base names its default and the
contract is that default's `interface.props`: what the replacement receives through `bind`/`bindItem` (`date`,
`outside`, `today`, `selected`, `disabled`, `rangeStart`, `rangeEnd`) and which events it may send (`select`). The core
checks the replacement's props against the contract at resolve time. This is GTK's overridable virtual method and
React's render prop, as data with a schema.

The same mechanism gives **content**: a part with `"content": true` is where the user's own children go
(`"parts": { "footer": { "children": [ … ] } }`), as a GTK container's child or React's `children`. The spec's
existing `slot` stays the host-drawn native view; a part that takes the user's children is a **content** part.

### 5. Variants

```json
"interface": {
  "variants": {
    "size": { "default": "md", "options": {
      "sm": { "state": { "cell": 28 }, "parts": { "title": { "size": 13 } } },
      "md": { "state": { "cell": 36 } } } },
    "look": { "default": "default", "options": { "default": {}, "outline": { "parts": { … } } } }
  }
}
```

A variant is a named bundle of state and part overrides, chosen by a prop of the same name (`"props": { "size": "sm"
}`): `cva` for Ooidget. Variants are listed so an authoring tool can show the whole matrix and the conformance suite can test each
one. A variant is static (resolved once per instance); anything that changes while running stays an expression on
state.

### 6. Owning a copy: eject

shadcn's strength is that the code is yours. An authoring tool offers **Customise → Copy into project** on any library component:
it writes the resolved component (its whole `extends` chain flattened) into the project, with `"origin": { "library":
"<library>", "component": "calendar", "version": "1.4.0", "hash": "…" }`. Later, an authoring tool can show what upstream changed
since and offer a three-way merge. Referencing (`extends`, overrides) is the default; ejecting is for when a user must
change a private part.

## Behaviour, state and events

- **Controlled or not:** a prop the host binds is controlled (the host's state is the truth, as React's `value` +
  `onChange`); unbound, the component keeps it. This is what `bind` already does; `interface.props` should say which
  props are meant to be bound (`"x-bindable": true`) so an authoring tool can offer them.
- **Signals and actions:** events (commands with `$cmd`) are GTK's signals; methods are its actions. Inherited
  components inherit both; a component adds its own.
- **Behaviour by traits:** standard interactions (`press`, `toggle`, `select`, `roving-focus`, `drag`, `wheel`, `snap`,
  `typeahead`, `dismiss`) live in the library as shared interactions, each with tests. A calendar is
  `[roving-focus (grid), select, page (PageUp/PageDown)]` plus its own date logic in a code module.

## Cross-platform, by construction

- Inheritance, overrides, variants and replacement are resolved by the core into plain components, in C++ that runs
  natively and as WebAssembly. Renderers draw the draw list and know none of it.
- Platform differences are **themes**, not code: a WinUI theme and a macOS theme override the same parts of the same
  calendar. The host picks the theme for its platform (`env.platform`), or the app pins one look everywhere.
- What only a platform can do goes through the existing host-drawn escapes (slot, primitive, painter), each with a
  fallback, so every component still draws everywhere.
- Locale: a calendar needs month and weekday names, first day of week and number formats. The sandbox has no `Intl`,
  so the host gives `env.locale` (a BCP 47 tag) and a locale-data module in the library carries CLDR excerpts (names,
  first day of week, digits). The same on every platform and on devices with no locale service; an app may override
  names through tokens.

## The library

A separate repository, a component-library repository, of standard components built only from the mechanisms above, versioned with
semver: a breaking change to props, events or public parts is a major version. First set, by dependency: button, toggle,
checkbox, radio group, switch, slider, text field, select, menu, tabs, tooltip, popover, dialog, list, calendar, date
picker, data table. Each ships with: its interface, parts, variants, tests (`interface.tests`), draw-list cases, and
previews per variant per theme. The existing WinUI and macOS kits become themes of this library.

Distribution: a library is a bundle with a version; a project lists the libraries it uses with versions. An authoring tool and a
command (`ooidget add calendar`) fetch from a registry (the extension registry's format, extended to libraries).

## An authoring tool

| Mode | What you do |
|---|---|
| **Design** (vector) | Draw layers; name them; mark a part public; edit effects, tokens, corner shapes |
| **Assemble** (interface builder) | Drag library components in; set frames and flex; bind props to state; fill content parts; replace parts |
| **Code** | A component's interaction modules and expressions, with the composed handler shown |
| **Extend** | "New component from…" a library or project component: inherited parts shown locked, each with an override toggle; a diff against the parent |
| **Preview** | The variant × theme × platform × size-class matrix; a state playground for props; the component's own tests run live; draw-list and pixel checks |
| **Publish** | Bump the version from what changed (props, events, public parts), run all tests, export the bundle to a library |

Every authoring tool edit is a plain edit of the component's JSON and modules, so authoring by drawing, by assembling and by code
stay one source of truth.

## Worked example: calendar

- `calendar`: state `month`, `selected`, `mode` (`single` | `range` | `multiple`), `min`, `max`, `weekStart`,
  `disabled` (a predicate expression), `showOutside`. Parts: `header` (`prev`, `title`, `next`), `weekdays`, `grid`, `day`
  (replaceable, default `calendar_day`), `footer` (content). Interactions: roving focus over the grid (arrows,
  Home/End, PageUp/PageDown for months), `select`. Events: `select`, `monthChange`. Variants: `size`, `look`.
- A user who wants bolder headings: `parts.title` override on the instance.
- A user who wants prices under days: `parts.day` replaced by `day_with_price`, which `extends: calendar_day` and adds a
  `price` layer after `number`; prices come in through a bound prop.
- A booking calendar for the app: `booking_calendar extends calendar`, adds `{ "use": "constrain-weekdays" }` to the
  interactions and a `legend` content part; it is still a calendar to anything that drives one.
- The same three draw on Windows, macOS, Linux and the web with the WinUI, macOS or app theme.

## What the GTK stack teaches

GTK 4 is a stack of libraries, each with one job ([docs.gtk.org](https://docs.gtk.org/)). Ooidget already has most of
the same layers; GTK 4's own changes from GTK 3 point the same way this proposal does.

| GTK 4 | Its job | Ooidget |
|---|---|---|
| GObject | Types, properties, signals | Component state, `interface.props` (JSON Schema), events and methods |
| GTK widgets, `<template class parent>` | Widgets, composite widgets defined in UI files with a parent class | Components as data; `extends`; parts |
| Event controllers and gestures | Behaviour attached to a widget, not written into a subclass | Interactions composed as traits (`interaction` arrays, `constrain`) |
| Layout managers | Measure and allocate children, swappable per widget | Layout (flex, frames, arrange) |
| GSK render nodes | Immutable scene graph; Cairo, OpenGL and Vulkan renderers draw it | The [draw list](/spec/draw-list); SVG, Direct2D, CoreGraphics, Cairo, OpenGL and Skia draw it |
| GDK | Windowing per platform | `ooidget_canvas` and `compat/` |
| Pango, HarfBuzz | Text shaping and layout | HarfBuzz (glyph ink), the canvas's text, the page's |
| CSS nodes and style classes | Restyling a widget's parts by name | Tokens, themes, **parts** and part overrides |
| GtkAccessible and its ATContext | One accessible model; a context per platform API (AT-SPI, NSAccessibility, Windows') | **The accessibility tree** and platform bridges (below) |

Two of GTK 4's moves confirm the design: behaviour left subclassing for attachable controllers (Ooidget's traits), and
drawing went through one immutable node tree that several renderers consume (the draw list). What Ooidget does
differently: GTK specialises by C subclassing at run time; Ooidget resolves inheritance as data before layout, so the
same component runs where no C is compiled for it (the web, a device).

## Accessibility

Inspired by ATK and its successor GtkAccessible, aligned with WAI-ARIA as the spec already is.

**Today.** The spec exposes an instance's `role`, `label`, a range's `value`/`min`/`max` and two-state `checked`
([input](/spec/input#accessibility)); the web runtime writes them as ARIA. The native runtime has **no bridge** to
UI Automation, NSAccessibility or AT-SPI (none found in `ooidget-native` or `ooidget-core`), so on the desktop the
spec's MUST is not met: a screen reader sees nothing of an Ooidget window.

**Model.** An accessible object per instance with a role, as ATK's `AtkObject` or GTK's `GtkAccessible`:

| Kind | Members (ARIA names; any may be an expression) | ATK equivalent |
|---|---|---|
| Role | `button`, `grid`, `gridcell`, `slider`, `dialog`, … | `AtkRole` |
| Properties | `label`, `description`, `valuenow`/`valuemin`/`valuemax`/`valuetext`, `placeholder`, `orientation`, `multiselectable`, `level`, `posinset`/`setsize` | name, description, Value interface, attributes |
| States | `checked`, `selected`, `expanded`, `pressed`, `disabled`, `busy`, `invalid`, `hidden`, `readonly`, `required` | `AtkStateSet` |
| Relations | `labelledBy`, `describedBy`, `controls`, `owns`, `activeDescendant`, `errorMessage`, `flowsTo`, `popupFor`, naming parts or instance paths | `AtkRelationSet` |
| Interfaces | Derived from the role: invoke (Action), value (Value), selection (Selection), table/cell (Table, TableCell), text and editable text (Text, EditableText) | ATK interfaces |

- **A role is a promise.** As GTK's documentation puts it, a role commits a component to the keyboard behaviour that goes
  with it. The library's standard interactions implement each role's keyboard contract (the ARIA Authoring Practices: a
  grid's arrows, Home/End, PageUp/PageDown; a menu's typeahead), and each component's tests check it.
- **In the component model.** Accessible members belong to parts (`calendar`'s `grid` is a `grid`, `day` a `gridcell`
  with `selected`, `disabled`, `current`). `extends` inherits them and may add states or relations, never change the
  role. Part overrides and themes may not change role or relations (as the earlier proposal already said). A replaceable
  part's contract includes its role and states: `day_with_price` must still be a selectable `gridcell`.
- **One more contract.** The core gives hosts an **accessibility tree** beside the draw list (it already has
  `OO_GET_ACCESSIBILITY`): roles, properties, states, relations by instance path, bounds, and per frame the changes as
  events (state changed, children changed, property changed, active descendant changed, and announcements for live
  regions, such as "December 2026" when the month turns). Specified like the draw list, with conformance cases.
- **Bridges, per platform**, as GTK's ATContexts: AT-SPI over D-Bus on Linux (directly, as GTK 4 does without ATK), UI
  Automation on Windows, NSAccessibility on macOS, ARIA on the web, and later UIAccessibility and Android's
  AccessibilityNodeInfo. One bridge per host, none per component.
- **An authoring tool** shows the accessibility tree beside the layers, flags a part without a role or name, runs the WCAG audit
  and the keyboard contract tests, and previews what a screen reader would announce.

## Plan

1. **Spec and core:** `name` on layers and children; `extends` as specified above (before/after, removal, interface
   merge); `interface.parts`; part overrides on instances and themes. Tests for each. An authoring tool: name parts, mark public,
   extend with locked inherited parts.
2. **Contracts:** replaceable parts and content parts with prop checking; variants. An authoring tool: variant matrix, part
   replacement.
3. **Library:** the standard interactions with tests; the first components (button to calendar and date picker);
   WinUI and macOS kits rewritten as themes; locale data.
4. **Distribution:** library versions, the registry, `ooidget add`, eject with origin and upstream merge.
5. **Pixels:** reference images per component, variant and theme once a reference renderer is chosen.
6. **Accessibility, alongside 1 to 3:** accessible members on parts and their inheritance rules (with 1); the
   accessibility tree and its events specified, with conformance cases (with 2); keyboard contracts per role in the
   standard interactions (with 3); then the platform bridges, AT-SPI first on Linux, UI Automation, NSAccessibility.

## Decisions (2026-11-28)

1. **Content parts** are called content parts (`"content": true`); `slot` keeps its host-drawn meaning.
2. **Reference by default**: library components are used by name, with `extends` and overrides; ejecting into a project
   is on demand, with its origin kept for upstream merges.
3. **Locale**: the host gives `env.locale`; the library's locale-data module carries CLDR excerpts; tokens may override.
4. **Library home**: a new repository, a component-library repository; the WinUI and macOS kits move there as themes.
5. **Overrides** of members a part does not allow are ignored and reported as diagnostics; the document still loads.
