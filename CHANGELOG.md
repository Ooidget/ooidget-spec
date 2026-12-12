# Changelog

All notable changes to this repository are documented here following the
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) format. Changes to the specification itself (normative runtime
behavior) are tracked alongside the spec text in
[ooidget-website](https://github.com/Ooidget/ooidget-website/blob/main/routes/spec/changes.md) (published at
<https://ooidget.org/spec/changes>).

## [Unreleased]

### Added

- `conformance/profiles.json` and `conformance/tools/profile.mjs` select cases by runtime profile.
- Added cases for root sizing, pointer capture, and required extension versions. Scene drivers can check root state
  at command delivery with `commandStates`.

- `ARCHITECTURE.md`: overview of the repositories, checkout layout, environment overrides, build order, generated files,
  legacy names, and the role of the reference implementation.
- `CONTRIBUTING.md`, `SECURITY.md`, issue and pull request templates, `.editorconfig`, and Prettier and ruff configs.
- CI checks: registry unit tests, generated-file freshness (`tools/check-generated.sh`), formatting, cyclomatic
  complexity limits, and `reuse lint`.

### Changed

- Extension resolution combines explicit minimum versions and required features across aliases and checks each
  dependency link separately.

- Updated `README.md` to point to the normative spec text in `ooidget-website/routes/spec/`, remove claims of a JSON
  Schema, and document the repository layout and commands.
- Marked `docs/plan.md`, `docs/components-proposal.md`, `docs/component-model-proposal.md`, and
  `docs/layout-optimise-proposal.md` as historical and removed references to non-public repositories and files.
- Split `check` in `tools/registry.mjs` and `optimal`, `Para.__init__`, and `cases` in `conformance/tools/plref.py` into
  smaller helpers to stay within the complexity limit. Generated output is byte-identical.
- Formatted JavaScript and Python files with Prettier and ruff.

### Known issues

- `conformance/tests/layout-random.json` does not currently have its generator script in this repository.

## [0.1.0]

Initial public release: conformance suite, extension registry, Acid test, and examples for Editor's Draft 0.1.
