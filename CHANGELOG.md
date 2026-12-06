# Changelog

All notable changes to this repository are recorded here, in the [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
format. The specification's own history, which is what a runtime must do, is kept with its text in
[ooidget-website](https://github.com/Ooidget/ooidget-website/blob/main/routes/spec/changes.md) (published at
<https://ooidget.org/spec/changes>).

## [Unreleased]

### Added

- `ARCHITECTURE.md`: the repositories, the checkout layout, the environment overrides, the build order, what is
  generated where, the legacy names, and what "reference implementation" means.
- `CONTRIBUTING.md`, `SECURITY.md`, issue and pull request templates, `.editorconfig`, Prettier and ruff configuration.
- CI: the registry's tests, a check that every generated file is current (`tools/check-generated.sh`), formatting, a
  complexity limit and `reuse lint`.

### Changed

- README: says where the normative text is (the ooidget-website's `routes/spec`), no longer claims a JSON Schema, and
  describes the layout and how to run each part.
- `docs/plan.md`, `docs/components-proposal.md`, `docs/component-model-proposal.md` and
  `docs/layout-optimise-proposal.md` are marked historical and no longer name repositories or files that are not public.
- `tools/registry.mjs` `check`, and in `conformance/tools/plref.py` `optimal`, `Para.__init__` and `cases`, are split
  into named stages, within the complexity limit. The generated files are byte-identical.
- JavaScript and Python sources are formatted with Prettier and ruff.

### Known issues

- `conformance/tests/layout-random.json` has no generator in this repository.

## [0.1.0]

The first public state: the conformance suite, the extension registry, the Acid test and the examples, with the
specification at Editor's Draft 0.1.
