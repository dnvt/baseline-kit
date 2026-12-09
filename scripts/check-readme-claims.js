#!/usr/bin/env node

// Every claim in the README's "Keeping text on the grid" section needs a test.
// Each top-level bullet of the section is a claim and must open with a bold
// lead (`- **Lead.** ...`). Its test is a Playwright test in
// tests/browser/readme-claims.spec.ts whose title contains `README: <lead>`
// (backticks, a trailing period and curly quotes normalized), listed as not
// skipped in each of the chromium, firefox and webkit projects. The tests are
// read from `playwright test --list --reporter=json`, so comments and
// commented-out tests don't count. Exits 1 and names each claim without one.

import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const readmePath = process.argv[2] ?? resolve(repoRoot, 'README.md')
const specFile = 'tests/browser/readme-claims.spec.ts'
const projects = ['chromium', 'firefox', 'webkit']
const heading = '## Keeping text on the grid'

const fail = (message, items = []) => {
  console.error(`check-readme-claims: ${message}`)
  for (const item of items) console.error(`  - ${item}`)
  process.exit(1)
}

const normalize = (text) =>
  text
    .replaceAll('`', '')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\.$/, '')
    .trim()

const readme = readFileSync(readmePath, 'utf8')
const start = readme.indexOf(heading)
if (start === -1) fail(`"${heading}" not found in ${readmePath}`)
const rest = readme.slice(start + heading.length)
const end = rest.search(/^## /m)
const section = end === -1 ? rest : rest.slice(0, end)

const bullets = section.split('\n').filter((line) => /^[-*+] /.test(line))
const unled = bullets.filter((line) => !/^[-*+] \*\*.+?\*\*/.test(line))
if (unled.length > 0) fail('bullets without a bold lead:', unled)
const leads = bullets.map((line) =>
  normalize(line.match(/^[-*+] \*\*(.+?)\*\*/)[1])
)
if (leads.length === 0) fail('no claims found in the section')

const playwright = resolve(repoRoot, 'node_modules/.bin/playwright')
const listed = spawnSync(
  playwright,
  ['test', specFile, '--list', '--reporter=json'],
  { cwd: repoRoot, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }
)
if (listed.status !== 0) {
  fail(`playwright --list failed:\n${listed.stderr || listed.stdout}`)
}

/** Titles of the tests that run, per project. */
const running = new Map(projects.map((project) => [project, []]))
const walk = (suite) => {
  for (const spec of suite.specs ?? []) {
    for (const test of spec.tests ?? []) {
      if (test.expectedStatus === 'skipped') continue
      running.get(test.projectName)?.push(normalize(spec.title))
    }
  }
  for (const child of suite.suites ?? []) walk(child)
}
for (const suite of JSON.parse(listed.stdout).suites ?? []) walk(suite)

const missing = []
for (const lead of leads) {
  const without = projects.filter(
    (project) =>
      !running.get(project).some((title) => title.includes(`README: ${lead}`))
  )
  if (without.length > 0)
    missing.push(`${lead} (no test in ${without.join(', ')})`)
}
if (missing.length > 0) fail('claims without a running test:', missing)
console.log(
  `check-readme-claims: ${leads.length} claims, each with a test in ${projects.join(', ')}`
)
