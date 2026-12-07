<p align="center"><img src="logo/ooidget.svg" width="96" alt="Ooidget"></p>

# Ooidget specification repository

Ooidget is an open specification for interactive UI, from a single knob to an entire application window. Components are
written once as data and render consistently on Windows, macOS, Linux, the web, iOS, and Android, with room for future
platforms.

An *ooid* is a grain that grows in layers around a nucleus; an Ooidget component is built as layers around its state.

## What this repository contains

This repository holds everything an implementation is tested against: the **conformance suite**, the **extension
registry**, the **Acid test**, examples, and the scripts that generate test cases. Implementations live in their own
repositories.

The **normative specification text** lives in `routes/spec/` in
[ooidget-website](https://github.com/Ooidget/ooidget-website) and is published at <https://ooidget.org/spec>, with its
revision history in `routes/spec/changes.md`. There is no JSON Schema for Ooidget documents; documents are validated by
a runtime's loader and by the conformance suite. Status: Editor's Draft 0.1.

## How the repositories fit together

See [ARCHITECTURE.md](ARCHITECTURE.md) for an overview of the repositories, checkout layout, environment variables,
build order, generated files, and legacy names.

## Layout

| Folder | Contents |
|---|---|
| [`conformance/`](conformance/README.md) | The conformance suite: `tests/` (JSON test cases), `app/` (application host cases and runner), `data/`, and `tools/` (generators for three test files and the dither tile). |
| `registry/` | `extensions.json`: the registry of extension prefixes and names. |
| `acid/` | The Acid test: a page of language tests and visual checks that shows red wherever a runtime fails. |
| `examples/` | Example components (an instrument cluster). |
| `tools/` | `registry.mjs` (validates the registry and generates its test cases), unit tests, and `check-generated.sh`. |
| `docs/` | Historical design notes such as [`effects-proposal.md`](docs/effects-proposal.md) (non-normative). |
| `logo/`, `LICENSES/` | The project logo (not licensed for reuse) and license texts. |

## Requirements

- Node.js 22 or newer (developed on 24) for the tools and tests.
- Python 3.8 or newer (standard library only) for the case generators.
- Optional code-quality tools (installed in CI): [`ruff`](https://docs.astral.sh/ruff/),
  [`lizard`](https://github.com/terryyin/lizard), [`prettier`](https://prettier.io) 3, and
  [`reuse`](https://reuse.software).

## Usage

Run these commands from the repository root.

**Validate the registry and generated test cases**

```sh
node tools/registry.mjs --check     # validate the registry and check that extensions.json cases are up to date
node --test tools/*.test.mjs        # run registry and docs tests
tools/check-generated.sh            # verify every generated file matches its generator output
```

Running `node tools/registry.mjs` without `--check` regenerates `conformance/tests/extensions.json`.

**Run the conformance suite against a runtime.** The suite consists of data files executed by a runtime. The reference
core runs it with `OOIDGET_CONFORMANCE=<this repository>/conformance ooidget_core_tests "[conformance]"` (and under
WebAssembly), and the web runtime runs it with `node --test tests/conformance.test.mjs`. See
[`conformance/README.md`](conformance/README.md) for the test case format and kinds. To run the application host cases
against a driver:

```sh
node conformance/app/run.mjs <runtime> <driver command...>      # see conformance/app/README.md
```

**Run the Acid test.** A runtime renders `acid/acid.json` and checks the output: any red indicates a failure. Both the
core's `wasm/tests/acid.test.mjs` and ooidget-native's parity test run it (set `OOIDGET_SPEC` to this directory). To
regenerate the Acid page and its components, run `cd acid && node make.mjs`.

**Examples.** `examples/cluster/index.html` displays an instrument cluster; `node make.mjs` in that folder builds
`cluster.ooidget.json`. Serve the folder over HTTP to view the page (for example, with `python3 -m http.server`).
*(Not verified when updating this README.)*

## Testing

```sh
node --test tools/*.test.mjs                                  # registry and docs tests
node tools/registry.mjs --check
tools/check-generated.sh                                      # verify generated files are up to date
ruff format --check conformance/tools && ruff check conformance/tools
lizard -C 15 -L 150 -w tools acid conformance examples        # enforce CCN <= 15 and length <= 150 lines
prettier --check tools/*.mjs acid/*.mjs acid/acid.js conformance/app/run.mjs conformance/tools/*.mjs examples/cluster/make.mjs
reuse lint
```

CI (`.github/workflows/ci.yml`) runs the same checks. See [CONTRIBUTING.md](CONTRIBUTING.md) for how to add test cases.

## Documentation

- [ARCHITECTURE.md](ARCHITECTURE.md): repositories, dependencies, and build order.
- [conformance/README.md](conformance/README.md) and [conformance/app/README.md](conformance/app/README.md): test case formats and runners.
- [CONTRIBUTING.md](CONTRIBUTING.md), [SECURITY.md](SECURITY.md), and [CHANGELOG.md](CHANGELOG.md).
- [docs/](docs/): historical design notes.
- The specification: <https://ooidget.org/spec>.

## License

MIT (`LICENSE`), copyright (c) 2026 Ooidget Contributors. The conformance tests, registry, Acid test, tools, and
examples are all MIT-licensed so anyone can implement Ooidget in any product. The logo (`logo/`) is not licensed for
reuse; it identifies the project, though using it to refer to Ooidget is fine. The fonts under `conformance/app/fonts/`
are JetBrains Mono under OFL-1.1 (`THIRD-PARTY.md`).
