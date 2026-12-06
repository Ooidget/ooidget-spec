## What and why

<!-- What this changes and why. A change to a case: which prose it follows, and which runtimes you checked it against. -->

## Checklist

- [ ] Tests pass: `node --test tools/` and `tools/check-generated.sh`
- [ ] Formatted: `prettier --check`, `ruff format --check`; complexity within `lizard -C 15 -L 150`
- [ ] A generated file was changed by its generator, not by hand (see CONTRIBUTING.md)
- [ ] Documentation updated (README, ARCHITECTURE, CHANGELOG) where this changes what they say
