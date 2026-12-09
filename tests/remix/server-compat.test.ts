import { describe, expect, it } from 'vitest'
import {
  checkStockSource,
  serverPathForVersion,
  STOCK_MARKER,
} from '@baseline-kit/remix/server-compat'

// Synthetic stand-ins for @remix-run/component's server/stream.js: only the
// presence of the 1.4 marker matters to the check.
const withMarker = `function createHydrationPropsReplacer(context, initialParentHandle) {\n    ${STOCK_MARKER}(target, parentHandle) {}\n}\n`
const withoutMarker =
  'function createHydrationPropsReplacer(context, frameState) {\n}\n'

describe('serverPathForVersion', () => {
  it.each(['1.0.0', '1.1.0', '1.1.3', '1.1.0-pre.1'])(
    'patches %s',
    (version) => {
      expect(serverPathForVersion(version)).toBe('patch')
    }
  )

  it.each(['1.2.0', '1.3.0', '1.3.9'])(
    'refuses %s with an update instruction',
    (version) => {
      expect(() => serverPathForVersion(version)).toThrow(
        `@remix-run/component ${version}: it drops nested Config scope in client-entry props. Update @remix-run/component to 1.4 or a later 1.x`
      )
    }
  )

  it.each(['1.4.0', '1.5.0', '1.10.0', '1.4.1-pre.0', '1.4.0+build.1'])(
    'uses the stock renderer on %s',
    (version) => {
      expect(serverPathForVersion(version)).toBe('stock')
    }
  )

  it.each(['2.0.0', '0.9.0', 'not-a-version', ''])(
    'refuses %j and names the supported versions',
    (version) => {
      expect(() => serverPathForVersion(version)).toThrow(
        'It supports 1.0–1.1 or 1.4 and later 1.x.'
      )
    }
  )
})

describe('checkStockSource', () => {
  it('accepts source that keeps parent handles', () => {
    expect(() => checkStockSource('1.4.0', withMarker)).not.toThrow()
  })

  it.each([
    ['without the parent-handle code', withoutMarker],
    ['when the server module is missing', undefined],
  ])('fails closed %s', (_case, source) => {
    expect(() => checkStockSource('1.4.0', source)).toThrow(
      'expected @remix-run/component 1.4.0 to keep parent handles'
    )
  })
})
