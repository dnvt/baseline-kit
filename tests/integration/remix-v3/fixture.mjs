import { renderToString } from 'baseline-kit/remix/server'
import { clientEntry } from 'remix/component'
import { jsx } from 'remix/component/jsx-runtime'
import { renderToString as upstreamRenderToString } from 'remix/component/server'
import {
  Baseline,
  Box,
  Config,
  Guide,
  Padder,
  Spacer,
} from 'baseline-kit/remix'

export async function renderFixture() {
  return renderToString(
    jsx(Config, {
      domDiagnostics: true,
      baseline: {
        debugging: 'visible',
        colors: { line: '#ff0000', flat: '#00ff00' },
      },
      box: {
        debugging: 'visible',
        colors: {
          line: '#112233',
          flat: '#223344',
          text: '#334455',
        },
      },
      spacer: {
        debugging: 'visible',
        colors: {
          line: '#445566',
          flat: '#556677',
          text: '#667788',
        },
      },
      children: [
        jsx('p', {
          id: 'packed-remix-content',
          children: 'Packed Remix fixture content.',
        }),
        jsx('section', {
          id: 'packed-remix-baseline',
          style: { position: 'relative', width: 320, height: 160 },
          children: jsx(Baseline, {
            base: 8,
            width: '100%',
            height: '100%',
            debugging: 'visible',
          }),
        }),
        jsx(Box, { children: 'Packed Box content.' }),
        jsx(Spacer, { variant: 'flat', height: 16 }),
        jsx(Padder, { block: [8, 8], children: 'Packed Padder content.' }),
        jsx(Guide, {
          variant: 'fixed',
          columns: 4,
          debugging: 'visible',
        }),
      ],
    })
  )
}

/** Whether the kit's server entry is Remix's own renderer (component 1.4+). */
export const usesUpstreamRenderer = renderToString === upstreamRenderToString

/**
 * A nested Config inside a client entry's serialized children, as in
 * tests/remix/server.test.ts. Returns the server HTML and the entry's props.
 */
export async function renderNestedScope() {
  const Forwarder = clientEntry(
    '/app.js#Forwarder',
    (handle) => () => jsx('div', { children: handle.props.children })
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
  const data = html.match(
    /<script type="application\/json" id="rmx-data">(.*?)<\/script>/s
  )?.[1]
  const entry = Object.values(JSON.parse(data ?? '{"h":{}}').h).find(
    (candidate) => candidate.exportName === 'Forwarder'
  )
  return { html, children: entry?.props.children ?? [] }
}
