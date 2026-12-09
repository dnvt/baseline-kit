/**
 * Node-only Remix 3 server compatibility entry.
 *
 * @remix-run/component 1.0–1.1 lose the current parent VNode while
 * serializing a component's return value, which drops nested provider context
 * inside client-entry props. For those versions keep a small source patch
 * isolated to this Node entry; the public component runtime and all
 * client/server component identities stay shared. From 1.4 Remix keeps the
 * parent itself, so this entry re-exports Remix's own renderer. See
 * `server-compat.ts` for the versions in between.
 */
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import type * as RemixServer from 'remix/component/server'
import { checkStockSource, serverPathForVersion } from './server-compat'

type Renderer = typeof import('remix/component/server')

const requireFromKit = createRequire(import.meta.url)
const requireFromRemix = createRequire(
  requireFromKit.resolve('remix/package.json')
)
const { version } = requireFromRemix('@remix-run/component/package.json') as {
  version: string
}
// Decide from the version before reading any Remix source, so an unsupported
// install gets the actionable message rather than a file error.
const serverPath = serverPathForVersion(version)
const serverEntry = requireFromRemix.resolve('@remix-run/component/server')
const serverURL = new URL('./server/stream.js', pathToFileURL(serverEntry))
const sourcePath = fileURLToPath(serverURL)

const before = `            vnode._handle = handle;
            let [renderedNode] = handle.render(props);
            return unwrapNode(renderedNode);`
const after = `            vnode._handle = handle;
            let [renderedNode] = handle.render(props);
            let previousParent = context.parentVNode;
            context.parentVNode = vnode;
            try {
                return unwrapNode(renderedNode);
            } finally {
                context.parentVNode = previousParent;
            }`

const renderer: Renderer =
  serverPath === 'stock'
    ? await importStockRenderer()
    : await importPatchedRenderer(await readFile(sourcePath, 'utf8'))

export const renderToStream: typeof RemixServer.renderToStream =
  renderer.renderToStream
export const renderToString: typeof RemixServer.renderToString =
  renderer.renderToString
export const ImportMap: typeof RemixServer.ImportMap = renderer.ImportMap
export type {
  ImportMapData,
  ImportMapProps,
  RenderToStreamOptions,
  ResolveFrameContext,
} from 'remix/component/server'

async function importStockRenderer(): Promise<Renderer> {
  const source = await readFile(sourcePath, 'utf8').catch(() => undefined)
  checkStockSource(version, source)
  return import('remix/component/server')
}

async function importPatchedRenderer(source: string): Promise<Renderer> {
  // Patch by anchor rather than by file digest: Remix 3 accepts any
  // @remix-run/component 1.x, so the file can change while this boundary stays.
  // The patch reads `context` and `vnode` from the hydration props replacer, so
  // require that function, its parent link, and exactly one anchor inside it
  // (before the function's closing brace). Fail closed when any of them moves.
  const scope = source.indexOf('function createHydrationPropsReplacer(context,')
  const scopeEnd = source.indexOf('\n}\n', scope)
  const parentLink = source.indexOf(
    'vnode._parent = context.parentVNode;',
    scope
  )
  const anchor = source.indexOf(before, parentLink)
  if (
    scope < 0 ||
    scopeEnd < 0 ||
    parentLink < 0 ||
    parentLink > scopeEnd ||
    anchor < 0 ||
    anchor > scopeEnd ||
    source.indexOf(before, anchor + before.length) >= 0 ||
    source.indexOf(before) !== anchor
  ) {
    throw new Error(
      'baseline-kit/remix/server could not locate the Remix serialization boundary it patches. Check this entry against the installed @remix-run/component version.'
    )
  }

  // Reuse Remix's own component runtime modules so Frame and client-entry
  // identities remain shared with the application.
  const correctedSource = source
    .replace(before, after)
    .replace(
      /from (['"])(\.\.?\/[^'"]+)\1/g,
      (_match, _quote, specifier: string) =>
        `from ${JSON.stringify(new URL(specifier, serverURL).href)}`
    )
  const moduleURL = `data:text/javascript;base64,${Buffer.from(`${correctedSource}\n//# sourceURL=baseline-kit-remix-server.mjs`).toString('base64')}`
  return (await import(/* @vite-ignore */ moduleURL)) as Renderer
}
