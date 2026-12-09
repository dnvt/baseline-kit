/**
 * Decides how the Node-only Remix server entry renders for the installed
 * `@remix-run/component`. Remix 3 accepts any component 1.x, and the
 * versions differ in whether nested provider context survives serialization
 * into client-entry props:
 *
 * - 1.0–1.1 lose it; the entry patches their source (`'patch'`).
 * - 1.2–1.3 lose it too, and the patch's anchor is gone; unsupported.
 * - 1.4 and later 1.x keep it by tracking parent handles; the entry uses
 *   Remix's own renderer (`'stock'`).
 *
 * The version picks the path so an unsupported install gets an actionable
 * message; each path then checks the source shape it relies on.
 */
export type ServerPath = 'patch' | 'stock'

const SUPPORTED = '1.0–1.1 or 1.4 and later 1.x'
/** Present in 1.4's hydration props replacer, which keeps the parent handle. */
export const STOCK_MARKER = 'function recordParentHandle'

/**
 * Picks the path from the installed version alone, before any Remix source is
 * read, so an unsupported install always gets this message.
 */
export function serverPathForVersion(version: string): ServerPath {
  const match = /^(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/.exec(version)
  const major = Number(match?.[1])
  const minor = Number(match?.[2])
  if (!match || major !== 1) {
    throw new Error(
      `baseline-kit/remix/server does not support @remix-run/component ${version}. It supports ${SUPPORTED}.`
    )
  }
  if (minor <= 1) return 'patch'
  if (minor <= 3) {
    throw new Error(
      `baseline-kit/remix/server does not support @remix-run/component ${version}: it drops nested Config scope in client-entry props. Update @remix-run/component to 1.4 or a later 1.x (Remix 3 accepts it).`
    )
  }
  return 'stock'
}

/**
 * On the stock path, requires the code that keeps parent handles; `source` is
 * undefined when Remix's server module is not where 1.4 keeps it.
 */
export function checkStockSource(
  version: string,
  source: string | undefined
): void {
  if (!source?.includes(STOCK_MARKER)) {
    throw new Error(
      `baseline-kit/remix/server expected @remix-run/component ${version} to keep parent handles while serializing client-entry props, and could not find that code. Check this entry against the installed version.`
    )
  }
}
