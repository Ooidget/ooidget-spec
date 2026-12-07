# Architecture

This document explains how the Ooidget repositories fit together: what each repository does, what it depends on, how to
arrange local checkouts, the build order, which files are generated, and legacy identifiers. Every other repository's
README links here.

## What Ooidget is

Ooidget is a data-driven specification for interactive UI components, along with a set of runtimes that implement it. A
component is a JSON file. A runtime loads it, manages its state, evaluates expressions, computes layout, and produces a
**draw list** for a renderer. The same document is designed to look and behave the same on every platform.

## The repositories

| Repository | Role | Language | Dependencies |
|---|---|---|---|
| [ooidget-spec](https://github.com/Ooidget/ooidget-spec) (this repo) | Conformance suite, extension registry, Acid test, examples, and test-case generators. The normative text lives elsewhere; see [Where the specification is](#where-the-specification-is). | JSON, Node.js, Python | none |
| [ooidget-core](https://github.com/Ooidget/ooidget-core) | Reference core: a headless C++ implementation (documents, state, expressions, layout, motion, tokens, effects, and draw lists) with a C API, also compiled to WebAssembly. | C++20, Node.js (wasm build) | spec (tests only), nlohmann/json, QuickJS, HarfBuzz (fetched) |
| [ooidget-native](https://github.com/Ooidget/ooidget-native) | Desktop host built on the core: canvas, windows, input, file access, toolkit, and the application host behind a C API (`ooidget_app.h`). | C++20 | core, spec (tests only) |
| [ooidget-swift](https://github.com/Ooidget/ooidget-swift) | Swift bindings for the desktop host, adapters for Apple frameworks, and tools for bundling an app's UI. | Swift 6, Node.js | core, native |
| [ooidget-web](https://github.com/Ooidget/ooidget-web) | Web runtime: runs the core as WebAssembly and renders via SVG (plus WebGPU for fields) in the browser, with a custom element and framework examples. | JavaScript | core (prebuilt copy committed), spec (tests only) |
| [ooidget-website](https://github.com/Ooidget/ooidget-website) | ooidget.org: the normative specification text, developer documentation, and live demos. | Markdown, JavaScript | core wasm and web runtime (prebuilt copies committed) |
| [ooidget-mcp](https://github.com/Ooidget/ooidget-mcp) | Model Context Protocol (MCP) server library and stdio server for exposing application tools. Does not depend on the core. | C++20 | nlohmann/json |

## Where the specification is

The normative specification text lives under `routes/spec/` in ooidget-website and is published at
<https://ooidget.org/spec>, with its change log in `routes/spec/changes.md`. Nothing in this repository defines
normative behavior on its own: the **conformance cases** encode expected outputs derived from the specification text,
and the **registry** lists the extension prefixes and names referenced by the Extensions chapter. There is no JSON
Schema.

## What "reference implementation" means

`ooidget-core` is a *reference* implementation in a practical sense only. Other repositories reuse it (the desktop host
links against it, and the web runtime and website ship its WebAssembly build), it is the first runtime to execute new
test cases, and informative notes in the specification occasionally refer to its behavior.

It is not the *definition* of Ooidget. Whenever the specification and the core disagree, the specification wins and the
difference is a bug in the core (known discrepancies are noted in the spec). Conformance test expectations are derived
from the specification text, never simply copied from what the core outputs. New cases are verified against more than
one runtime before merging; if a runtime disagrees, the specification text is reviewed rather than adjusting the test to
match the runtime. Using the reference core is not required for conformance—any implementation that passes the cases for
its profile conforms.

## Dependency graph

```mermaid
flowchart LR
  spec[ooidget-spec<br/>conformance, registry, Acid]
  core[ooidget-core<br/>C++ core, C API]
  native[ooidget-native<br/>desktop host]
  swift[ooidget-swift<br/>Swift binding]
  web[ooidget-web<br/>web runtime]
  site[ooidget-website<br/>ooidget.org, the spec text]
  mcp[ooidget-mcp<br/>MCP server]
  spec -. "cases, tests only" .-> core
  spec -. "cases, tests only" .-> native
  spec -. "cases, tests only" .-> web
  spec -. "dither tile header" .-> core
  core --> native --> swift
  core -- "wasm build, copied" --> web
  core -- "wasm build, copied" --> site
  web --> site
  site -. "normative text" .-> spec
```

A solid arrow shows a build or runtime dependency (`core --> native` means `native` builds against `core`). A dotted
arrow shows a test-only dependency or the normative text from which test cases are derived. `ooidget-mcp` is standalone;
applications link it alongside the host.

Two repositories vendor *copied* build artifacts rather than linking directly:

- `ooidget-web` keeps the core's JavaScript modules and WebAssembly build in `src/core/`. `node tools/sync-core.mjs`
  copies them from a local core checkout and wasm build directory, refusing builds that do not match the checkout
  (`ooidget-core.sources.json` records the commit and hashes of all input files). Pass `--check` to see if the vendored
  copy is out of date.
- `ooidget-website` keeps its own copies of `ooidget.js` and `layers.js` in `demo/`, along with a core wasm build in
  `demo/core/`. These are not managed by `sync-core.mjs` and do not record provenance, so they may differ from
  `ooidget-web` or lag behind `ooidget-core`.

## Checkout layout

Clone all repositories as siblings inside a single parent directory using their GitHub names. Each repository locates
its siblings relative to itself by default, and environment variables can override any path.

```
dev/
  ooidget-spec/        ooidget-core/       ooidget-native/    ooidget-swift/
  ooidget-web/         ooidget-website/    ooidget-mcp/
  build-core-wasm/     (created by the core wasm build; object files and output kept between runs)
  tools-emsdk/         (optional Emscripten SDK; otherwise emcc from PATH is used)
```

```sh
mkdir dev && cd dev
for r in spec core native swift web website mcp; do git clone https://github.com/Ooidget/ooidget-$r; done
```

You only need to clone the repositories required for what you are building (see the table above).

### Environment overrides

| Variable | Read by | Meaning | Default |
|---|---|---|---|
| `OOIDGET_CONFORMANCE` | core tests (native and wasm), native tests | Path to `ooidget-spec/conformance` (the directory containing `tests/`). If unset, native core conformance tests skip with a warning. | `../ooidget-spec/conformance` for the wasm runner; none for native tests |
| `OOIDGET_SPEC` | core wasm tests, web tests, native parity test | Path to the `ooidget-spec` checkout (for `acid/` and `conformance/`). | `../ooidget-spec` |
| `OOIDGET_CORE` | web (`tools/sync-core.mjs`, tests) | Path to an `ooidget-core` checkout, used for page modules and test runners. | `../ooidget-core` |
| `OOIDGET_WASM_BUILD` | web (`tools/sync-core.mjs`) | Path to the core wasm build directory. | `../build-core-wasm` |
| `OOIDGET_CORE_DIR` | native (CMake cache variable and `ooidget-swift/test.sh`), swift | Path to an `ooidget-core` checkout. | `../ooidget-core` |
| `OOIDGET_NATIVE_DIR` | swift (CMake variable, `host/patched.sh`, `test.sh`) | Path to an `ooidget-native` checkout. | `../ooidget-native` |

(`ooidget-swift/test.sh` builds the host from the *committed* `HEAD` of `native` and `core`, applies its own patches in
its build directory, and sets both `*_DIR` variables automatically.)

## Build order

Build repositories in dependency order; each repository's README covers exact build commands.

1. **spec**: nothing to build. Run `node --test tools/*.test.mjs` and `tools/check-generated.sh` (see CONTRIBUTING.md).
2. **core**: CMake, C++20 (`ooidget_core_tests`, with `OOIDGET_CONFORMANCE` pointing to `ooidget-spec/conformance`).
   Run `node wasm/build.mjs` to build the WebAssembly module with `emcc`; `wasm/tests/` runs both the conformance suite
   and the Acid test against it.
3. **native**: CMake with `OOIDGET_CORE_DIR`; builds the canvas, host, toolkit, and application host on top of the core.
4. **swift**: `./test.sh` builds the native host from committed sources with patches applied, then builds the Swift package.
5. **web**: using the wasm build from step 2, `node tools/sync-core.mjs` copies the core into `ooidget-web/src/core/`;
   `node --test tests/` runs the conformance suite against it.
6. **website**: serves the specification, docs, and demos (see above regarding `demo/core/`).

In short: **spec → core → native → swift**, and **core → wasm → web → website**. `ooidget-mcp` builds independently.

## Generated files

Do not edit generated files by hand; update the generator and re-run it. CI fails whenever a checked generated file is
out of date.

| Generated | In | By | Notes |
|---|---|---|---|
| `conformance/tests/paragraph.json` | spec | `python3 conformance/tools/plref.py` | Independent reference model of the Paragraph layout specification. |
| `conformance/tests/copy.json` | spec | `python3 conformance/tools/copyref.py` | Independent reference model of the Copy specification. |
| `conformance/tests/extensions.json` | spec | `node tools/registry.mjs` | Generated from `registry/extensions.json`; `--check` fails if out of date. |
| `conformance/data/dither-tile.json` | spec | `node conformance/tools/dither-tile.mjs` | Blue-noise tile (void-and-cluster, fixed seed). |
| `acid/*.json` (`acid.js` is hand-written) | spec | `node make.mjs` in `acid/` | Acid test page and components. |
| `examples/cluster/cluster.ooidget.json` | spec | `node make.mjs` in `examples/cluster/` | |
| `DitherTile.h` | core | `node conformance/tools/dither-tile.mjs --header <path>` in spec | Dither tile bytes exported as a C++ header. |
| `ooidget-core.js`, `.wasm`, `.sources.json` | core wasm build (`build-core-wasm/`) | `node wasm/build.mjs` in core | `.sources.json` records the commit and file hashes. |
| `src/core/*` | web | `node tools/sync-core.mjs` in web | Vendored copy of core modules and wasm build. |
| Painters compiled to C++ | native | `node tools/paintc.mjs <painters.json> <out.cpp>` | |
| `<Name>State` and `<Name>Command` Swift types | an app using swift | `node tools/swift-types.mjs <ui folder> <out.swift> <component>...` in swift | |
| `UI/<id>.bundle.json` | an app using swift | `node tools/pack.mjs` in swift | Packs an app's UI folder into a single bundle. |

The website also includes prebuilt demo assets (such as `.wasm` modules and packed chess board assets) built by tools
that are not published; see `ooidget-website/README.md` for details.

## Legacy names

Ooidget began inside a single application under the name *Ooidget UI*. Older identifiers are preserved wherever existing
code or downstream builds depend on them—renaming a CMake target, environment variable, or C++ namespace would break
callers. New code should use the `ooidget_` / `OOIDGET_` names below; legacy names remain supported.

| Legacy name | Where | What it is | Prefer |
|---|---|---|---|
| `ooidget_ui` (C++ namespace; library and target prefix) | core, native, mcp | Primary namespace and library target prefix. Sub-namespaces include `ooidget_ui::chrome`, `kit`, `platform`, `clipboard`, `crash`, `dialogs`, `paintrt`, `prim`, `skf`, `waveform`, `authoring`, `trace`, `wexpr`, and `motion`. | `ooidget_core`, `ooidget_host`, `ooidget_canvas` where available |
| `ooidget_ui` (canvas + toolkit), `ooidget_ui_widgets` (host + toolkit) | native | CMake `INTERFACE` aliases for the pre-split libraries so existing downstream builds continue to link. | `ooidget_canvas`, `ooidget_host`, `ooidget_toolkit`, `ooidget_app`, `ooidget_fields` |
| `ooidget_ui_kit`, `ooidget_ui_kit_tests`, `ooidget_ui_kit_sample` | native | UI chrome components, their tests, and sample executable. | unchanged |
| `ooidget_ui_tests`, `ooidget_ui_script`, `ooidget_ui_shell` | native | Toolkit tests, script engine library, and app `main()` shell (also `Ooidget::shell`). | unchanged |
| `ooidget_ui_win32ui`, `ooidget_ui_wayland_window`, `ooidget_ui_waveform`, `ooidget_ui_relight_link`, `ooidget_winui_trace` | native | Win32 API compatibility layer (`compat/win32/win32ui.h`, providing Win32 windows, messages, and shell calls on macOS and Linux), Wayland window test, waveform widget, relight-pass link test, and Windows UI trace tool. | unchanged |
| `ooidget_ui_resources(...)` | native | CMake function (`cmake/OoidgetResources.cmake`) for embedding app resources. | unchanged |
| `libooidget-ui.so.0`, `Ooidget::ui`, `Ooidget::shell`, `Ooidget::core`, `Ooidget.framework` | native, core | Shared build (`-D OOIDGET_SHARED=ON`): combines the native libraries into `libooidget-ui.so.0` (linking `libooidget-core.so.0`), exported CMake aliases, and the framework produced by `cmake --install`. | unchanged |
| `ooidget_ui_mcp_core`, `ooidget_ui_mcp` (alias `ooidget::mcp`) | mcp | MCP library and stdio server. | `ooidget::mcp` |
| `OOIDGET_UI_SCRIPT`, `OOIDGET_UI_WAVEFORM`, `OOIDGET_UI_SKIA_FRAME`, `OOIDGET_UI_SKIA_*`, `OOIDGET_UI_WAYLAND_MIN`, `OOIDGET_UI_WINDOW_ICONS`, `OOIDGET_UI_JSON_INCLUDE`, `OOIDGET_UI_ZIG`, `OOIDGET_UI_GLSLANG` | native | CMake options and variables for the script engine, waveform widget, Skia and Wayland builds, window icons, and fields tool paths. | unchanged |
| `OOIDGET_UI_GPU`, `OOIDGET_UI_GPU_LOG`, `OOIDGET_UI_GPU_FPS`, `OOIDGET_UI_GPU_SEGMENTS`, `OOIDGET_UI_GPU_SHOT`, `OOIDGET_UI_RENDERER`, `OOIDGET_UI_SCENE_LOG`, `OOIDGET_UI_SOFTWARE`, `OOIDGET_UI_SVG_CPU`, `OOIDGET_UI_BAKE_LOG`, `OOIDGET_UI_TRACE` | core, native | Renderer, logging, and tracing environment variables (`OOIDGET_UI_GL` is the corresponding CMake switch). | unchanged |
| `ooidget-ui:` prefix on stderr lines | native | Diagnostic log prefix printed by the native host (for example `ooidget-ui: swap chain ...` under `OOIDGET_UI_GPU_LOG`). | unchanged |
| `ooidget-cortex` (folder) | native | Directory of theme/look definitions and pipeline tools, currently kept inside `native`. | unchanged |
| `ooidget-ui`, `ooidget-ui-widgets` | prose, comments, native `kit/` | Former product name, and `ooidget-ui-widgets.js` (the old name of `ooidget-web`). | `ooidget-web` |
| `OOIDGET_app` and other lowercase `OOIDGET_name` extension names | registry (`legacy`) | Early extension spellings, still accepted on load; current names are uppercase (`OOIDGET_APP`). | `OOIDGET_APP` |

This table reflects a snapshot across the repositories (`ooidget_ui`, `OOIDGET_UI_`, and `ooidget-ui`); names scoped to a
single repository are documented locally there.

The C API (`include/ooidget.h` in `ooidget-core`) does not include a capability-discovery or self-test entry point. It
exposes only `oo_version`, document functions (`oo_document_*`, `oo_font_add`), widget functions (`oo_widget_*`), and
`oo_last_error`. Supported capabilities are tracked through the [extension registry](registry/extensions.json) and the
conformance suite instead.
