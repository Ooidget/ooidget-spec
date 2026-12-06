<p align="center"><img src="logo/ooidget.svg" width="96" alt="Ooidget"></p>

# Ooidget specification repository

Ooidget is an open specification for interactive UI, from a single knob to a whole app's chrome, written once as data
and drawn alike on Windows, macOS, Linux, the web, iOS and Android, with room for new devices later.

An *ooid* is a grain that grows as layers around a nucleus; an Ooidget component is layers drawn around its state.

## What it is

This repository holds what an implementation is checked against: the **conformance suite**, the **extension registry**,
the **Acid test**, examples, and the tools that write the generated cases. Implementations live in their own
repositories.

The **normative text** is not here. It is the set of pages under `routes/spec/` in
[ooidget-website](https://github.com/Ooidget/ooidget-website), published at <https://ooidget.org/spec>, with its version
history in `routes/spec/changes.md` there. There is no JSON Schema: a document is checked by a runtime's loader and by
the conformance cases. Status: Editor's Draft 0.1.

## Where it fits

[ARCHITECTURE.md](ARCHITECTURE.md) says how the repositories fit together, the checkout layout, the environment
overrides, the build order, what is generated where, and the legacy names.

## Layout

| Folder | What |
|---|---|
| [`conformance/`](conformance/README.md) | The conformance suite: `tests/` (JSON cases), `app/` (cases of the application host interface, with a runner), `data/`, `tools/` (the generators of three case files and the dither tile). |
| `registry/` | `extensions.json`: the registry of extension prefixes and names. |
| `acid/` | The Acid test: a page of language tests and picture checks, red where a runtime is wrong. |
| `examples/` | Example components (an instrument cluster). |
| `tools/` | `registry.mjs` (checks the registry, writes its cases) and its tests; `check-generated.sh`. |
| `docs/` | Design notes: [`effects-proposal.md`](docs/effects-proposal.md) and the others are historical, not normative. |
| `logo/`, `LICENSES/` | The logo (not licensed for reuse) and the licence texts. |

## Requirements

- Node.js 22 or newer (developed on 24), for the tools and tests.
- Python 3.8 or newer, standard library only, for the case generators.
- To check the code: [`ruff`](https://docs.astral.sh/ruff/), [`lizard`](https://github.com/terryyin/lizard),
  [`prettier`](https://prettier.io) 3 and [`reuse`](https://reuse.software), all optional (CI installs them).

## Usage

Run commands from the repository root.

**Check the registry and the generated cases**

```sh
node tools/registry.mjs --check     # the registry is valid, and extensions.json (cases) is current
node --test tools/*.test.mjs                  # the registry's tests
tools/check-generated.sh            # every generated file is what its generator writes now
```

`tools/registry.mjs` without `--check` writes `conformance/tests/extensions.json`.

**Run the conformance suite on a runtime.** The suite is data; a runtime runs it. The reference core runs it as
`OOIDGET_CONFORMANCE=<this repository>/conformance ooidget_core_tests "[conformance]"` (and as WebAssembly), and the web
runtime with `node --test tests/conformance.test.mjs`. The format of a case and the kinds are in
[`conformance/README.md`](conformance/README.md). To run the application host cases against a driver:

```sh
node conformance/app/run.mjs <runtime> <driver command...>      # see conformance/app/README.md
```

**Run the Acid test.** A runtime renders `acid/acid.json` and compares what it draws with the page's checks: any red is
a failure. The core's `wasm/tests/acid.test.mjs` and ooidget-native's parity test run it (set `OOIDGET_SPEC` to this
folder). To regenerate the page and its components: `cd acid && node make.mjs`.

**Examples.** `examples/cluster/index.html` shows an instrument cluster; `node make.mjs` in that folder writes
`cluster.ooidget.json`. Open the page from a web server that serves the folder (for example `python3 -m http.server`).
*(Not run for this README.)*

## Test

```sh
node --test tools/*.test.mjs                                  # registry tests
node tools/registry.mjs --check
tools/check-generated.sh                            # generated files current
ruff format --check conformance/tools && ruff check conformance/tools
lizard -C 15 -L 150 -w tools acid conformance examples   # no function over CCN 15 or 150 lines
prettier --check tools/*.mjs acid/*.mjs acid/acid.js conformance/app/run.mjs conformance/tools/*.mjs examples/cluster/make.mjs
reuse lint
```

CI (`.github/workflows/ci.yml`) runs the same. [CONTRIBUTING.md](CONTRIBUTING.md) explains how to add a case.

## Documentation

- [ARCHITECTURE.md](ARCHITECTURE.md): the repositories and how they fit.
- [conformance/README.md](conformance/README.md) and [conformance/app/README.md](conformance/app/README.md): the cases.
- [CONTRIBUTING.md](CONTRIBUTING.md), [SECURITY.md](SECURITY.md), [CHANGELOG.md](CHANGELOG.md).
- [docs/](docs/): historical design notes.
- The specification: <https://ooidget.org/spec>.

## Licence

MIT (`LICENSE`), copyright (c) 2026 Ooidget Contributors: the conformance tests, the registry, the Acid test, the tools
and the examples, so that anyone may implement Ooidget, in any product. The logo (`logo/`) is not licensed for reuse: it
identifies the project; using it to refer to Ooidget is welcome. The fonts under `conformance/app/fonts/` are JetBrains
Mono, OFL-1.1 (`THIRD-PARTY.md`).
