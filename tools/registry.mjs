// The extension registry (registry/extensions.json): checked against the rules of the spec's Extensions page, and the
// conformance cases it implies written to conformance/tests/extensions.json - the resolution cases below, held to
// expectations written by hand, and for every registered extension the cases a runtime without it must pass.
//   node tools/registry.mjs          check, then write the cases
//   node tools/registry.mjs --check  check, and fail if the written cases are not current
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import assert from 'node:assert/strict'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const registryPath = join(root, 'registry', 'extensions.json')
const casesPath = join(root, 'conformance', 'tests', 'extensions.json')

const PREFIX = /^[A-Z][A-Z0-9]{1,15}$/
const NAME = /^([A-Z][A-Z0-9]{1,15})_[A-Z][A-Z0-9_]*$/
const LEGACY = /^([A-Z][A-Z0-9]{1,15})_[a-z][a-z0-9_]*$/ // (a name's first spelling, read still: its NAME in lowercase)
const VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)$/
const STATUS = ['ratified', 'draft', 'vendor']
const POINTS = ['members', 'layers', 'operations', 'effects', 'expressions', 'events', 'renderers', 'points']

// ---- the resolution algorithm (Extensions, "Resolving a document's extensions")

const parseVersion = (v) => v.split('.').map(Number)
// a provided version satisfies a minimum: the same major, and a minor at least the minimum's
export function satisfies(provided, minimum) {
  if (minimum == null) return true
  const [pm, pn] = parseVersion(provided),
    [mm, mn] = parseVersion(minimum)
  return pm === mm && pn >= mn
}

function declarations(definitions, document) {
  const current = new Map()
  for (const [n, d] of Object.entries(definitions)) for (const old of d.legacy ?? []) current.set(old, n)
  const spelt = (n) => current.get(n) ?? n
  const entry = (e) =>
    typeof e === 'string'
      ? { name: spelt(e), version: null, features: [] }
      : { name: spelt(e.name), version: e.version ?? null, features: e.features ?? [] }
  const used = new Map(),
    required = new Map()
  const minima = new Map()
  function declare(e) {
    if (!minima.has(e.name)) minima.set(e.name, new Set())
    minima.get(e.name).add(e.version)
    used.set(e.name, new Set([null]))
  }
  for (const e of (document.extensionsUsed ?? []).map(entry)) declare(e)
  for (const e of (document.extensionsRequired ?? []).map(entry)) {
    declare(e)
    const features = required.get(e.name) ?? new Set()
    for (const f of e.features) features.add(f)
    required.set(e.name, features)
  }

  return { used, required, minima }
}

function closeDependencies(def, used, required) {
  // Map iteration visits newly discovered dependencies once. An optional
  // consumer's higher minimum must not disable a compatible consumer.
  for (const name of used.keys()) {
    for (const r of def(name).requires) {
      if (!used.has(r.name)) used.set(r.name, new Set())
      used.get(r.name).add(r.version)
    }
  }
  for (const name of required.keys()) {
    for (const r of def(name).requires) if (!required.has(r.name)) required.set(r.name, new Set())
  }
}

// definitions: name -> { legacy?: [old spellings], requires: [{ name, version }], enhances: [...], features: { feature: [dependency names] } }
// runtime: name -> version it provides. document: { extensionsUsed, extensionsRequired }, names in either spelling
export function resolve(definitions, runtime, document) {
  const def = (n) => definitions[n] ?? { requires: [], enhances: [], features: {} }
  const { used, required, minima } = declarations(definitions, document)
  closeDependencies(def, used, required)

  // support: provided at the document's minimum, and every requirement provided at the definition's minimum
  const memo = new Map()
  const provided = (n, minimum) =>
    runtime[n] != null &&
    satisfies(runtime[n], minimum) &&
    [...(minima.get(n) ?? [])].every((v) => satisfies(runtime[n], v))
  const supported = (n, minimum, seen = new Set()) => {
    const key = n + '@' + minimum
    if (memo.has(key)) return memo.get(key)
    if (seen.has(n)) return false
    seen.add(n)
    const ok = provided(n, minimum) && def(n).requires.every((r) => supported(r.name, r.version, seen))
    seen.delete(n)
    memo.set(key, ok)
    return ok
  }
  const dependency = (owner, n) =>
    def(owner)
      .requires.concat(def(owner).enhances)
      .find((d) => d.name === n)

  const extensions = {}
  for (const [n, versions] of used) {
    const ok = [...versions].some((v) => supported(n, v))
    const features = !ok
      ? []
      : Object.entries(def(n).features)
          .filter(([, deps]) => deps.every((d) => supported(d, dependency(n, d)?.version ?? null)))
          .map(([f]) => f)
          .sort()
    extensions[n] = { supported: ok, required: required.has(n), features }
  }
  const missing = []
  for (const [n, features] of required) {
    if (!extensions[n].supported) missing.push(n)
    else for (const f of features) if (!extensions[n].features.includes(f)) missing.push(f)
  }
  missing.sort()
  return { refused: missing.length > 0, missing, extensions }
}

// ---- checking the registry (each stage appends its complaints to `errors`, in the order the rules are listed)

function checkPrefixes(registry, errors) {
  const prefixes = new Set()
  for (const p of registry.prefixes) {
    if (!PREFIX.test(p.prefix)) errors.push(`prefix ${p.prefix}: 2 to 16 uppercase letters and digits, a letter first`)
    if (prefixes.has(p.prefix)) errors.push(`prefix ${p.prefix}: registered twice`)
    for (const k of ['owner', 'contact', 'since']) if (!p[k]) errors.push(`prefix ${p.prefix}: no ${k}`)
    prefixes.add(p.prefix)
  }
  return prefixes
}

function checkLegacySpellings(registry, names, errors) {
  const spellings = new Set(names.keys())
  for (const e of registry.extensions)
    for (const old of e.legacy ?? []) {
      if (!LEGACY.test(old) || old.toUpperCase() !== e.name)
        errors.push(`extension ${e.name}: legacy ${old} is not its name with NAME in lowercase`)
      if (spellings.has(old)) errors.push(`extension ${e.name}: legacy ${old} is registered already`)
      spellings.add(old)
    }
}

const isOurs = (m) => m[1] === 'OOIDGET' || m[1] === 'EXT'

// an extension's prefix and status: who may register it, and what state it may be in
function checkStatus(e, m, prefixes, errors) {
  const at = `extension ${e.name}`
  if (!prefixes.has(m[1])) errors.push(`${at}: prefix ${m[1]} is not registered`)
  if (!STATUS.includes(e.status)) errors.push(`${at}: status is one of ${STATUS.join(', ')}`)
  if (m[1] === 'OOIDGET' && e.status === 'vendor') errors.push(`${at}: an OOIDGET extension is ratified or a draft`)
  if (!isOurs(m) && e.status !== 'vendor') errors.push(`${at}: a vendor's extension has status vendor`)
}

// its version, licence, fallback and extension points
function checkTerms(e, m, errors) {
  const at = `extension ${e.name}`
  if (!VERSION.test(e.version ?? '')) errors.push(`${at}: version is MAJOR.MINOR`)
  if (!['open', 'proprietary'].includes(e.licence)) errors.push(`${at}: licence is open or proprietary`)
  if (e.licence === 'open' && !e.definition) errors.push(`${at}: an open extension has a public definition`)
  if (isOurs(m) && e.licence !== 'open') errors.push(`${at}: OOIDGET and EXT extensions are open`)
  if (!e.fallback) errors.push(`${at}: no fallback`)
  for (const p of e.points ?? []) if (!POINTS.includes(p)) errors.push(`${at}: unknown extension point ${p}`)
}

// what an extension requires and enhances, and the features that name those
function checkDependencies(e, names, errors) {
  const at = `extension ${e.name}`
  const deps = new Set()
  for (const kind of ['requires', 'enhances'])
    for (const d of e[kind] ?? []) {
      if (!names.has(d.name)) errors.push(`${at}: ${kind} ${d.name}, which is not registered`)
      if (!VERSION.test(d.version ?? '')) errors.push(`${at}: ${kind} ${d.name} without a MAJOR.MINOR minimum`)
      if (deps.has(d.name)) errors.push(`${at}: depends on ${d.name} twice`)
      if (d.name === e.name) errors.push(`${at}: depends on itself`)
      deps.add(d.name)
    }
  for (const [f, fd] of Object.entries(e.features ?? {})) {
    if (!f.startsWith(e.name + '.')) errors.push(`${at}: feature ${f} is not named ${e.name}.something`)
    for (const d of fd)
      if (!deps.has(d)) errors.push(`${at}: feature ${f} needs ${d}, which it neither requires nor enhances`)
  }
}

// no cycle of requires
function checkCycles(names, errors) {
  const state = new Map()
  const visit = (n, path) => {
    if (state.get(n) === 'done') return
    if (state.get(n) === 'open') {
      errors.push(`a cycle of requires: ${[...path, n].join(' -> ')}`)
      return
    }
    state.set(n, 'open')
    for (const d of names.get(n)?.requires ?? []) visit(d.name, [...path, n])
    state.set(n, 'done')
  }
  for (const n of names.keys()) visit(n, [])
}

export function check(registry) {
  const errors = []
  const prefixes = checkPrefixes(registry, errors)
  const names = new Map(registry.extensions.map((e) => [e.name, e]))
  if (names.size !== registry.extensions.length) errors.push('an extension is registered twice')
  checkLegacySpellings(registry, names, errors)
  for (const e of registry.extensions) {
    const m = NAME.exec(e.name ?? '')
    if (!m) {
      errors.push(`extension ${e.name}: not PREFIX_name`)
      continue
    }
    checkStatus(e, m, prefixes, errors)
    checkTerms(e, m, errors)
    checkDependencies(e, names, errors)
  }
  checkCycles(names, errors)
  return errors
}

// ---- the cases

// Two vendors' extensions, as in the worked example of the Extensions page: ACME_THEMES themes any component and,
// with ACME_CHARTS present, charts too (enhances); ACME_LEGENDS requires ACME_CHARTS.
const example = {
  ACME_CHARTS: { requires: [], enhances: [], features: {} },
  ACME_THEMES: {
    legacy: ['ACME_themes'],
    requires: [],
    enhances: [{ name: 'ACME_CHARTS', version: '1.0' }],
    features: { 'ACME_THEMES.CHARTS': ['ACME_CHARTS'] },
  },
  ACME_LEGENDS: { requires: [{ name: 'ACME_CHARTS', version: '1.2' }], enhances: [], features: {} },
}
const both = {
  extensionsUsed: [
    { name: 'ACME_CHARTS', version: '1.0' },
    { name: 'ACME_THEMES', version: '1.0' },
  ],
}
const resolutionCases = [
  [
    'a required minimum also applies when the used entry names no version',
    example,
    { ACME_CHARTS: '1.0' },
    { extensionsUsed: ['ACME_CHARTS'], extensionsRequired: [{ name: 'ACME_CHARTS', version: '1.2' }] },
    {
      refused: true,
      missing: ['ACME_CHARTS'],
      extensions: { ACME_CHARTS: { supported: false, required: true, features: [] } },
    },
  ],
  [
    'both present: Themes gains its Charts feature',
    example,
    { ACME_CHARTS: '1.3', ACME_THEMES: '1.0' },
    both,
    {
      refused: false,
      missing: [],
      extensions: {
        ACME_CHARTS: { supported: true, required: false, features: [] },
        ACME_THEMES: { supported: true, required: false, features: ['ACME_THEMES.CHARTS'] },
      },
    },
  ],
  [
    'a legacy spelling is the same extension',
    example,
    { ACME_THEMES: '1.0' },
    { extensionsRequired: ['ACME_themes'] },
    { refused: false, missing: [], extensions: { ACME_THEMES: { supported: true, required: true, features: [] } } },
  ],
  [
    'Themes alone works, without its Charts feature',
    example,
    { ACME_THEMES: '1.0' },
    both,
    {
      refused: false,
      missing: [],
      extensions: {
        ACME_CHARTS: { supported: false, required: false, features: [] },
        ACME_THEMES: { supported: true, required: false, features: [] },
      },
    },
  ],
  [
    'a required feature that is inactive refuses the document',
    example,
    { ACME_THEMES: '1.0' },
    {
      extensionsUsed: ['ACME_CHARTS'],
      extensionsRequired: [{ name: 'ACME_THEMES', version: '1.0', features: ['ACME_THEMES.CHARTS'] }],
    },
    {
      refused: true,
      missing: ['ACME_THEMES.CHARTS'],
      extensions: {
        ACME_CHARTS: { supported: false, required: false, features: [] },
        ACME_THEMES: { supported: true, required: true, features: [] },
      },
    },
  ],
  [
    'a missing requirement makes its dependant unsupported',
    example,
    { ACME_LEGENDS: '1.0' },
    { extensionsUsed: ['ACME_LEGENDS'] },
    {
      refused: false,
      missing: [],
      extensions: {
        ACME_LEGENDS: { supported: false, required: false, features: [] },
        ACME_CHARTS: { supported: false, required: false, features: [] },
      },
    },
  ],
  [
    'a requirement below its minimum version is missing',
    example,
    { ACME_LEGENDS: '1.0', ACME_CHARTS: '1.1' },
    { extensionsUsed: ['ACME_LEGENDS'] },
    {
      refused: false,
      missing: [],
      extensions: {
        ACME_LEGENDS: { supported: false, required: false, features: [] },
        ACME_CHARTS: { supported: false, required: false, features: [] },
      },
    },
  ],
  [
    'required propagates through requires',
    example,
    { ACME_LEGENDS: '1.0' },
    { extensionsRequired: ['ACME_LEGENDS'] },
    {
      refused: true,
      missing: ['ACME_CHARTS', 'ACME_LEGENDS'],
      extensions: {
        ACME_LEGENDS: { supported: false, required: true, features: [] },
        ACME_CHARTS: { supported: false, required: true, features: [] },
      },
    },
  ],
  [
    'required does not propagate through enhances',
    example,
    { ACME_THEMES: '1.0' },
    { extensionsRequired: ['ACME_THEMES'] },
    { refused: false, missing: [], extensions: { ACME_THEMES: { supported: true, required: true, features: [] } } },
  ],
  [
    'another major version is unsupported',
    example,
    { ACME_CHARTS: '2.0' },
    { extensionsUsed: [{ name: 'ACME_CHARTS', version: '1.0' }] },
    { refused: false, missing: [], extensions: { ACME_CHARTS: { supported: false, required: false, features: [] } } },
  ],
  [
    'a lower minor version is unsupported',
    example,
    { ACME_CHARTS: '1.1' },
    { extensionsRequired: [{ name: 'ACME_CHARTS', version: '1.2' }] },
    {
      refused: true,
      missing: ['ACME_CHARTS'],
      extensions: { ACME_CHARTS: { supported: false, required: true, features: [] } },
    },
  ],
  [
    'a name alone means any version',
    example,
    { ACME_CHARTS: '7.4' },
    { extensionsRequired: ['ACME_CHARTS'] },
    { refused: false, missing: [], extensions: { ACME_CHARTS: { supported: true, required: true, features: [] } } },
  ],
  [
    'an extension the runtime has never heard of, used only, is skipped',
    {},
    {},
    { extensionsUsed: ['ACME_UNKNOWN'] },
    { refused: false, missing: [], extensions: { ACME_UNKNOWN: { supported: false, required: false, features: [] } } },
  ],
]

const definitionsOf = (registry) =>
  Object.fromEntries(
    registry.extensions.map((e) => [
      e.name,
      { legacy: e.legacy ?? [], requires: e.requires, enhances: e.enhances, features: e.features },
    ]),
  )

export function cases(registry) {
  const out = []
  for (const [name, definitions, runtime, document, expect] of resolutionCases) {
    assert.deepEqual(resolve(definitions, runtime, document), expect, name)
    out.push({ name, kind: 'extensions', definitions, runtime, document, expect })
  }
  // every registered extension: a runtime without it skips it when used and refuses when required
  const definitions = definitionsOf(registry)
  for (const e of registry.extensions) {
    for (const req of [false, true]) {
      const document = req
        ? { extensionsRequired: [{ name: e.name, version: e.version }] }
        : { extensionsUsed: [{ name: e.name, version: e.version }] }
      const expect = resolve(definitions, {}, document)
      out.push({
        name: `${e.name} absent, ${req ? 'required' : 'used'}`,
        kind: 'extensions',
        definitions,
        runtime: {},
        document,
        expect,
      })
    }
    for (const old of e.legacy ?? []) {
      // (its old spelling: the same extension, provided or not)
      const document = { extensionsRequired: [old] }
      const runtime = { [e.name]: e.version }
      const expect = resolve(definitions, runtime, document)
      assert.equal(expect.refused, false, old)
      out.push({
        name: `${old}, the legacy spelling, is ${e.name}`,
        kind: 'extensions',
        definitions,
        runtime,
        document,
        expect,
      })
    }
  }
  return {
    section: 'extensions',
    about:
      "Resolving a document's extensions against what a runtime provides, as the Extensions page specifies: versions, requires and enhances, features, and the cases a runtime without each registered extension must pass. Written by tools/registry.mjs from registry/extensions.json.",
    cases: out,
  }
}

// ---- main

const registry = JSON.parse(readFileSync(registryPath, 'utf8'))
const errors = check(registry)
if (errors.length) {
  console.error(errors.join('\n'))
  process.exit(1)
}
const text = JSON.stringify(cases(registry), null, 1) + '\n'
if (process.argv.includes('--check')) {
  let current = ''
  try {
    current = readFileSync(casesPath, 'utf8').replace(/\r\n/g, '\n')
  } catch {}
  if (current !== text) {
    console.error('conformance/tests/extensions.json is not current: run node tools/registry.mjs')
    process.exit(1)
  }
  console.log(`registry: ${registry.extensions.length} extensions, cases current`)
} else {
  writeFileSync(casesPath, text)
  console.log(`registry: ${registry.extensions.length} extensions, ${JSON.parse(text).cases.length} cases written`)
}
