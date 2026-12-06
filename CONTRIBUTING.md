# Contributing

Thanks for helping. This repository holds the conformance suite, the extension registry and the Acid test of
[Ooidget](https://ooidget.org); [ARCHITECTURE.md](ARCHITECTURE.md) says how it relates to the implementations. The
specification's text is in [ooidget-website](https://github.com/Ooidget/ooidget-website) (`routes/spec/`): a change to
what a runtime must do starts there, and its cases follow here.

## Setup

Node.js 22 or newer and Python 3.8 or newer. For the checks below, `pip install ruff lizard reuse` and
`npx prettier@3` (or an installed prettier 3). No dependencies are installed for the tools themselves.

Implementations run this suite from a checkout beside them: clone the repositories you work on into one folder, as
[ARCHITECTURE.md](ARCHITECTURE.md#checkout-layout) shows; `OOIDGET_SPEC` and `OOIDGET_CONFORMANCE` point a runtime at
another place.

## Before you send a change

```sh
node --test tools/*.test.mjs                 # registry tests
node tools/registry.mjs --check
tools/check-generated.sh           # every generated file is current (a minute or two: the paragraph model is slow)
ruff format --check conformance/tools && ruff check conformance/tools
prettier --check tools/*.mjs acid/*.mjs acid/acid.js conformance/app/run.mjs conformance/tools/*.mjs examples/cluster/make.mjs
lizard -C 15 -L 150 -w tools acid conformance examples
reuse lint
```

- **Formatting.** JavaScript: Prettier, configured in `.prettierrc` (no semicolons, single quotes, 120 columns). Python:
  `ruff format`, `ruff.toml` (120 columns). `.editorconfig` covers the rest.
- **Limits.** No function above cyclomatic complexity 15 or 150 lines (lizard). A limit is never raised to make a check
  pass: split the function into named stages.
- **Licence headers.** Every file is covered by `REUSE.toml` (MIT unless an annotation says otherwise); a new kind of
  file with another licence gets an annotation there.
- **Commits.** A short imperative first line saying what changed and why it matters; one logical change per commit.

## Generated files: change the generator, never the file

Several files are written by a tool. They are checked by `tools/check-generated.sh` and by CI, which fail when one differs
from what its generator writes.

| File | Generator | Run |
|---|---|---|
| `conformance/tests/paragraph.json` | `conformance/tools/plref.py` | `python3 conformance/tools/plref.py` |
| `conformance/tests/copy.json` | `conformance/tools/copyref.py` | `python3 conformance/tools/copyref.py` |
| `conformance/tests/extensions.json` | `tools/registry.mjs`, from `registry/extensions.json` | `node tools/registry.mjs` |
| `conformance/data/dither-tile.json` | `conformance/tools/dither-tile.mjs` | `node conformance/tools/dither-tile.mjs` |
| `acid/*.json` | `acid/make.mjs` | `cd acid && node make.mjs` |
| `examples/cluster/cluster.ooidget.json` | `examples/cluster/make.mjs` | `cd examples/cluster && node make.mjs` |

## Adding conformance cases

A case's answer is what the specification's prose gives, worked out by hand or by an independent model: never what a
runtime happens to compute. A runtime that disagrees with a case is a question for the prose, not a reason to change the
case.

- **Paragraph cases** (`tests/paragraph.json`): add the case to `CASES` in `conformance/tools/plref.py` and run the tool.
  `plref.py` is a model of the Paragraph layout prose, written independently of any runtime, so that its answers are a
  second implementation's. Do not edit the JSON.
- **Copy cases** (`tests/copy.json`): the same, in `conformance/tools/copyref.py`.
- **Extension cases** (`tests/extensions.json`): register the extension in `registry/extensions.json` (the rules are
  those of the specification's Extensions and Registry pages; `node tools/registry.mjs` checks them) and run the tool.
  Its resolution cases are in `tools/registry.mjs`, with expectations written by hand.
- **Other files in `conformance/tests/`** are written by hand, in the format described in
  [conformance/README.md](conformance/README.md): a `name`, a `kind` and the fields that kind takes. State the
  assumptions a case makes (for example the glyph widths of a runtime with no font), and work the answer from the
  prose. Before it is merged, a new case is checked against more than one runtime (the core natively, the core as
  WebAssembly, the web runtime, or an independent model).
- **Application host cases** (`conformance/app/cases.json`): see [conformance/app/README.md](conformance/app/README.md).

Once a file has a generator, the generator is its source: a hand edit is lost the next time it runs, and CI refuses it.

## Registering an extension

Add an entry to `registry/extensions.json`: its name (`PREFIX_NAME`, uppercase), owner, status, version, licence, what it
requires and enhances, the points it extends, and a fallback for a runtime without it. A proprietary extension's
definition need not be public. Run `node tools/registry.mjs`, and commit the regenerated `extensions.json` cases with it.

## Design notes

`docs/` holds design notes kept for the record. They are not normative and are not updated: the specification is.
Proposals for a change go to an issue, using the question template.

## Reporting a security problem

Privately, as [SECURITY.md](SECURITY.md) says; not as an issue.
