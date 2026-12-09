#!/usr/bin/env node

import { execFileSync } from 'node:child_process'
import {
  cpSync,
  existsSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const fixtureSource = resolve(repoRoot, 'tests/integration/remix-v3')
const tempRoot = mkdtempSync(join(tmpdir(), 'baseline-kit-remix-v3-'))
// Remix 3 accepts any @remix-run/component 1.x, and the server entry takes a
// different path per line (packages/remix/src/server-compat.ts). Prove each
// supported path on a pinned version: 1.4 keeps the full browser repetition,
// 1.1 is the newest patched line, and 1.3 runs only to prove the unsupported
// line stops with its update message. A last, unpinned Node-only run takes the
// newest 1.x, as a fresh install does, so a new release that breaks the entry
// fails here before users meet it.
const componentPins = [
  { version: '1.4.0', path: 'stock', browserPasses: 3 },
  { version: '1.1.0', path: 'patch', browserPasses: 1 },
]
const unsupportedPin = '1.3.0'
const browserProjects = (
  process.env.BASELINE_BROWSER_PROJECTS ?? 'chromium,firefox,webkit'
)
  .split(',')
  .map((project) => project.trim())
  .filter(Boolean)

const rootPackageJson = JSON.parse(
  readFileSync(resolve(repoRoot, 'package.json'), 'utf8')
)
let packedTarball

const run = (command, args, options = {}) =>
  execFileSync(command, args, {
    cwd: repoRoot,
    encoding: 'utf8',
    stdio: 'inherit',
    ...options,
  })

try {
  if (!existsSync(resolve(repoRoot, 'dist/remix.mjs'))) {
    throw new Error('Build the package before running the packed Remix fixture')
  }

  const packOutput = mkdtempSync(join(tempRoot, 'pack-output-'))
  run('npm', ['pack', '--ignore-scripts', '--pack-destination', packOutput])
  const tarball = readdirSync(packOutput).find((file) => file.endsWith('.tgz'))
  if (!tarball) throw new Error('npm pack did not produce a tarball')
  packedTarball = resolve(packOutput, tarball)

  const reactFixtureDir = join(tempRoot, 'react-fixture')
  mkdirSync(reactFixtureDir, { recursive: true })
  writeFileSync(
    resolve(reactFixtureDir, 'package.json'),
    JSON.stringify({ name: 'baseline-kit-react-fixture', type: 'module' })
  )
  run(
    'npm',
    [
      'install',
      '--ignore-scripts',
      '--no-audit',
      '--no-fund',
      '--prefix',
      reactFixtureDir,
      packedTarball,
      'react@19.2.4',
      'react-dom@19.2.4',
    ],
    { cwd: reactFixtureDir }
  )
  if (existsSync(resolve(reactFixtureDir, 'node_modules/remix'))) {
    throw new Error('React fixture unexpectedly installed the Remix peer')
  }
  const reactEntry = await import(
    pathToFileURL(
      resolve(reactFixtureDir, 'node_modules/baseline-kit/dist/index.mjs')
    ).href
  )
  if (typeof reactEntry.Baseline !== 'object') {
    throw new Error('Packed React entry did not load in the React fixture')
  }

  const react = await import(
    pathToFileURL(resolve(reactFixtureDir, 'node_modules/react/index.js')).href
  )
  const reactServer = await import(
    pathToFileURL(
      resolve(reactFixtureDir, 'node_modules/react-dom/server.node.js')
    ).href
  )
  const mixedEntryHtml = reactServer.renderToString(
    react.createElement(
      reactEntry.Config,
      {
        domDiagnostics: true,
        guide: {
          debugging: 'visible',
          variant: 'fixed',
        },
      },
      react.createElement(reactEntry.Guide, {
        debugging: 'visible',
        columns: 4,
      })
    )
  )
  if (!mixedEntryHtml.includes('data-variant="fixed"')) {
    throw new Error('Packed React Guide did not read Config context')
  }

  for (const pin of componentPins) {
    console.log(`\nPacked Remix fixture on @remix-run/component ${pin.version}`)
    await checkRemixFixture(installRemixFixture(pin.version), pin)
  }

  console.log(
    '\nPacked Remix fixture on the newest @remix-run/component 1.x (unpinned, no browsers)'
  )
  const newestDir = installRemixFixture(null)
  const newest = installedComponentVersion(newestDir)
  const newestPath = expectedServerPath(newest)
  if (!newestPath) {
    throw new Error(
      `The newest @remix-run/component, ${newest}, is outside the server entry's supported versions`
    )
  }
  await checkRemixFixture(newestDir, {
    version: newest,
    path: newestPath,
    browserPasses: 0,
  })

  console.log(
    `\nPacked Remix fixture on @remix-run/component ${unsupportedPin} (unsupported)`
  )
  const unsupportedDir = installRemixFixture(unsupportedPin)
  const refusal = await import(
    pathToFileURL(resolve(unsupportedDir, 'fixture.mjs')).href
  ).then(
    () => null,
    (error) => String(error?.message ?? error)
  )
  if (
    !refusal?.includes(
      `@remix-run/component ${unsupportedPin}: it drops nested Config scope`
    ) ||
    !refusal.includes('Update @remix-run/component to 1.4 or a later 1.x')
  ) {
    throw new Error(
      `Server entry on ${unsupportedPin} should refuse with an update message; got: ${refusal ?? 'no error'}`
    )
  }

  console.log('✅ Packed Remix v3 fixture passed')
} finally {
  rmSync(tempRoot, { recursive: true, force: true })
}

/** Same rule as server-compat.ts, kept independent as the test's oracle. */
function expectedServerPath(version) {
  const [major, minor] = version.split('.').map(Number)
  if (major !== 1) return null
  if (minor <= 1) return 'patch'
  if (minor >= 4) return 'stock'
  return null
}

function installedComponentVersion(fixtureDir) {
  return JSON.parse(
    readFileSync(
      resolve(fixtureDir, 'node_modules/@remix-run/component/package.json'),
      'utf8'
    )
  ).version
}

/** Pins @remix-run/component to `componentVersion`, or leaves it to Remix with null. */
function installRemixFixture(componentVersion) {
  const fixtureDir = join(tempRoot, `fixture-${componentVersion ?? 'newest'}`)
  mkdirSync(fixtureDir, { recursive: true })
  writeFileSync(
    resolve(fixtureDir, 'package.json'),
    JSON.stringify({
      name: 'baseline-kit-remix-v3-fixture',
      type: 'module',
      ...(componentVersion
        ? { overrides: { '@remix-run/component': componentVersion } }
        : {}),
    })
  )
  cpSync(fixtureSource, fixtureDir, { recursive: true })

  run(
    'npm',
    [
      'install',
      '--ignore-scripts',
      '--no-audit',
      '--no-fund',
      '--prefix',
      fixtureDir,
      packedTarball,
      `remix@${rootPackageJson.devDependencies.remix}`,
    ],
    { cwd: fixtureDir }
  )

  const installed = installedComponentVersion(fixtureDir)
  console.log(`Installed @remix-run/component ${installed}`)
  if (componentVersion && installed !== componentVersion) {
    throw new Error(
      `Fixture pinned @remix-run/component ${componentVersion} but installed ${installed}`
    )
  }
  return fixtureDir
}

async function checkRemixFixture(fixtureDir, pin) {
  if (
    existsSync(resolve(fixtureDir, 'node_modules/react')) ||
    existsSync(resolve(fixtureDir, 'node_modules/react-dom'))
  ) {
    throw new Error('Native Remix fixture unexpectedly installed React peers')
  }

  const bundledNativeEntry = readFileSync(
    resolve(fixtureDir, 'node_modules/baseline-kit/dist/remix.mjs'),
    'utf8'
  )
  if (/from\s+["'](?:react|react-dom)(?:\/|["'])/.test(bundledNativeEntry)) {
    throw new Error('Packed native Remix entry contains a React import')
  }

  const typecheckConfig = resolve(
    fixtureDir,
    '..',
    `tsconfig-${pin.version}.json`
  )
  writeFileSync(
    typecheckConfig,
    JSON.stringify({
      compilerOptions: {
        strict: true,
        target: 'ES2022',
        module: 'NodeNext',
        moduleResolution: 'NodeNext',
        skipLibCheck: true,
        noEmit: true,
      },
      files: [resolve(fixtureDir, 'fixture-types.ts')],
    })
  )
  run(
    resolve(repoRoot, 'node_modules/.bin/tsc'),
    ['--project', typecheckConfig],
    {
      cwd: fixtureDir,
    }
  )

  for (let attempt = 1; attempt <= pin.browserPasses; attempt += 1) {
    console.log(
      `\nPacked Remix browser pass ${attempt}/${pin.browserPasses} on @remix-run/component ${pin.version}`
    )
    run(
      resolve(repoRoot, 'node_modules/.bin/playwright'),
      [
        'test',
        ...browserProjects.map((project) => `--project=${project}`),
        '--retries=0',
        '--grep',
        'native Remix adapter',
      ],
      {
        cwd: repoRoot,
        env: {
          ...process.env,
          BASELINE_KIT_PACKAGE_ROOT: resolve(
            fixtureDir,
            'node_modules/baseline-kit'
          ),
        },
      }
    )
  }

  const fixture = await import(
    pathToFileURL(resolve(fixtureDir, 'fixture.mjs')).href
  )
  const html = await fixture.renderFixture()
  for (const marker of [
    'Packed Remix fixture content.',
    'data-testid="baseline"',
    '--bkbl-cl: #ff0000',
    'data-testid="box"',
    '--bkbx-cl: #112233',
    'data-testid="spacer"',
    '--bksp-cf: #556677',
    'data-testid="padder"',
    'data-testid="guide"',
  ]) {
    if (!html.includes(marker)) {
      throw new Error(
        `Packed Remix SSR output on ${pin.version} is missing: ${marker}`
      )
    }
  }

  if (fixture.usesUpstreamRenderer !== (pin.path === 'stock')) {
    throw new Error(
      `Server entry on ${pin.version} should ${pin.path === 'stock' ? '' : 'not '}be Remix's own renderer`
    )
  }

  // Nested Config scope must survive into a client entry's serialized
  // children. The server HTML reads the same on every supported line; the
  // serialized shape differs: 1.1 flattens nested entries to host props,
  // 1.4 keeps them as entry descriptors carrying their Config snapshot.
  const nested = await fixture.renderNestedScope()
  const spacers = [
    ...nested.html
      .split('<script')[0]
      .matchAll(/data-height="([^"]+)"[^>]*?--bksp-cl:\s*([^;"]+)/g),
  ].map((match) => [match[1], match[2].trim()])
  const serialized =
    pin.path === 'stock'
      ? nested.children.map(({ props }) => [
          props.__baselineConfig?.base,
          props.__baselineConfig?.spacer?.colors?.line,
        ])
      : nested.children.map(({ props }) => [
          props['data-height'],
          props.style?.['--bksp-cl'],
        ])
  const expectedSerialized =
    pin.path === 'stock'
      ? [
          [4, 'blue'],
          [12, 'red'],
        ]
      : [
          ['16px', 'blue'],
          ['12px', 'red'],
        ]
  for (const [label, actual, expected] of [
    [
      'server HTML',
      spacers,
      [
        ['16px', 'blue'],
        ['12px', 'red'],
      ],
    ],
    ['serialized client-entry props', serialized, expectedSerialized],
  ]) {
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
      throw new Error(
        `Nested Config scope on ${pin.version} (${label}): expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`
      )
    }
  }
}
