// node --test tools/registry.test.mjs: the registry's checks refuse what the Extensions page forbids.
import { test } from 'node:test'
import assert from 'node:assert/strict'

process.argv.push('--check') // (importing the tool runs its check of the real registry - and writes nothing)
const { check, satisfies } = await import('./registry.mjs')

const prefixes = [{ prefix: 'ACME', owner: 'Acme', domain: 'acme.example', contact: 'x', since: '2026-11-07' }]
const ext = (over) => ({
  name: 'ACME_A',
  status: 'vendor',
  version: '1.0',
  licence: 'proprietary',
  requires: [],
  enhances: [],
  features: {},
  points: [],
  fallback: 'skipped',
  ...over,
})

test('versions: same major, minor at least the minimum', () => {
  assert.ok(satisfies('1.3', '1.2'))
  assert.ok(!satisfies('1.1', '1.2'))
  assert.ok(!satisfies('2.0', '1.0'))
  assert.ok(satisfies('9.9', null))
})

test('a valid vendor registry passes', () => {
  assert.deepEqual(
    check({
      prefixes,
      extensions: [
        ext(),
        ext({ name: 'ACME_B', enhances: [{ name: 'ACME_A', version: '1.0' }], features: { 'ACME_B.A': ['ACME_A'] } }),
      ],
    }),
    [],
  )
})

test('refused: unregistered prefix, bad version, missing fallback, foreign feature, cycle', () => {
  const errors = check({
    prefixes,
    extensions: [
      ext({ name: 'NOPE_A' }),
      ext({ name: 'ACME_V', version: '1' }),
      ext({ name: 'ACME_F', fallback: '' }),
      ext({ name: 'ACME_G', features: { 'ACME_G.X': ['ACME_A'] } }),
      ext({ name: 'ACME_C1', requires: [{ name: 'ACME_C2', version: '1.0' }] }),
      ext({ name: 'ACME_C2', requires: [{ name: 'ACME_C1', version: '1.0' }] }),
      ext({ name: 'ACME_A' }),
    ],
  })
  for (const want of [
    'prefix NOPE is not registered',
    'version is MAJOR.MINOR',
    'no fallback',
    'neither requires nor enhances',
    'a cycle of requires',
  ]) {
    assert.ok(
      errors.some((e) => e.includes(want)),
      want + ' in ' + errors.join('; '),
    )
  }
})

test('names are uppercase; a lowercase spelling only as its legacy', () => {
  assert.deepEqual(check({ prefixes, extensions: [ext({ name: 'ACME_CHARTS', legacy: ['ACME_charts'] })] }), [])
  for (const name of ['ACME_charts', 'ACME_Charts'])
    assert.ok(
      check({ prefixes, extensions: [ext({ name })] }).some((e) => e.includes('not PREFIX_name')),
      name,
    )
  assert.ok(
    check({ prefixes, extensions: [ext({ name: 'ACME_CHARTS', legacy: ['ACME_other'] })] }).some((e) =>
      e.includes('NAME in lowercase'),
    ),
  )
  assert.ok(
    check({
      prefixes,
      extensions: [
        ext({ name: 'ACME_CHARTS', legacy: ['ACME_charts'] }),
        ext({ name: 'ACME_LEGENDS', legacy: ['ACME_charts'] }),
      ],
    }).some((e) => e.includes('registered already') || e.includes('NAME in lowercase')),
  )
})

test('mutual enhancement is allowed', () => {
  assert.deepEqual(
    check({
      prefixes,
      extensions: [
        ext({ name: 'ACME_A', enhances: [{ name: 'ACME_B', version: '1.0' }] }),
        ext({ name: 'ACME_B', enhances: [{ name: 'ACME_A', version: '1.0' }] }),
      ],
    }),
    [],
  )
})
