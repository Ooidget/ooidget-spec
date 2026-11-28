# Opening the Ooidget component format: name and plan

Status: proposal, nothing implemented. Checked 2026-10-27.

Targets (from the user): components and apps run on **Windows, macOS, Linux, Web, iOS and Android**.

## 1. What the format is today

A component is one JSON file: `about`, `folder`, and a `widget` with

- `size` `[w, h]` in design units; `state` (initial values);
- `layers`, drawn in order, each gated by `when` (a JS expression over `s` the state and `ui` = `{hover, down, region}`):
  `shape` (rect/... with `radius`, `effects: [{type: fill|stroke}]`), `svg` (fragment), `text` (expression + font, size,
  align), `image` / filmstrip (`frames`, `frameBy`), `use` (another component, `props`), `style`, `slot` (host-drawn
  box), `primitive` (host-drawn), paint (painter programs, `Paint.h`); positioned with `frame` `{l,t,r,b,w,h}` or `box`;
- `regions`, `children` (with `bind`), `layout`, `scroll`, `clip`, `fit`, `defs`, `tooltip`, `focusable`;
- `behaviour`: JS source returning `{ click, press, drag, release, wheel, ... }`, each returning a state patch (or a
  `$cmd`), or a shared behaviour `{ "use": name, ...settings }`;
- `motions`, tokens and styles.

Runtimes: native `ooidget-ui-core/OoidgetHost.*` (Direct2D / Skia, QuickJS sandbox; host hooks `drawSlot`,
`drawPrimitive`, `asset`, `behaviourOf`, `onCommand`) and web `ooidget-ui-web/ooidget-ui-widgets.js` (SVG, same JS). The web
SVG output is the reference look.

What is underspecified and must be pinned down before it can be a spec: the expression language (today "whatever JS
QuickJS/browser accepts"), text metrics and font fallback, the exact SVG subset allowed in `svg`/`defs`, effect
compositing order, hit-testing rules, and the host-hook contract (`slot`, `primitive`, `$cmd`).

## 2. Name

**Ooidget**.
Free on npm, crates.io and GitHub (no org, 0 repos), and a web search finds no product (only "ooid", a
geology term). ooidget.com does not answer, which does not prove the domain is unregistered. Still to do: a WHOIS
check and a trademark search. The plan below uses `ooidget` throughout.

**Why the name fits**: an ooid grows as concentric layers around a nucleus, which is the format itself: a component
is layers drawn in order around its state. Ooids also cement together into a larger rock, oolite, as components
compose into an app. A possible name for a bundle or app: an *oolite*.

**Logo directions**:
1. **The cross-section**: an ellipse with 3–4 concentric rings around a small off-centre nucleus, from the
   thin-section photo. Rings in one ink at stepped opacity read as "layers"; it works at 16 px as a plain ring mark.
2. **Grains**: three or four ooids of different sizes clustered together (an oolite), one of them cut open to show its
   rings. Components composing into an app.
3. **A ring that is also a dial**: the concentric rings plus one tick on the outer ring, so the mark doubles as a knob
   or a watch crown, nodding to the rotary input and the audio roots.

The colour could be the warm cream and amber of the photographed grains, close to Ooidget UI's amber accent.

Next: a trademark search (EUIPO, USPTO) and reserving the npm name, crate and GitHub org the same day.

## 3. Scope: one spec, from app chrome to a watch face

The spec covers everything from a whole app down to a single knob, and every device class from a desktop window to
a watch. It is organised in parts, so a runtime can claim conformance to the ones it implements:

| Part | Covers |
|---|---|
| **Core** | document, components, layers, state, expressions, behaviours, motions, tokens and styles |
| **Layout** | the layout system (below) |
| **Input** | the input model (below) |
| **App** | windows and scenes, app chrome (title bar, toolbars, menus and menu bar, tabs, areas and splitters, panels, status bar, dialogs, popovers), commands and shortcuts, navigation (stacks, pages), and the native-integration points (the system menu bar on macOS, safe areas, the back gesture on Android, a watch's complications). An editor's own chrome is the proof: it is drawn in Ooidget UI already. |
| **Host API** | the language-neutral embedding contract: load, instantiate, feed events, read and write state, draw through a canvas interface, host hooks (assets, slots, primitives, commands), accessibility tree out |
| **Bindings** | how each language exposes the Host API (section 4.3) |

### Layout system

One model for every window size, our own and fully specified (no dependence on CSS or a platform's layout engine):

- **Boxes and constraints**: today's `frame` `{l,t,r,b,w,h}` anchoring, kept as the absolute mode.
- **Stacks and flow**: row and column with gap, padding, alignment, grow/shrink and min/max; wrapping. This is a
  flexbox subset with its algorithm written out as steps, so every runtime places things identically.
- **Grid**: tracks in fixed, fraction and auto sizes, for app shells and panels.
- **Areas**: Blender-style split areas with splitters, which is how app chrome tiles a window.
- **Size classes and breakpoints**: a component or app declares variants by available size: `watch` (≈ 160–200 pt,
  round or square), `compact` (phone), `regular` (tablet), `wide` (desktop). Plus `when` conditions on `env.width`,
  `env.shape` (`round` | `rect`), `env.input`, `env.density` and `env.safeArea`. A toolbar collapses into an overflow
  menu, panels become pages, and a desktop's areas become a phone's navigation stack.
- **Units**: design units = points; the runtime maps them to pixels by density. Text sizes scale with the platform's
  accessibility text size, within bounds the component sets.
- **Round screens**: a radial layout (items on an arc or around a centre), with content kept inside the circle's
  safe inset.

### Input model

Devices produce one set of abstract events, so the same behaviour works with each:

- **Pointer** (mouse, pen, trackpad): hover, press, release, click, double-click, drag, and wheel or scroll with
  precise deltas.
- **Touch**: tap, long-press, drag, plus pinch and rotate. Hover does not exist on touch, so `ui.hover` is never set
  there and a component SHOULD NOT rely on it alone. Hit targets have a minimum size per size class (44 pt on touch).
- **Rotary**: Apple Watch's Digital Crown, Samsung's rotating bezel, Wear OS rotary input, and a hardware encoder.
  Delivered as `rotate(s, detents, ui)` to the focused component, mapped to `wheel` when a behaviour has no `rotate`.
  A knob is driven by the crown with no new code.
- **Keyboard and focus**: focus order, key events, shortcuts, and the platform's activate and cancel keys.
- **Accessibility**: every component exposes a role, a label, a value and actions to VoiceOver, TalkBack, UIA and
  ATK, and to ARIA on the web. This is required at Core level, not an extension.

`ui` grows from `{hover, down, region}` to also carry `{pointerType, focused, pressure}`; `env` is new.

### Watches: the realistic reach

- **watchOS**: third-party apps must be built with SwiftUI or WatchKit. A runtime can still draw into a SwiftUI
  `Canvas` or a `TimelineView` from the Rust core (built for `aarch64-apple-watchos`, a Rust tier-3 target), and read
  the crown through `digitalCrownRotation`.
- **Wear OS (Samsung Galaxy Watch and others)**: Android, so the Android runtime applies (Skia or Compose Canvas),
  with the rotating bezel delivered as rotary events.
- **Tizen watches** (older Samsung models): out of scope; Samsung moved to Wear OS.

Watch apps are therefore a size class plus the rotary input, not a separate format: the "UI that is" part of the
app is portable, while app lifecycle and complications stay the host's.

### Designed for runtimes nobody has written yet

The test of the spec: a competent team can write a runtime for a new device, VR say, from the spec alone, without
reading our code, and know when they are done. What makes that possible:

- **A small, closed porting surface.** A new runtime supplies only:
  1. a **canvas** of about 12 operations: fill and stroke a path, draw text and image, clip, transform, set opacity,
     push and pop layers, blur and shadow. Each is defined precisely in the spec, with SVG as its normative meaning;
  2. **text shaping** (or the reference library's HarfBuzz-based fallback);
  3. **input events** in the abstract model;
  4. a **clock** and a frame callback;
  5. an **accessibility sink**.

  Everything else (parsing, layout, expressions, behaviours, motions, hit-testing) is either the reference library,
  linked through the C ABI, or a from-scratch implementation that follows the spec's numbered algorithms.
- **Two ways to port**: *embed* the reference core and write only the five pieces above (days of work), or
  *reimplement* everything for a platform where Rust and the C ABI cannot go (the spec and the conformance suite are
  enough on their own).
- **Profiles**, so a minimal runtime is still a conforming one: *Static* (draw only), *Interactive* (plus input,
  behaviours and layout), *App* (plus chrome and commands), *Full* (plus motions and paint programs). A device claims a
  profile and passes that profile's tests.
- **Graceful degradation is normative.** Unknown extensions, layer types or input kinds have defined fallbacks: skip,
  or draw `fallback`, never fail. Every capability is queryable through `env`, for example `env.hover`, `env.rotary`,
  `env.depth` or `env.haptics`.
- **Input is abstract from the start.** A behaviour sees `press`, `drag`, `rotate`, `focus` and `activate`, never a
  "mouse". A new device maps its hardware to these, and documents the mapping in a table the spec asks for.
- **No hidden platform assumptions.** Units are points; colour is sRGB, with Display P3 opt-in; fonts are shipped in the
  bundle or named with a fallback list; no layout relies on CSS or a platform's toolkit.
- **A porting kit**: the conformance suite as data (components, input scripts, expected state, and reference images
  at every size class), a headless runner that drives any runtime through a tiny test protocol (JSON over stdin and
  stdout), and a "Writing a runtime" guide that walks through the five pieces in order.

**VR as the worked case** (a section in the guide, not part of v1):

- A component or app is drawn onto **panels**: flat surfaces placed in 3D, much as visionOS windows and Meta Quest
  panels are. The runtime renders the canvas to a texture per panel. Nothing in Core changes.
- Input mapping: hand or controller ray, or gaze-and-pinch → pointer `hover`, `press` and `drag` on the panel's plane;
  thumbstick or wrist twist → `rotate`; poke (direct touch) → touch. `env.input = "spatial"`.
- A new size class, `spatial`, whose panel size is in metres at a viewing distance, mapped to points so text stays
  readable. Minimum target size is given as an angle (about 1.5°).
- Optional extension `SPATIAL_depth`: per-layer z offsets for lift on hover, and panel ornaments. Runtimes without it
  draw the panel flat, which is the degradation rule at work.

The Calculator gets a VR target as the proof: the same project on a panel, ray to press keys, wrist twist to scroll.

## 4. The plan

### 4.1 Spec document

Model it on **glTF 2.0** (Khronos): the closest kin — a JSON asset format with a renderer-independent look, a JSON
Schema per object, a property reference generated from the schema, extensions, and a public sample set and validator.
Take from the others:

- **RFC 2119 / RFC 8174** keywords (MUST, SHOULD, MAY), as OpenAPI and glTF do; a "Conformance" section defining two
  classes: *producers* (write valid files) and *consumers* (runtimes; Core and Extended profiles).
- **WHATWG/W3C** style for processing rules: algorithms as numbered steps (layout, `when` evaluation, hit-testing,
  draw order), so two implementations agree.
- **JSON Schema 2020-12**, one schema per object (`widget`, each layer type, `behaviour`, `motion`, `token`), published
  at a versioned URL; prose reference generated from it (as glTF does).
- **Lottie** (now the Lottie Animation Community spec) as the warning: it grew from one exporter's output, then needed
  years to specify; specify the behaviour of drawing, not just the fields.
- **Versioning**: a top-level `"spec": "1.0"`; SemVer for the spec; minor versions only add; extensions named
  `VENDOR_name` in an `extensionsUsed` list, as glTF, so a runtime can refuse what it lacks.
- **Expressions and behaviours**: specify a small expression subset (ECMAScript expressions: literals, `s.`/`ui.`
  access, operators, a listed set of functions) for `when`/`text`/`tooltip`; behaviours are ECMAScript 2020 modules run
  in a sandbox with a defined API (event names, arguments, return = state patch or command). This keeps QuickJS and the
  browser equivalent.
- **Conformance tests**: a corpus of components + scripted inputs + reference PNGs rendered from the **web SVG
  runtime** (the reference look), compared with a stated tolerance; plus schema-valid/invalid file sets. Published as
  `ooidget-conformance`, with a runner any implementation can call.

Spec repo layout: `spec/` (Bikeshed or ReSpec source → HTML), `schema/`, `conformance/`, `examples/`.

### 4.2 Reference implementation: C++ with a C ABI

Decided: **the C++ runtime (`ooidget-ui-core`) is the reference implementation, with a C ABI (`ooidget_c`) on top** for
other languages.

- It already draws, handles input and runs real applications, so the reference is what ships.
- The logic separates into a headless core with no drawing or OS. On the web that same core runs as wasm, and draws its
  list as SVG, so the logic exists once. Microcontrollers run the Embedded profile as the spec defines it, by a separate
  small runtime over compiled bundles, not yet built.
- Costs: each platform's build is its own work, and a wasm core is larger than today's web runtime.
- The earlier Rust core (`Ooidget/ooidget`) exists, with this ABI and bindings. Its future is not decided: it may stay as
  an independent implementation that proves the spec can be implemented from scratch, or be frozen. Where this plan
  still speaks of a Rust core, as in 4.3, the watch section and the table of open standards, read it as written before
  this decision.

API sketch: `oo_document_load(json) -> doc`, `oo_widget_new(doc, name)`, `oo_widget_event(w, event)`,
`oo_widget_state(w) -> json`, `oo_widget_draw(w, const oo_canvas_vtbl*, ctx)`; host hooks as callbacks (asset, slot,
primitive, behaviourOf, command).

### 4.3 Language bindings

All bindings sit on the one C ABI, except the browser, which uses wasm:

| Language / host | Binding | Drawing |
|---|---|---|
| C, C++ | the `cbindgen` header + a header-only C++20 wrapper (RAII, `std::span`) | Direct2D, Skia, Metal, or the app's own |
| Rust | the crate itself (`ooidget`) | trait `Canvas`; a `ooidget-skia` and a `ooidget-wgpu` backend |
| Go | cgo over the C header (`ooidget-go`) | Skia via the C API, or a host callback |
| Objective-C++ | the C++ wrapper directly | Core Graphics / Metal |
| Swift | a Swift package wrapping the C module (XCFramework for macOS, iOS and watchOS) | SwiftUI `Canvas`, Core Graphics |
| Kotlin / Java (Android, Wear OS) | JNI via `jni-rs` (AAR) | Android `Canvas` / Skia, Compose |
| Browsers | wasm (`wasm-bindgen`) + TypeScript | SVG (the reference look) |
| Node.js, Bun, Deno | the same wasm package (it runs in all three); for speed, an optional native addon (`napi-rs`, which Bun supports) | headless: SVG/PNG rendering for tests, server-side rendering, and export |

Each binding passes the shared conformance corpus in CI. A binding is only "conforming" once it does.

### 4.3a Example app: Calculator

The spec's worked example and its end-to-end test: **one** calculator project, run on Windows, macOS, Linux, Web,
Android, Wear OS and Apple Watch. iOS comes free with the same Swift package. A calculator is small, but it covers
every part of the spec:

- **Core**: a `key` component (label, role: digit, operator or function; pressed and hover looks), a `display`
  component (text that shrinks to fit, tabular figures), and the app's state (`entry`, `acc`, `op`, `memory`). The logic
  is one shared behaviour, written once in the spec's JS subset and unit-tested headless in Node and Bun.
- **App**: on the desktop, a window with a title bar, a menu (Edit: Copy and Paste; View: Basic or Scientific) and a
  tape panel that can be shown or hidden. On a phone, one screen. On a watch, one screen with no chrome.
- **Layout**, one file with size-class variants:
  - `wide`: a 4 × 5 keypad, with the scientific keys and the tape in a split area beside it;
  - `compact`: the keypad fills the width, and the scientific keys show in landscape;
  - `watch` (rect): a 4 × 4 keypad with the operators on a second page;
  - `watch` (round): digits on an arc around the display; the crown or bezel scrolls the operators, or scrubs a
    selected digit.
- **Input**: mouse with hover; touch, where hit targets meet the minimum size; keyboard (digits, operators, Enter,
  Esc, Backspace, ⌘C/Ctrl+C); rotary on both watches; screen readers (each key labelled, the display announced as it
  changes).

The hosts are kept thin, each well under 200 lines, to show how much the spec carries:

| Target | Host | Drawing |
|---|---|---|
| Windows | C++ (Win32) | Direct2D |
| macOS | Swift (AppKit) | Core Graphics |
| Linux | Rust (`winit`) | Skia; Go host as a second sample |
| Web | `<ooid-widget>` in a static page | SVG |
| Android | Kotlin `Activity` | Android Canvas |
| Wear OS | Kotlin, Compose for Wear OS | Android Canvas, rotary input |
| Apple Watch | SwiftUI `Canvas` | Core Graphics; Digital Crown via `digitalCrownRotation` |

**Done means**:
- the same `calculator/` project, unchanged, runs on all seven;
- screenshots at each size class match the web reference within the conformance tolerance;
- one scripted input sequence (for example `12 + 7 × 3 =`, then clear) gives the same state everywhere;
- CI builds every target (macOS runners for the Apple targets, and emulators for Android and Wear OS).

Order: Web, then Windows, then the rest of the desktop, then Android, Wear OS, and last Apple Watch, which carries the
most toolchain risk.

### 4.4 Reference web export

`@ooidget/web`: the Rust core as wasm plus an SVG renderer in TypeScript (the reference look, grown out of
`ooidget-ui-widgets.js`), a `<ooid-widget>` custom element and a React wrapper. Export from a project = a bundle (components,
shared behaviours, assets, fonts) that this loads. The conformance reference images come from it.

### 4.5 Developer documentation

Diátaxis split: a tutorial (first knob in 10 minutes), how-tos (shared behaviours, filmstrips, host slots, embedding in
C++/Swift/Kotlin/React), the generated reference, and explanation (the drawing model, why web is the reference).
Live playground on the site using the web runtime. Per-platform embedding guides for all six targets.

### 4.7 Built on open standards, after prior work

Rule: Ooidget specifies only what is its own, the component model (layers, state, `when`, behaviours, children,
host hooks). For everything else the spec **references an existing open standard**, and the reference implementation
**uses an existing open library**. Nothing below is reinvented.

| Concern | Standard the spec references | Library the reference core uses |
|---|---|---|
| expressions and behaviours | ECMAScript 2023, sandboxed (no I/O, a fixed set of globals) | QuickJS-ng via `rquickjs` (the engine Ooidget UI already embeds); the browser's own engine on the web |
| layout: rows, columns, grids | CSS Flexible Box Layout and CSS Grid, the subset the spec names | Taffy (Rust; used by Bevy, Dioxus, Zed) |
| anchored frames | CSS absolute positioning (`left top right bottom width height`) | Taffy's absolute layout |
| vector drawing, paths | SVG 2 path data and painting; SVG fragments for `svg` layers | `usvg`/`resvg` natively; the browser on the web |
| effects: fill, stroke, shadows, blur, gradients | CSS Backgrounds and Borders, CSS Images (gradients), Filter Effects | `tiny-skia` or Skia; the browser on the web |
| colour | CSS Color 4 (`#rrggbb`, `rgb()`, `oklch()`), sRGB and Display P3 | `csscolorparser` |
| text | CSS Fonts and Text; OpenType | `cosmic-text` (shaping by `rustybuzz`, a HarfBuzz port) |
| design tokens | W3C Design Tokens Community Group format (`$type`, `$value`; Ooidget UI's tokens already use it) | `serde_json` |
| motion | CSS Easing Functions and Web Animations timing | the core's interpolation of those curves |
| images, filmstrips | PNG, JPEG, WebP, SVG | `image`, `resvg` |
| accessibility | WAI-ARIA roles, states and properties | AccessKit (bridges to UIA, NSAccessibility, AT-SPI, Android) |
| validation | JSON Schema 2020-12 | `jsonschema` |
| writing the spec | RFC 2119/8174 keywords; W3C-style processing algorithms | Bikeshed or ReSpec |

**Prior work used as reference**, to read before writing each part of the spec:

| Work | What Ooidget takes from it |
|---|---|
| **Ooidget UI** (`OoidgetHost`, `ooidget-ui-widgets.js`) | the component model as it exists and works today, and the corpus of real components the conformance tests start from |
| **Lottie** (Lottie Animation Community spec) | a JSON vector format across runtimes; specifying it years after one exporter defined it is the warning to specify behaviour, not just fields |
| **Rive** | open runtimes with a commercial editor; state machines driving drawings |
| **glTF 2.0** (Khronos) | spec structure: a schema per object, a generated reference, `VENDOR_name` extensions, sample assets, a validator |
| **Adaptive Cards** (Microsoft) | a JSON UI format rendered natively by many hosts, with host configuration and fallbacks for unknown elements |
| **Slint** and **QML** | declarative UI with expressions bound to state, on desktop, embedded and mobile |
| **SwiftUI**, **Jetpack Compose**, **Flutter** | size classes, adaptive layout, environment values (`env`), watch and rotary input |
| **Yoga** (React Native) and **Taffy** | one flexbox implementation shared by every platform |
| **Penpot** (open design format) and **Figma** | how a design tool's components, variants and tokens map to files |
| **visionOS** windows and ornaments; **OpenXR** | panels in 3D space and spatial input, for the VR profile |

## 5. Products on top: open and commercial

> Internal planning. Take this section out (or rewrite it as "who builds on Ooidget") before the repo is opened.

| Layer | What | Licence |
|---|---|---|
| **Ooidget** (`Ooidget/spec`, `Ooidget/ooidget`, later `ooidget-web` and bindings) | the format, its schema and conformance tests; everything needed to author and bake components (styles, tokens, shared behaviours, filmstrip baking); the reference core with its C ABI; the web export and runtime | spec: open (CC BY, MIT); runtimes: AGPL-3.0 or commercial |
| **The editor** | the commercial IDE on top: the editor (editors, panels, preview, image-to-widget), the Client/Server collaboration and the MCP tooling | proprietary |
| **Applications** | an app that uses Ooidget directly, with its own implementations and adaptations (host primitives, slots, painters) for its own needs; its whole UI authored as ooidgets in the editor | proprietary |

### Licences (decided)

| Part | Licence | Why |
|---|---|---|
| Spec document | CC BY 4.0 | anyone may implement and quote it |
| JSON Schema, conformance tests, examples | MIT | usable in any product, open or closed |
| Reference implementations (core, web runtime, bindings) | **dual: AGPL-3.0 or commercial**, like JUCE before v8 and Qt | free for open source, education and hobbyists; closed-source products pay |
| Commercial runtime tiers | JUCE-style: free under a revenue threshold (about $20k a year); Indie and Pro seats above it; education free | small users are not taxed; companies pay |
| The editor (IDE, Client/Server, MCP) | proprietary, Pixelmator-style: a one-time purchase, paid major upgrades, free updates within a version; an education discount | simple to buy and to run; no subscription |

Contributions to the runtimes need a CLA, so that they can be offered under both licences. The `0.0.0` placeholders on
npm and crates.io carry MIT, but hold no code; real versions carry the dual licence. To do before selling: a lawyer
reviews the commercial licence text and the CLA.

Rules that keep this split clean:

- **Anything a component file needs, Ooidget owns.** If a component cannot be read, drawn or baked without the editor,
  that part belongs in the spec or the reference core, not in the editor. The editor adds editing and serving, never format.
- **Everything UI exports to the web.** Every editor and application UI is ooidgets, so it runs in the web runtime. App
  specifics come in through the spec's host hooks (`slot`, `primitive`, `paint`, `$cmd`), each with a web
  implementation or a declared fallback.
- **Extensions, not forks.** An application's or the editor's own needs are spec extensions (`ACME_*`, `OOIDGET_UI_*`) or host
  hooks, so the core stays generic.
- **The client/server protocol and MCP stay out of the spec.** They operate on Ooidget documents but are the editor's.

### 5.1 Ooidget UI adopts the reference core

Superseded by 4.2: the C++ runtime is the reference, so these steps do not move its code into a Rust core. Kept for the
parts that still apply: the editor over spec files, and an application through the C ABI.

1. **Move format code out of Ooidget UI.**
   - Expression evaluation (`WidgetExpr`), frame layout, styles and tokens resolution, and the draw list move from
     `ooidget-ui-core/OoidgetHost` into `ooidget`.
   - Baking (`ooidget-ui-bake`) moves into an open `the baker`.
   - `ooidget-ui-web`'s runtime becomes `ooidget-web`.
2. **`WidgetHost` keeps rendering only:** it walks the core's draw list onto its Direct2D or Skia `Canvas`. Behind a
   flag, compared screen by screen with today's path before the old path is removed.
3. **The editor becomes an IDE over Ooidget documents:**
   - it reads and writes spec files (with `"spec"`), validates them against the schema, and exports web bundles
     through `ooidget-web`;
   - Client/Server and MCP operate on those documents.
4. **An application links `ooidget`** (the C ABI from C++) and supplies its own host hooks. Its UI files are authored in the editor,
   and the same files export to the web.

Open questions for the spec, found by running the core over Ooidget UI's 156 components:

- **Small programs in expressions.** 46 layers draw grids, rulers and knob arcs with `(() => { let o = ''; for … })()`.
  Either the spec's expression subset grows a few statements (`const`/`let`, `for`, `for of`, `if`, `return`, as
  Ooidget UI's native evaluator already accepts), or such drawing moves to `paint` programs. Recommended: allow the
  statements, with no functions declared and no loops past a fixed budget, so it stays sandboxed and deterministic.
- **Repeated children** (`each`, 74 uses), `layout` rows and columns, `motions`, and text `runs`: next in the core.

