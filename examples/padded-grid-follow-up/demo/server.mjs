import { log } from 'node:console'
import { env } from 'node:process'
import { fileURLToPath, URL } from 'node:url'
import { build, file, serve } from 'bun'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { App } from './app.tsx'
import { CSS } from './styles.css.ts'

const entrypoint = fileURLToPath(new URL('client.tsx', import.meta.url))
const result = await build({
  entrypoints: [entrypoint],
  target: 'browser',
  define: { 'process.env.NODE_ENV': '"development"' },
})
const [bundle] = result.outputs
if (!result.success || !bundle)
  throw new Error('Unable to bundle the specimen client')

const kitStyles = file(
  fileURLToPath(import.meta.resolve('baseline-kit/styles'))
)
const cssHeaders = { 'Content-Type': 'text/css; charset=utf-8' }
const port = Number(env.PADDED_GRID_DEMO_PORT ?? '43139')
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PADDED_GRID_DEMO_PORT must be a valid port number')
}

const server = serve({
  hostname: '127.0.0.1',
  port,
  fetch(request) {
    const { pathname, searchParams } = new URL(request.url)
    if (pathname === '/client.js') {
      return new globalThis.Response(bundle, {
        headers: { 'Content-Type': 'text/javascript; charset=utf-8' },
      })
    }
    if (pathname === '/baseline-kit.css')
      return new globalThis.Response(kitStyles, { headers: cssHeaders })
    if (pathname === '/styles.css')
      return new globalThis.Response(CSS, { headers: cssHeaders })
    if (pathname !== '/' && pathname !== '/ssr')
      return new globalThis.Response('Not found', { status: 404 })

    const mode = pathname === '/ssr' ? 'ssr' : 'specimens'
    const reading = searchParams.get('reading') === 'narrow' ? 'narrow' : 'wide'
    const hold = mode === 'ssr' && searchParams.get('hydrate') === 'hold'
    const root = renderToString(createElement(App, { mode, reading }))

    return new globalThis.Response(
      `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Padded Grid examples</title>
    <link rel="stylesheet" href="/baseline-kit.css">
    <link rel="stylesheet" href="/styles.css">
    <script type="module" src="/client.js"></script>
  </head>
  <body>
    ${hold ? '<button id="release-hydration" type="button" disabled>Release hydration</button>' : ''}
    <div id="root" data-mode="${mode}" data-reading="${reading}" data-hydration="${hold ? 'held' : 'pending'}">${root}</div>
  </body>
</html>`,
      { headers: { 'Content-Type': 'text/html; charset=utf-8' } }
    )
  },
})

log(server.url.href)
