// Runs the application host's cases (cases.json; README.md says their form) on a runtime, and compares what it observed.
//   node run.mjs <runtime> <driver command...>     the command is given a script's file name; it prints the observations
// A runtime's own test may instead call runCase(runtime, case, drive) with its driver as a function.
import { execFile } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

const here = path.dirname(fileURLToPath(import.meta.url))
const TOLERANCE = 1e-3
const DRIVER_TIMEOUT_MS = 30000

export const cases = JSON.parse(fs.readFileSync(path.join(here, 'cases.json'), 'utf8')).cases

// a case's script as a driver reads it, its files by their whole names
function scriptOf(c) {
  const file = (name) => path.join(here, name)
  return {
    bundle: file('bundle.json'),
    fonts: (c.fonts || []).map(([family, name]) => [family, file(name)]),
    steps: c.steps,
  }
}

// "method {params}", as a driver tells a command, as [method, params]
const command = (told) => {
  const at = told.indexOf(' ')
  return [told.slice(0, at), JSON.parse(told.slice(at + 1))]
}
function valueAt(observation, name) {
  const value = name.split('.').reduce((v, key) => v?.[key], observation) ?? null
  return value && /(^|\.)(commands|leaving)$/.test(name) ? value.map(command) : value
}

function same(a, b) {
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) <= TOLERANCE
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return a === b
  if (Array.isArray(a) !== Array.isArray(b) || Object.keys(a).length !== Object.keys(b).length) return false
  return Object.keys(a).every((key) => Object.hasOwn(b, key) && same(a[key], b[key]))
}

// where what was observed is not what is expected, a line each
function differences(expected, observed) {
  return Object.entries(expected).flatMap(([name, members]) => {
    if (!Object.hasOwn(observed, name)) return [`nothing observed as "${name}"`]
    return Object.entries(members)
      .filter(([member, value]) => !same(value, valueAt(observed[name], member)))
      .map(
        ([member, value]) =>
          `${name}: ${member} is ${JSON.stringify(valueAt(observed[name], member))}, expected ${JSON.stringify(value)}`,
      )
  })
}

// the specification's expectations with the runtime's own in their place; one that says what the specification says is a
// deviation that is no more, or never was
function expectations(spec, deviation) {
  const expected = structuredClone(spec),
    stale = []
  for (const [name, members] of Object.entries(deviation)) {
    for (const [member, value] of Object.entries(members)) {
      if (Object.hasOwn(expected[name] || {}, member) && same(expected[name][member], value))
        stale.push(`${name}: ${member}: the deviation expects what the specification does`)
      expected[name] = { ...expected[name], [member]: value }
    }
  }
  return { expected, stale }
}

/**
 * A case on a runtime, `drive(script)` its driver: { failures, deviation } - the lines that differ from what the case
 * says of that runtime (none: passed), and why the runtime differs from the specification, when the case says it does.
 */
export async function runCase(runtime, c, drive) {
  const deviation = c.deviations?.[runtime]
  const answered = { deviation: deviation?.why ?? null }
  let observed
  try {
    observed = await drive(scriptOf(c))
  } catch (error) {
    if (deviation?.fails && error.message.includes(deviation.fails)) return { ...answered, failures: [] }
    return { ...answered, failures: [`the driver failed: ${error.message}`] }
  }
  if (deviation?.fails) return { ...answered, failures: [`the driver was to fail ("${deviation.fails}") and did not`] }
  const { expected, stale } = expectations(c.expect, deviation?.expect || {})
  return { ...answered, failures: [...stale, ...differences(expected, observed)] }
}

// the driver a program: the script in a file, its observations on stdout
function programDriver(command, folder) {
  return async (script) => {
    const file = path.join(folder, 'script.json')
    fs.writeFileSync(file, JSON.stringify(script))
    try {
      const { stdout } = await promisify(execFile)(command[0], [...command.slice(1), file], {
        timeout: DRIVER_TIMEOUT_MS,
      })
      return JSON.parse(stdout)
    } catch (error) {
      throw new Error(error.stderr?.trim() || error.message)
    }
  }
}

async function main([runtime, ...command]) {
  if (!command.length) {
    console.error('usage: node run.mjs <runtime> <driver command...>')
    return 2
  }
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'ooidget-app-cases-'))
  let failed = 0,
    deviating = 0
  try {
    for (const c of cases) {
      const { failures, deviation } = await runCase(runtime, c, programDriver(command, folder))
      if (deviation) deviating++
      if (failures.length) failed++
      console.log(
        `${failures.length ? 'FAIL' : deviation ? 'DEVIATES' : 'pass'}  ${c.name}${deviation ? `\n      ${runtime}: ${deviation}` : ''}`,
      )
      for (const failure of failures) console.log(`      ${failure}`)
    }
  } finally {
    fs.rmSync(folder, { recursive: true, force: true })
  }
  console.log(
    `${runtime}: ${cases.length - failed - deviating} as the specification says, ${deviating} deviating as the cases say, ${failed} failed, of ${cases.length}`,
  )
  return failed ? 1 : 0
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  process.exitCode = await main(process.argv.slice(2))
