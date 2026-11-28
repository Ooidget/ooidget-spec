# Third-party extensions: proposal

*Proposal, not yet specified or implemented.* The direction: the spec and the reference implementation let anyone
extend Ooidget the way we extend it ourselves, at two levels:

- **spec extensions**: new members, layer kinds, operations, effects, expression globals, written in documents;
- **code extensions (plugins)**: programs that implement them in the reference implementation and in the editor.

Our own extensions are the worked example: **Solid** (solid modelling, the planned `the solid-modelling repository`) and **the baker**
(`The baker`). The baker pre-renders any source, regular 2D components included, and also bakes Solid parts when
Solid is present. The baker therefore has an *optional* dependency on Solid. Both extensions are proprietary. Their specs and
implementations live outside the open spec, and the open spec only names them. A third party must be able to do the
same thing, by the same means.

This builds on two agreed roadmap steps, the *extension registry* and the *C ABI* (plan.md 4.2).

## 1. Where we are

What the published spec has today (`website/routes/spec/extensions.md`):

- Names are `PREFIX_name`. `OOIDGET` is ours, and other prefixes are "registered in the specification's repository",
  with no process given.
- `extensionsUsed` and `extensionsRequired` work as in glTF. A runtime refuses a document that requires an extension
  it lacks. An extension only in `extensionsUsed` is skipped.
- Fallbacks: unknown members are ignored, unknown layer kinds are skipped or draw `fallback`, unknown effects are
  skipped, and unknown host names draw `fallback`.
- **Extension modules**: an ECMAScript module named by `extensions.X.module`. Its default export registers
  `layer(kind, painter)`, `effect(type, painter)` and `renderer(name, renderer)` with a registry. A painter draws on a
  restricted Canvas 2D context. A runtime MAY provide the extension natively instead, with the same result.
- "Registered extensions" lists `OOIDGET_solids` and `OOIDGET_baked`, each with its own full page on the open site.

What the spec lacks: versions, dependencies between extensions, operations, expression globals, conformance cases of
an extension's own, a registry process, and a way to name an extension without publishing it.

Seams in the implementation today:

| Seam | Where | What it is |
|---|---|---|
| Host hooks | `ooidget-native/OoidgetHost.h` | `std::function` members: `drawUse`, `drawSlot`, `drawPrimitive`, `compiledPainter` (C++ only, not a stable ABI) |
| Compile-time the baker | `ooidget-native/CMakeLists.txt` and `CanvasGpu.cpp` | `if(TARGET ooidget_ui_bake)` links the baker into the core and defines `OOIDGET_UI_BAKE`. `CanvasGpu.cpp` then `#include "the baker.h"` to relight G-buffers. **The core depends on an extension at build time.** |
| The editor plugins | `ooidget-editor/EditorPlugin.h` | A DLL that exports `ooidgetUiEditorPlugin(PluginHost&)`, at `kPluginApi = 3` (oldest 2, append-only). It can register primitives, commands, kinds, library previews and native painters. The API is a C++ vtable with `std::function` and `nlohmann::json` across the boundary, so it only works with the same toolchain and STL. |
| The editor and the baker | `ooidget-editor` via `ooidget-mcp` | the baker is linked statically, not loaded as a plugin |
| The application and the baker | `the-instrument/CMakeLists.txt` | `add_subdirectory(the baker)`, which brings in the core. Fronts are baked ahead of time into `assets/bakes/bakes.pack`. |
| C ABI | `Ooidget/ooidget/include/ooidget.h` | `oo_document_*` and `oo_widget_*` on the Rust core. It has no plugin entry points, and `ooidget_c` over the C++ core does not exist yet. |
| Web | `ooidget-native/wasm/core.mjs` | Loads one Emscripten module by `import()`. It cannot load a second module. |

Three gaps follow from this table:

- the core depends on the baker through an `#ifdef`;
- The editor's plugin API is not stable across toolchains;
- the web cannot load plugins at all.

## 2. Principles

1. **The core never depends on an extension.** It does not know any extension's name, does not include an
   extension's header, and has no `#ifdef` for one. Everything an extension does goes through the registry. A CI
   build of the core with no plugins at all must pass the full conformance suite.
2. **One contract, two transports.** A plugin registers the same things through the same C ABI, natively as a shared
   library and on the web as a wasm module. Where the web's own technology is the right tool (WebGPU, Canvas 2D), a
   plugin can be an ECMAScript module that registers through the same registry.
3. **Ours is no different from theirs.** Solid and the baker use only the public registry, the public C ABI and the public
   naming process. If the baker needs a hook that isn't public, we add it to the public hook set.
4. **Absence is defined.** Every extension point has a fallback, so a document stays viewable without the plugin,
   unless it says it requires the extension.
5. **The open spec names but does not define proprietary extensions.** Their definition, conformance cases and plugin
   ship privately.

## 3. Spec extensions

### 3.1 Names

- The form stays `PREFIX_name`. `PREFIX` is uppercase ASCII letters and digits, 2 to 16 characters, and starts with a
  letter. `name` is lower snake case.
- Prefixes come in three tiers:
  - `OOIDGET_`: extensions the open spec defines. Each is ratified, fully specified, and has conformance cases in the
    open suite.
  - `EXT_`: multi-vendor extensions with an open definition. These are candidates for `OOIDGET_`.
  - **vendor prefixes**: one per organisation, registered (`ACME_`, and ours, see decision D1). The vendor owns every
    name under its prefix.
- Reverse-domain names (`com.acme.gauges`) are not used in documents, because they don't fit the existing
  `PREFIX_name` keys. A registry entry records the owner's domain, so the two map one to one. Plugin package ids
  (section 4.2) do use reverse-domain names, because those are file names and not document keys.
- Names inside an extension: a layer `kind`, an operation, an effect `type`, an event, or an expression global, is the
  extension name, or the extension name followed by `.` and a suffix (`ACME_gauges.needle`). This rule exists today for
  layer kinds and is extended to all of them. A runtime MUST reject a registration outside the registering extension's
  own names.

### 3.2 Versions

- Each extension has a version, `MAJOR.MINOR`. A minor version only adds. A major version may break compatibility, and
  it gets a new name (`ACME_gauges2`) only when documents of both versions must coexist. Otherwise it keeps the same
  name with a new major version.
- A document declares versions. `extensionsUsed` and `extensionsRequired` keep their current form, a list of names,
  which means "any version". Each entry MAY instead be an object:

```json
"extensionsUsed": [
  { "name": "VENDOR_solid", "version": "1.2" },
  { "name": "VENDOR_bake",  "version": "1.0" }
],
"extensionsRequired": ["VENDOR_solid"]
```

- Here `version` is the minimum version, read as "1.2 or a later 1.x". A runtime that supports a lower minor version,
  or a different major version, treats the extension as unsupported for this document. Per the spec's version rule,
  a string entry and an object entry with no version mean the same thing.

### 3.3 Dependencies between extensions

An extension's definition is in its registry entry for open extensions and in its private spec for proprietary ones.
It declares its dependencies, each with a minimum version, in two kinds:

- `requires`: the extension cannot work without the dependency.
- `enhances`: an **optional dependency**. The extension works alone and gains capabilities when the other extension
  is present. The baker `enhances` Solid 1.0.

An enhancement is stated as named **features**. For example, `VENDOR_bake` defines the feature
`VENDOR_bake.solid`, which bakes Solid parts and is active only when `VENDOR_solid >= 1.0` is supported. An extension
can add capabilities to another one only through such features. It registers them into that extension's own
extension points (4.1). For example, the baker registers a Solid `render_target`, and Solid exposes that point for any
extension that enhances it.

The rules for documents and runtimes:

1. **Closure.** A document that uses an extension also lists its `requires` dependencies in `extensionsUsed`. It lists
   an `enhances` dependency only when the document actually uses that dependency, such as a baked Solid part.
   Validators check this when the graph is known to them, and a runtime adds missing dependencies itself.
2. **Required propagates through `requires` only.** If an extension is required, its `requires` dependencies are
   required too. Its `enhances` dependencies are not.
3. **Support is transitive through `requires` only.** A runtime supports an extension only if it supports every
   `requires` dependency at the declared versions. If an `enhances` dependency is missing, the extension is still
   supported, with the dependent features off.
4. **Features are reported.** A runtime's support is an extension plus its active features. A document MAY list
   required features (`{ "name": "VENDOR_bake", "version": "1.0", "features": ["VENDOR_bake.solid"] }` in
   `extensionsRequired`). Data that needs an inactive feature falls back as if its extension were absent.
5. **Fallbacks run outermost first.** When an extension or feature is unsupported, what it adds falls back as usual.
   The same happens independently for each link in the chain. When an object carries data for several extensions,
   the runtime uses the most capable one it supports and falls back past the rest.
6. **No cycles in `requires`.** A cycle of `requires` is invalid, and the registry refuses it. Two extensions MAY
   enhance each other.
7. **Order.** `requires` dependencies initialise first. Between two extensions where one enhances the other, the
   enhanced one initialises first, so its extension points exist when the enhancing one registers into them. If
   enhancement runs both ways, the registry resolves it by deferring each one's feature registrations to a second
   pass (`on_peer_ready`, 4.1).

**Worked example 1: a 2D component that is baked.** A meter drawn with plain layers carries `VENDOR_bake` frames. It
uses only `VENDOR_bake`:

| Runtime has | It draws |
|---|---|
| The baker | the baked frames |
| no the baker | its layers, live. A bake is always optional over a source that the runtime can render (as `baked.md` says today). |

**Worked example 2: a knob front with baked Solid parts.** The document uses `VENDOR_solid` (the part's profile,
extrude and materials) and `VENDOR_bake` (its frames at 64 angles, made through the `VENDOR_bake.solid` feature):

| Runtime has | It draws |
|---|---|
| Solid and the baker | the baked frames, the cheap path. It MAY render live from Solid instead, and the editor can re-bake. |
| The baker only | the baked frames. Showing frames needs no Solid. Re-baking the part is unavailable, because `VENDOR_bake.solid` is inactive. |
| Solid only | the part rendered live from its solid description. The baker's data is ignored. |
| neither | the layer's `fallback`, for example an `image` of the knob at rest |

In the case "the baker only", the Solid data is ignored, as an unknown member is.

### 3.4 What an extension can add

| Extension point | Spec form | Fallback when unsupported |
|---|---|---|
| Members on a known object | `extensions.PREFIX_name.{...}` on that object | ignored |
| Layer kinds | `"kind": "PREFIX_name[.sub]"` | the layer's `fallback`, or skipped |
| Operations (on shapes and solids: boolean, offset, extrude, and so on) | an operation entry `{ "op": "PREFIX_name.sub", ... }` in an operation list | the operation is skipped, and the shape is used as it was before it. An operation MAY carry `fallback`, a precomputed result (a path, or an image for solids). |
| Effects | `"type": "PREFIX_name[.sub]"` | skipped |
| Expression globals and functions | `PREFIX_name.fn(...)` in an expression | A call to an unknown extension function evaluates to `null`, and the expression goes on as it does with `null` today. A member or layer that depends on it uses its default value. |
| Events | `on: "PREFIX_name.sub"` | never fired |
| Renderers (whole components) | `"renderer": "PREFIX_name"` | the component's layers are drawn |
| Host-drawn names | unchanged | unchanged |

The spec needs these new pieces:

- a generic **operation list** grammar, where it doesn't already exist for an object;
- the **null-on-unknown-call** rule for expressions;
- operation fallbacks.

### 3.5 Conformance of an extension

- An extension's conformance cases use the core suite's format (documents, inputs, expected state, reference images,
  the same tolerances). They live with the extension's definition: in the open suite for `OOIDGET_` and `EXT_`, and
  privately for vendor extensions.
- A runtime's claim names its profile plus extensions with versions: "Ooidget 0.2 Interactive + VENDOR_solid 1.2 +
  VENDOR_bake 1.0".
- **Every** extension also has *fallback cases* in the open suite, generated from its registry entry. A document that
  uses the name must render exactly as its fallback does on a runtime that lacks the extension. These cases need no
  definition at all, so proprietary names get them too.
- The core suite runs on a runtime built with **no plugins**. This is how principle 1 is tested.

### 3.6 The public registry

- It lives in the spec repository as `registry/extensions.json` (schema-checked), and the site renders it as a page.
  It replaces "Registered extensions" in `extensions.md`.
- A prefix entry holds the prefix, the owner, the owner's domain, a contact, and the date.
- An extension entry holds:
  - its name;
  - its status: `ratified`, `draft` or `vendor`;
  - its latest version;
  - its dependencies with versions;
  - the extension points it uses (layer kinds and the like);
  - its fallback behaviour in one line;
  - its licence: `open` or `proprietary`;
  - an optional definition URL.
- **For proprietary extensions no definition is required**: the name, owner, dependencies and fallback line are
  enough. Their purpose is to avoid collisions and let validators know the dependency graph.
- Process: anyone opens a pull request to register a prefix, and a maintainer checks for a collision. Names under a
  prefix need no review, but registering them is recommended. Promotion from vendor to `EXT_` to `OOIDGET_` needs an
  open definition, conformance cases, and two independent implementations.

## 4. Code extensions (plugins)

### 4.1 The plugin ABI

This is a C header, `ooidget_plugin.h`, published with `ooidget_c`, the C ABI over the C++ core. It is plain C, so a
plugin can be built with any compiler or language that produces C-compatible symbols.

**Entry point.** A plugin exports one symbol:

```c
OO_EXPORT const OoPluginInfo* oo_plugin_query(uint32_t host_abi_major);
OO_EXPORT int oo_plugin_init(const OoHost* host, OoRegistry* registry);
OO_EXPORT void oo_plugin_shutdown(void);
```

- `OoPluginInfo` is static data:
  - ABI version (major/minor);
  - package id and version;
  - extensions implemented (name + version);
  - dependencies, each with an extension name, a minimum version, and `requires` or `enhances`;
  - its features and the dependencies each one needs;
  - capabilities requested;
  - thread model.
- `oo_plugin_query` returns NULL if it cannot serve that host ABI major; it MUST NOT allocate or call the host.
- `oo_plugin_init` registers and returns 0, or an error code; it MUST NOT draw.

**Versioning.**
- The ABI has a major and a minor version.
- Every struct starts with `uint32_t size`, and tables of functions are append-only within a major version. A host
  calls a function only when `size` covers it. This is how the editor's `kPluginApi` already works, carried over to C.
- A new major version is a new set of symbols. A host may support two majors side by side for a while.

**What a plugin can register.** Each registration is checked against the plugin's own names (3.1):

| `OoRegistry` call | Registers | Used by |
|---|---|---|
| `layer_kind(name, vtbl)` | measure, draw, hit, and changes of state for a layer kind | core |
| `renderer(name, vtbl)` | the whole-component draw and hit described in the spec | core |
| `effect(name, vtbl)` | an effect painted over the shape it is on | core |
| `operation(name, vtbl)` | a shape or solid operation, `apply(inputs, params) -> outputs` | core and Solid |
| `expr_function(name, arity, fn)` | a pure expression function on values, which must be deterministic | core |
| `slot_renderer(name, vtbl)` / `primitive(name, vtbl)` | host-drawn names that a plugin offers to any host | hosts |
| `importer(mime/ext, fn)` / `exporter(mime/ext, fn)` | file formats in and out (glTF, SVG, and so on) | the editor and tools |
| `command(name, fn)` | a JSON-in/JSON-out command (pipe, MCP, RPC) | the editor and hosts |
| `editor_tool(desc)` / `editor_panel(desc)` / `editor_kind(desc)` | editor tools, panels and component kinds. A panel is an Ooidget component plus commands, not native UI. | the editor only |
| `gpu_pass(name, vtbl)` | an optional GPU stage for a renderer (relight, shadow), with a CPU path required | core's canvas |
| `extension_point(name, schema)` | a point of the plugin's own that other plugins may register into (Solid's `render_target`) | other plugins |
| `contribute(ext_point, vtbl)` | a registration into another extension's point. It is allowed only for an extension this plugin `requires` or `enhances`, and only when that extension is present. | other plugins |
| `on_peer_ready(ext, fn)` | a callback once an enhanced extension has initialised. Used for mutual enhancement. | plugins |
| `peer(ext)` | the version and the public function table of another loaded extension, or NULL. A plugin calls only what the other one exposes, through the ABI. | plugins |

**Values across the boundary.**
- Values are JSON text (UTF-8) or a small tagged `OoValue` (null, bool, number, string, array, object) for hot paths,
  such as expression functions.
- No STL types, `nlohmann::json`, or exceptions cross the boundary. An exception that escapes is a bug, and the host
  catches it at the shim.

**Drawing.**
- Drawing goes through `OoCanvas`, a vtable of the core's display-list operations: paths, fills, gradients, images,
  text runs, clip, transform. This is the same list the core already draws natively and that the web turns into SVG.
- A plugin's drawing therefore looks the same on every backend, and is recorded, so it can be cached, baked and
  diffed. A plugin may also hand back pixels, as `image(rgba, w, h)`, and the core treats them as an image.
- Live GPU work is done only through `gpu_pass`, with an opaque device handle that the host provides when it has one.

**Memory ownership.**
- Whoever allocates, frees. Strings and buffers that the host passes to a plugin are borrowed for the duration of the
  call.
- When a plugin returns data, it returns it through a host-provided `OoBuffer` that the host allocates. Long-lived
  plugin objects are opaque handles with a `release` call in their vtable.
- There are no shared allocators. That is the main thing `EditorPlugin.h` gets wrong today.

**Threading.**
- `OoPluginInfo.threads` declares the plugin's threading model:
  - `main`: all calls come from the UI thread;
  - `any`: the plugin is reentrant;
  - `worker`: long jobs are posted.
- Long work (a bake, a tessellation) uses `host->job_submit`, with progress and cancellation, and never blocks the
  calling thread.
- `draw` is called on the render thread with immutable inputs. Registration happens only during `init`.

**Errors and diagnostics.**
- Every call returns an `OoStatus`.
- A plugin logs through `host->diagnostic` into the spec's Diagnostics channel.
- If a plugin faults, the host disables it and that extension falls back, so the document stays up.

### 4.2 Packages, discovery, loading

- **Package.** A plugin is distributed as a folder or archive, `com.vendor.name-1.2.0.ooplugin`, containing:
  - `plugin.json` (manifest);
  - native libraries per platform (`win-x64/`, `mac-arm64/`, `linux-x64/`);
  - `web/plugin.wasm` and/or `web/plugin.js`;
  - optionally, the extension's private spec and conformance cases;
  - a signature file.
- **The manifest** repeats `OoPluginInfo`, so a host can list a plugin without loading its code. It adds:
  - a display name and icon;
  - the licence;
  - the capabilities requested;
  - the editor contributions.
- **Discovery.** Roots are searched in order:
  1. the project's own `plugins/` folder;
  2. the user's plugin folder;
  3. the system plugin folder;
  4. paths the host adds itself (the application bundles its plugins).

  If the same package id is found twice, the highest compatible version wins, and the host logs the duplicate.
- **Resolution.**
  1. The host reads the manifests.
  2. It builds the dependency graph from extension names and versions.
  3. It drops packages whose `requires` dependencies can't be satisfied, saying which one is missing. It turns off
     the features whose `enhances` dependencies are missing, and lists them as inactive with the reason.
  4. It sorts the rest topologically by `requires`, then by `enhances` (rule 7 of 3.3). Solid initialises before the baker,
     when both are present, and shuts down after it.
  5. One package provides each extension. If several qualify, the host picks a provider (D6).
- **On demand.** A document's `extensionsUsed` selects which installed plugins load. A host can preload plugins
  instead (the editor does).
- **No document-driven fetching of native code.** A document's `module` URL (today's spec) may point only to a
  sandboxed web or wasm module (4.4). A runtime never downloads native code because a document names it.

### 4.3 Capabilities and sandboxing

- A plugin declares its capabilities, and the host grants them. Anything not granted is not reachable:
  - `draw` (implicit);
  - `gpu`;
  - `assets.read` (through the host's resolver only);
  - `fs.project` (read and write in the open project);
  - `fs.user` (with a picker);
  - `net` (allowed origins listed);
  - `jobs`;
  - `editor.ui`;
  - `commands`;
  - `clock` (needed for anything not deterministic).
- **The default grant matches today's extension modules**: draw, assets through the host, nothing else.
- **Native code can't be sandboxed in-process.** The host shows the requested capabilities and the signer before
  trusting a package, and the trust is remembered per package id and signer. Hosts MAY run untrusted native plugins
  out of process, over the same ABI marshalled as messages, at the cost of speed (D7).
- **wasm plugins are sandboxed by construction.** They import only the host functions their grant covers, and memory
  is per instance.
- Determinism: anything a document renders through a plugin must give the same pixels for the same inputs. The `clock`
  and `net` capabilities mark a plugin as not deterministic for baking and conformance.

### 4.4 The web

- **The same plugin compiled to wasm.**
  - The ABI's functions become wasm imports and exports with the same names.
  - The core (one wasm module) instantiates each plugin as a separate module. It passes `OoHost` and `OoRegistry` as
    imports, and copies values between linear memories (JSON text or `OoValue` encoding).
  - Emscripten's dynamic linking is not used. Separate instances keep plugins isolated and mean a plugin is not tied
    to the core's build.
  - `core.mjs` grows a `loadPlugin(url | bytes)` that resolves dependencies as section 4.2 does.
- **Web-native plugins.** A plugin can be an ECMAScript module that registers through the same registry, the one the
  spec's extension modules already define, extended with operations, expression functions and versions. It suits work
  where the browser's own technology is the right tool: WebGPU passes, Canvas 2D painters, video. Its drawing is
  delivered to the core as display-list operations or as images, so the page stays SVG and HTML, and the logic stays
  in C++ for anything the core decides (layout, state, hit).
- **The rule that ties the transports.** A package MAY ship native, wasm and JS builds. They must pass the same
  conformance cases, as the spec already requires of a native implementation and its module.
- **Loading.** The host or page loads plugins explicitly. A document's `module` loads only sandboxed web or wasm
  plugins, with the default grant, and only from the document's own origin or the host's allow-list.
- **Plain web tech goes first** in documentation and examples. CanvasKit-style rendering through a plugin is not a
  path we recommend.

### 4.5 The editor

- **Plugins screen.** It lists the installed packages from their manifests:
  - name, version and signer;
  - the extensions provided;
  - dependencies, with their status;
  - capabilities requested versus granted;
  - status: loaded, disabled, failed, or missing a dependency.

  From the screen a user can enable or disable a plugin, grant capabilities, open its folder, and see its diagnostics.
- **Per project.** The project records which extensions it uses, with versions. Opening a project that uses an
  extension with no provider shows a banner naming it, from the registry entry, and draws fallbacks. Editing that
  extension's data is off, but the data is kept untouched on save.
- **Contributions** appear in the editor's existing places:
  - layer kinds in the add-layer menu;
  - operations in the operation list;
  - tools in the tool pill;
  - panels as Ooidget components in the panel set;
  - importers and exporters under File;
  - commands in MCP and the pipe.

  They are labelled with the plugin they come from.
- **`EditorPlugin.h` migration.** API 3 becomes a C++ convenience wrapper, header-only, over `ooidget_plugin.h`.
  Existing plugins are recompiled against it unchanged. The old DLL entry point keeps loading for one release, with a
  deprecation diagnostic.

### 4.6 Dogfooding: Solid and the baker as the first plugins

| Today | Through the public interface |
|---|---|
| `ooidget-native` links `ooidget_ui_bake` and `#ifdef OOIDGET_UI_BAKE` in `CanvasGpu.cpp` | The relight and shadow shader moves into the baker's package as `gpu_pass("VENDOR_bake.relight")`, with its CPU path (`bake::shade`). The core loses the link, the define and the include. A core-only CI job proves it. |
| Solid planned as a library | The `com.vendor.solid` package provides `VENDOR_solid`. It registers the solid layer kind, the operations (extrude, revolve, boolean, fillet, with SMLib's terms), the solid expression functions, the glTF importer and exporter, and the editor's draw-flow tools. |
| The baker linked into the editor through `ooidget-mcp`, and into the application through `add_subdirectory` | The `com.vendor.bake` package provides `VENDOR_bake`, which `enhances` `VENDOR_solid >= 1.0`. It registers the following, which work alone: the baked renderer (frames and layers), baking of any component that the core can draw, the bake commands, the bake panel, and the `.pack` reader and writer. When Solid is present, its `VENDOR_bake.solid` feature uses `contribute("VENDOR_solid.render_target", ...)` and the solid tracer, so Solid parts can be baked. The editor loads it from the plugin folder. The application bundles both packages and adds their path. It keeps baking fronts ahead of time, and at run time needs only the baker. |
| The baker's MCP tools are the editor built-ins | registered `command`s |
| Web runtime shows bakes through its own code | The same the baker package's `web/plugin.wasm`, or a JS renderer for frame playback, which is just images |

Static linking stays allowed for shipping. A host may link a plugin into its binary and register it at start-up
(`oo_plugin_register_static(&info, init)`). That way the application needs no DLL search, and the plugin still goes through
the same entry points and checks.

## 5. Licensing and IP boundary

- **The open spec** (CC BY) holds the mechanism, the registry, and every `OOIDGET_` and `EXT_` definition.
- **A proprietary extension** has, in public, only its registry entry: name, owner, dependencies, extension points
  used, and a one-line fallback. Its spec, conformance cases and plugin ship privately, under the vendor's licence.
- **The ABI headers** (`ooidget_plugin.h`, `ooidget_c`) are under a permissive licence, so building a plugin against
  them never makes the plugin AGPL. This needs a licensing decision, because the runtimes are AGPL or commercial (D3).
- **Our own case.** Solid and the baker become vendor-prefixed and proprietary. The public site today publishes full
  `OOIDGET_solids` and `OOIDGET_baked` pages, which contradicts that, so this must be decided (D1, D2).

## 6. Security

- **Untrusted by default.** A plugin from a document or an unknown signer gets the default grant on the web and is not
  loaded natively.
- **Signed packages.** A detached signature covers the manifest and every file's hash. The signer's identity is shown,
  and trust is recorded per package id and signer. A new version from the same signer keeps its grants unless it
  requests new capabilities. A changed signer resets them.
- **Capability declarations** are in the manifest, are checked when a call is made (wasm imports, host-side checks in
  the native shim), and are shown before granting.
- **Sandboxed placement.** Native plugins can run out of process, and wasm and JS plugins in their own instance or
  worker.
- **No escalation through names.** A plugin can't override built-ins or another extension's registrations (spec rule,
  enforced by the registry).
- **Fault isolation.** A plugin that faults or times out is disabled for the session, and its extension falls back.

## 7. Phased plan

1. **Spec text.** Versioned `extensionsUsed` entries, dependencies with their closure, required and fallback rules,
   operations, expression functions with null-on-unknown, the registry format, and fallback conformance cases.
   Replace "Registered extensions" with the registry page. Tests: schema cases, plus fallback cases for every listed
   name.
2. **Core decoupling.** Remove `OOIDGET_UI_BAKE` from the core, with a generic `gpu_pass` hook behind the C++
   registry. Add a core-only CI build that runs the full conformance suite with no plugins.
3. **`ooidget_c` and `ooidget_plugin.h`.** The C ABI over the C++ core, the registry calls, and the static
   registration path. Tests: a sample plugin in C (an `EXT_sample` layer kind and expression function), with the same
   cases passing natively.
4. **Solid as a plugin**, the first package through the ABI, statically registered in the editor.
5. **The baker as a plugin** that works alone and enhances Solid. The dependency resolution and its fallbacks are tested
   for all four combinations of Solid and the baker. The application moves to bundled
   packages.
6. **Web transport.** `loadPlugin` for wasm plugins in `core.mjs` and versioned JS modules. Tests: the sample and the baker's
   frames renderer pass the same cases on the page.
7. **The editor plugins screen**, manifests, capability grants, and `EditorPlugin.h` turned into a wrapper.
8. **Packages and signing**, plugin roots, trust store, and out-of-process host (if D7).
9. **Open registry for third parties.** The process documentation and a published example plugin.

## 8. Decisions for you

| # | Decision | Recommendation |
|---|---|---|
| D1 | Our prefix for proprietary extensions. Keep `OOIDGET_` for Solid and the baker, or use a vendor prefix? | **A vendor prefix** (for example the company's name), and keep `OOIDGET_` for open, ratified extensions only. Otherwise third parties can't tell what is open. |
| D2 | What to do with the public `solids.md` and `baked.md` pages | **Withdraw them** from the open site into Solid's and the baker's private specs, leaving registry entries. If any part should stay open (say frame playback), split it out as `OOIDGET_frames`. |
| D3 | The licence of `ooidget_plugin.h` and `ooidget_c` headers | **MIT, with an explicit linking exception** in the runtime licence for plugins, so proprietary plugins are possible for everyone. |
| D4 | the baker's packaging: one package with the optional `VENDOR_bake.solid` feature, or a separate playback-only runtime package for shipping apps | **One extension, one package**, with the feature `enhances` Solid. Also offer a slim build for apps (playback only, no tracer). That is a build choice, not a second extension. |
| D5 | Document version syntax: a minimum `MAJOR.MINOR`, or semver ranges | **Minimum `MAJOR.MINOR`**, as glTF and Vulkan do. Ranges add little and complicate validators. |
| D6 | Several providers for one extension | **One active provider per extension.** The highest version wins, and the user can pin a provider in the editor. |
| D7 | Untrusted native plugins | **In-process only when signed and trusted.** Otherwise out of process, or refused. Build the out-of-process host in phase 8, not earlier. |
| D8 | May a document's `module` load code? | **Only sandboxed wasm or JS, with the default grant, from the same origin or an allow-list.** It never loads native code. |
| D9 | Value encoding across the ABI | **JSON text for registration and commands, `OoValue` for hot paths** (expressions, draw inputs). A binary format can come later if profiling demands it. |
| D10 | The Rust `Ooidget/ooidget` C ABI | **Freeze it.** The plugin ABI is specified once, against `ooidget_c` over the C++ core. |

## Appendix A (informative): prior art

The normative sections name standards only. These designs informed the proposal:

- **glTF 2.0 extensions.** `extensionsUsed`/`extensionsRequired`, the KHR/EXT/vendor prefix tiers, a public registry
  of names with promotion between tiers.
- **Vulkan.** Instance and device extensions with versions and dependencies. Layers loaded by a loader from manifests
  without loading code, and append-only structs with `sType`/`pNext`.
- **OpenFX.** A plain C plugin ABI with property sets, suites fetched by name and version, and the host owning memory.
- **VST3 and CLAP.** CLAP's C ABI with versioned extensions queried by id, thread-safety rules per call, and host-owned
  buffers. VST3's split between processor and editor, which echoes the split between core and the editor.
- **LV2.** Plugins described by data before loading, and extensions identified by URI.
- **Browser extension manifests (WebExtensions).** Declared permissions shown before install, and per-origin host
  permissions.
- **WebAssembly component model and WASI.** Interfaces described in WIT, and capability-based imports. A candidate for
  describing the wasm transport of this ABI later.
- **Code signing for package ecosystems** (Sigstore-style signing of a manifest of hashes).
