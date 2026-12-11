import { createRequire } from 'node:module'
import { describe, expect, it, vi } from 'vitest'
import {
  clientEntry,
  Frame,
  type Handle,
  type RemixNode,
} from 'remix/component'
import { jsx } from 'remix/component/jsx-runtime'
import { Config, Spacer } from '@baseline-kit/remix'
import { DEFAULT_CONFIG } from '@baseline-kit/core'
import type { ConfigSchema } from '@baseline-kit/core'
import {
  ImportMap,
  renderToStream,
  renderToString,
} from '@baseline-kit/remix/server'
import {
  ImportMap as upstreamImportMap,
  renderToStream as upstreamRenderToStream,
  renderToString as upstreamRenderToString,
} from 'remix/component/server'
import { serverPathForVersion } from '@baseline-kit/remix/server-compat'

// The entry takes a path per installed @remix-run/component line: it patches
// 1.0–1.1 and re-exports Remix's own renderer from 1.4. These tests run on the
// dev dependency's line; the packed fixture (scripts/test-remix-package.js)
// proves both lines on pinned versions.
const requireFromRemix = createRequire(
  createRequire(import.meta.url).resolve('remix/package.json')
)
const componentVersion = (
  requireFromRemix('@remix-run/component/package.json') as { version: string }
).version
const serverPath = serverPathForVersion(componentVersion)

describe('Remix server entry', () => {
  it('defaults old Config snapshots without domDiagnostics to false', async () => {
    const legacySnapshot = { ...DEFAULT_CONFIG } as Partial<ConfigSchema>
    delete legacySnapshot.domDiagnostics

    const html = await renderToString(
      jsx(Spacer, {
        height: 24,
        debugging: 'visible',
        'data-caller': 'preserved',
        __baselineConfig: legacySnapshot as ConfigSchema,
      } as never)
    )

    expect(html).not.toContain('data-testid="spacer"')
    expect(html).not.toContain('data-height=')
    expect(html).toContain('data-caller="preserved"')
  })

  it('prefers an independent entry snapshot over a different live ancestor', () => {
    const snapshot = { ...DEFAULT_CONFIG, base: 4 }
    const ancestor = { ...DEFAULT_CONFIG, base: 12 }
    const render = Spacer({
      props: { height: 16, __baselineConfig: snapshot },
      context: { get: () => ancestor },
    } as unknown as Parameters<typeof Spacer>[0])
    const element = render() as { props: { __baselineConfig: unknown } }
    expect(element.props.__baselineConfig).toBe(snapshot)
  })
  it('preserves nested provider scope in serialized children and sibling slots', async () => {
    const Forwarder = clientEntry(
      '/app.js#Forwarder',
      (handle: Handle) => () =>
        jsx('div', { children: handle.props.children as RemixNode })
    )
    const Generated = () => () =>
      jsx(Spacer, { height: 16, debugging: 'visible' })
    const html = await renderToString(
      jsx(Config, {
        domDiagnostics: true,
        base: 12,
        spacer: { colors: { line: 'red' } },
        children: jsx(Forwarder, {
          children: [
            jsx(Config, {
              base: 4,
              spacer: { colors: { line: 'blue' } },
              children: jsx(Generated, {}),
            }),
            jsx(Generated, {}),
          ],
        }),
      })
    )
    const json = html.match(
      /<script type="application\/json" id="rmx-data">(.*?)<\/script>/s
    )?.[1]
    expect(json).toBeDefined()
    type Child = { $rmxEntry?: string; props: Record<string, unknown> }
    const entries = Object.values(JSON.parse(json!).h) as Array<{
      exportName: string
      props: { children: Child[] }
    }>
    const entry = entries.find((entry) => entry.exportName === 'Forwarder')!
    // 1.0–1.1 flatten each Spacer into its host element; from 1.4 each is a
    // client entry of its own, carrying its Config snapshot. Either way the
    // nested Config's scope reaches the first child and the outer one the
    // second.
    const scope = ({ $rmxEntry, props }: Child) => {
      if ($rmxEntry) {
        const config = props.__baselineConfig as ConfigSchema
        return [config.base, config.spacer.colors.line]
      }
      return [
        props['data-height'],
        (props.style as Record<string, unknown>)['--bksp-cl'],
      ]
    }
    expect(entry.props.children.map(scope)).toEqual(
      serverPath === 'stock'
        ? [
            [4, 'blue'],
            [12, 'red'],
          ]
        : [
            ['16px', 'blue'],
            ['12px', 'red'],
          ]
    )
  })

  it('keeps upstream Frame identity and the compatibility ImportMap identity', async () => {
    const html = await new Response(
      renderToStream(
        jsx('html', {
          children: [
            jsx('head', {
              children: jsx(ImportMap, {
                value: { imports: { example: '/example.js' } },
              }),
            }),
            jsx('body', { children: jsx(Frame, { src: '/child' }) }),
          ],
        }),
        { resolveFrame: () => '<p>Frame resolved</p>' }
      )
    ).text()
    expect(html).toContain('"example":"/example.js"')
    expect(html).toContain('Frame resolved')
  })

  it.runIf(serverPath === 'patch')(
    'keeps Remix component identities while isolating its server adapter',
    () => {
      expect(ImportMap).not.toBe(upstreamImportMap)
      expect(renderToStream).not.toBe(upstreamRenderToStream)
      expect(renderToString).not.toBe(upstreamRenderToString)
    }
  )

  it.runIf(serverPath === 'stock')(
    "re-exports Remix's own renderer where it keeps parent handles",
    () => {
      expect(ImportMap).toBe(upstreamImportMap)
      expect(renderToStream).toBe(upstreamRenderToStream)
      expect(renderToString).toBe(upstreamRenderToString)
    }
  )

  async function importServerWithSource(transform: (source: string) => string) {
    vi.doMock('node:fs/promises', async () => {
      const actual =
        await vi.importActual<typeof import('node:fs/promises')>(
          'node:fs/promises'
        )
      const readFile = async (...args: Parameters<typeof actual.readFile>) =>
        transform(String(await actual.readFile(...args)))
      return { ...actual, readFile, default: { ...actual, readFile } }
    })
    vi.resetModules()
    try {
      return await import('@baseline-kit/remix/server')
    } finally {
      vi.doUnmock('node:fs/promises')
      vi.resetModules()
    }
  }

  it('still loads when an unrelated part of the server source changes', async () => {
    const server = await importServerWithSource(
      (source) => `${source}\n// unrelated patch-release change\n`
    )
    expect(typeof server.renderToString).toBe('function')
  })

  it.runIf(serverPath === 'patch')(
    'fails closed if the boundary moves out of the replacer scope',
    async () => {
      const anchor = [
        '            vnode._handle = handle;',
        '            let [renderedNode] = handle.render(props);',
        '            return unwrapNode(renderedNode);',
      ].join('\n')
      await expect(
        importServerWithSource(
          (source) =>
            `${source.replace(anchor, anchor.replace('handle;', 'handle ;'))}\nfunction moved(vnode, handle, props) {\n${anchor}\n}\n`
        )
      ).rejects.toThrow('could not locate the Remix serialization boundary')
    }
  )

  it('fails closed if the code its path relies on is missing', async () => {
    await expect(
      importServerWithSource(() => 'modified source')
    ).rejects.toThrow(
      serverPath === 'stock'
        ? 'to keep parent handles while serializing client-entry props, and could not find that code'
        : 'could not locate the Remix serialization boundary'
    )
  })
})
