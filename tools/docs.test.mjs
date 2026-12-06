// node --test tools/docs.test.mjs: what the documents say about this repository is so. Every relative link of a
// markdown file points at a file that exists, and every generated file and generator that ARCHITECTURE.md and
// CONTRIBUTING.md name is there.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const docs = [
  'README.md',
  'ARCHITECTURE.md',
  'CONTRIBUTING.md',
  'SECURITY.md',
  'CHANGELOG.md',
  'conformance/README.md',
  'conformance/app/README.md',
]
const read = (file) => readFileSync(join(root, file), 'utf8')

test('relative links point at files that exist', () => {
  for (const doc of docs) {
    for (const [, target] of read(doc).matchAll(/\]\(([^)\s]+)\)/g)) {
      if (/^[a-z]+:|^#/.test(target)) continue
      const path = join(root, dirname(doc), target.split('#')[0])
      assert.ok(existsSync(path), `${doc}: ${target} does not exist`)
    }
  }
})

test('the generators and generated files in the tables exist', () => {
  for (const doc of ['ARCHITECTURE.md', 'CONTRIBUTING.md']) {
    for (const line of read(doc)
      .split('\n')
      .filter((l) => l.startsWith('| `') && (doc !== 'ARCHITECTURE.md' || l.includes('| spec |')))) {
      for (const [, path] of line.matchAll(
        /`((?:conformance|tools|acid|examples|registry)\/[A-Za-z0-9_./-]+\.(?:py|mjs|json|sh))`/g,
      )) {
        assert.ok(existsSync(join(root, path)), `${doc}: ${path} does not exist`)
      }
    }
  }
})
