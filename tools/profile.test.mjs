import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { select } from '../conformance/tools/profile.mjs'

const cases = (profile) => select(profile).flatMap((suite) => suite.cases)

test('Full includes every headless case and unknown profiles fail', () => {
  const dir = new URL('../conformance/tests/', import.meta.url)
  const all = readdirSync(dir)
    .filter((file) => file.endsWith('.json'))
    .sort()
    .flatMap((file) => JSON.parse(readFileSync(new URL(file, dir))).cases)
  assert.deepEqual(cases('Full'), all)
  assert.throws(() => select('Unknown'), /Unknown/)
})

test('mixed suites respect capability boundaries', () => {
  const names = (profile) => cases(profile).map((c) => c.name)
  const includes = (profile, prefix) => names(profile).some((name) => name.startsWith(prefix))
  for (const [prefix, first] of [
    ['virtual:', 'Static'],
    ['a press retains', 'Interactive'],
    ['activate key:', 'Application'],
    ['motions place children:', 'Full'],
  ]) {
    let required = false
    for (const p of ['Static', 'Interactive', 'Application', 'Full']) {
      if (p === first) required = true
      assert.equal(includes(p, prefix), required, `${p}: ${prefix}`)
    }
  }
  assert.ok(includes('Embedded', 'a press retains'))
  assert.ok(!includes('Embedded', 'a computed fragment'))
  assert.ok(!includes('Embedded', 'motions place children:'))
})
