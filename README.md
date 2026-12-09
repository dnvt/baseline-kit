# Baseline Kit

![Build Status](https://img.shields.io/github/actions/workflow/status/dnvt/baseline-kit/test.yml)
[![npm version](https://img.shields.io/npm/v/baseline-kit)](https://www.npmjs.com/package/baseline-kit)
![License](https://img.shields.io/github/license/dnvt/baseline-kit)

Put text on a baseline grid, and keep it there.

Text rarely lines up with a grid: a line box includes the font's ascender and
descender space, so its height says nothing about where the baseline sits.
Baseline Kit fixes that, following my
[Padded Grid article](https://medium.com/design-bootcamp/the-padded-grid-a-designers-hack-to-achieve-baseline-fit-fc40d022bc84).
`Box` trims its text to the baseline with CSS
[`text-box-trim`](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/text-box-trim),
measures it, and pads it so its height is a whole number of grid rows. When
a Box starts on a grid line and its bottom padding is a multiple of the base,
its baseline lands on the grid, and the next Box starts on a grid line too.
It keeps them there as fonts load, text rewraps, or the reader changes their
text size.

The same components and stylesheet work in React 19 and in Remix 3 without
React.

![Demo visual](https://raw.githubusercontent.com/dnvt/baseline-kit/main/kit.png)

Try it live at [dnvt.me/baseline-kit](https://dnvt.me/baseline-kit): change the
font, the trim or the size, and watch each block land back on the grid.

## Install

```shell
npm install baseline-kit react@19 react-dom@19   # React
npm install baseline-kit remix@3                 # Remix 3, no React
```

React runs on Node.js 18+; Remix 3 needs Node.js 24.3+.

## Quick start

```tsx
import 'baseline-kit/styles'
import 'baseline-kit/theme' // optional colors
import { Baseline, Box, Config } from 'baseline-kit'

export function App() {
  return (
    <Config base={8}>
      <main style={{ position: 'relative' }}>
        <Baseline height="100%" debugging="visible" />
        <Box as="h1" snapping="height" snapEdge="top">
          A heading on the grid
        </Box>
        <Box snapping="height" snapEdge="top">
          <p>Body copy on the grid.</p>
        </Box>
      </main>
    </Config>
  )
}
```

In Remix 3, import from `baseline-kit/remix` and link the stylesheet in the
document head (server modules can't import CSS). Serve it with Remix's asset
server, allowing both packages:

```ts
import { fileURLToPath } from 'node:url'
import { createAssetServer } from 'remix/assets'

export const assetServer = createAssetServer({
  basePath: '/assets',
  rootDir: process.cwd(),
  allowFiles: ['app/**/public/**'],
  allowPackages: ['remix', 'baseline-kit'],
})
export const stylesHref = await assetServer.getHref(
  fileURLToPath(import.meta.resolve('baseline-kit/styles'))
)
```

For server rendering, import `renderToStream` from `baseline-kit/remix/server`
instead of `remix/component/server`, so `Config` reaches client entries (see
the [server example](https://github.com/dnvt/baseline-kit/blob/main/tests/browser/remix-ssr.ts)).
It supports `@remix-run/component` 1.0–1.1 and 1.4 or a later 1.x; on 1.2–1.3 it asks you to update.

## Keeping text on the grid

- **Wrap text in `Box`** with `snapping="height"` and `snapEdge="top"`. Start
  the Box on a grid line and trim the text’s end to the alphabetic baseline.
  The snap adds space above the text and rounds the Box’s outer height up to
  whole rows. The distance from the last baseline to the box’s bottom edge
  must also be a whole number of rows. It includes padding, border, and any
  intervening content margin. On an 8px grid, 7px of bottom padding and a 1px
  bottom border give one row below the last baseline.
- **Keep the text a direct child of the Box.** `text-box-trim` doesn't
  inherit, so text nested deeper needs `text-box-trim: trim-both` itself; its
  edge (`text-box-edge`) inherits.
- **Trim to cap height** with `--bk-text-box-edge: cap alphabetic` on a Box
  or an ancestor; the default is `ex alphabetic`.
- **Give `line-height` in multiples of the base**, such as `24px` on an 8px
  base. With the last baseline aligned, all lines align when the rendered
  baselines are whole rows apart. Tall inline content can enlarge a line box
  and change that interval, and so can a run that is no taller but sits
  higher or lower: another font's metrics, a `vertical-align` such as `super`
  or `middle`, or a mix of sizes. Keep the margin or gap between Boxes in
  whole rows so the next Box starts on a grid line.
- **Follow the reader's text size** with a rem base: `Config base="0.5rem"`
  makes the grid half the root font size, and `line-height: 1.5rem` keeps
  lines on it. The server renders it at 16px; the client switches to the live
  size.
- **Let Boxes size from their content.** They re-snap whenever it changes; a
  fixed `height` can't grow with larger text.
- **Keep measured Boxes clear of size-changing CSS transforms.** A transform
  such as `scale()` on the Box or an ancestor changes the rectangle that
  Baseline Kit measures. It applies the correction in layout pixels, so the
  resulting height and baseline can miss the grid. Baseline Kit accounts for
  the CSS `zoom` property when normalizing this measurement. Browser page zoom
  is a separate setting.

`Box` snapping modes: `clamp` (default) keeps block padding under one base and
corrects the bottom; `height` keeps your padding and rounds the height up;
`none` keeps the padding you set. `as` renders a Box as a heading, `p`,
`label`, or another text element.

Browsers without `text-box` support keep their normal text metrics. A base
that isn't a whole number of layout units (0.5rem at a 15.3px root) is
approximated: each Box lands within 1/32px, and the differences add up down a
long stack.

## Components

| Component | Purpose |
| --- | --- |
| `Box` | Wraps text, trims it to its baseline, and snaps its height to the grid. |
| `Baseline` | Horizontal baseline-grid overlay. |
| `Guide` | Column-grid overlay. |
| `Padder` | Padding that snaps to the grid. |
| `Spacer` | Space; its height rounds to the base. |
| `Config` | Scoped base, colors, and debugging defaults. |

Sizes are numbers in px, or CSS lengths such as `'3rem'` or `'50%'` that
follow the page; Spacer heights and Guide gaps round to the base. `debugging`
is `visible`, `hidden` (layout kept), or `none`.

## Styling

Import `baseline-kit/styles` once (`baseline-kit/theme` adds light and dark
colors; `baseline-kit/reset` is an optional reset). Every rule weighs one
class, so your own CSS loaded after it wins. With Tailwind v4, put it in a
layer before your utilities:

```css
@layer theme, base, baseline-kit, components, utilities;
@import 'tailwindcss';
@import 'baseline-kit/styles' layer(baseline-kit);
```

## More

- Upgrading from 6.x, and every change: the
  [changelog](https://github.com/dnvt/baseline-kit/blob/main/CHANGELOG.md).
- [Contributing](https://github.com/dnvt/baseline-kit/blob/main/CONTRIBUTING.md).

MIT licensed. © [François Denavaut](https://github.com/dnvt).
