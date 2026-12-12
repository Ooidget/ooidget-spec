import { readFileSync, readdirSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const read = (file) => JSON.parse(readFileSync(new URL('../' + file, import.meta.url), 'utf8'))
const { inherits, minimum, embedded } = read('profiles.json')

export function select(profile) {
  const levels = new Set()
  for (let p = profile; p !== null; p = inherits[p]) {
    if (!Object.hasOwn(inherits, p) || levels.has(p)) throw new Error(`Unknown or cyclic profile: ${p}`)
    levels.add(p)
  }
  const files = readdirSync(new URL('../tests/', import.meta.url)).filter((f) => f.endsWith('.json'))
  for (const file of [...Object.keys(minimum), ...embedded]) {
    if (!files.includes(file)) throw new Error(`Unknown test file: ${file}`)
  }
  const result = []
  for (const file of files.sort()) {
    if (!Object.hasOwn(minimum, file)) throw new Error(`No profile for ${file}`)
    const suite = read('tests/' + file)
    const cases = suite.cases.filter((c) => {
      const level = c.minimumProfile ?? minimum[file]
      const portable = c.embedded ?? embedded.includes(file)
      if (!Object.hasOwn(inherits, level) || typeof portable !== 'boolean') {
        throw new Error(`Invalid profile metadata: ${file}: ${c.name}`)
      }
      return levels.has(level) && (profile !== 'Embedded' || portable)
    })
    if (cases.length) result.push({ file, ...suite, cases })
  }
  return result
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify(select(process.argv[2])))
}
