import { expect, test, type Page } from '@playwright/test'

/**
 * One test per claim in the README's "Keeping text on the grid" section.
 * Each title starts `README: <the claim's bold lead>`, which
 * scripts/check-readme-claims.js matches against the README so that a new
 * claim cannot land without a test. The fixtures are in readme-claims.tsx.
 * When a claim fails here, either the browser behaviour or the README has
 * drifted: fix whichever is wrong, never the measurement.
 */

type Measured = {
  boxes: { top: number; height: number; layoutHeight: number }[]
  probes: number[]
  contentHeight: number | null
  nested: { trim: string; edge: string; height: number } | null
  textBox: boolean
}

const measure = (page: Page, id: string) =>
  page.evaluate((claim): Measured => {
    const section = document.querySelector<HTMLElement>(
      `[data-claim="${claim}"]`
    )!
    const origin = section.getBoundingClientRect().top
    const nested = section.querySelector('[data-nested]')
    const content = section.querySelector<HTMLElement>('.bk-pad-content')
    return {
      boxes: Array.from(
        section.querySelectorAll<HTMLElement>(':scope .bk-box')
      ).map((box) => {
        const rect = box.getBoundingClientRect()
        return {
          top: rect.top - origin,
          height: rect.height,
          layoutHeight: box.offsetHeight,
        }
      }),
      probes: Array.from(section.querySelectorAll('[data-probe]')).map(
        (probe) => probe.getBoundingClientRect().bottom - origin
      ),
      contentHeight: content ? content.scrollHeight : null,
      nested: nested
        ? {
            trim: getComputedStyle(nested).getPropertyValue('text-box-trim'),
            edge: getComputedStyle(nested).getPropertyValue('text-box-edge'),
            height: nested.getBoundingClientRect().height,
          }
        : null,
      textBox: CSS.supports('text-box-trim', 'trim-both'),
    }
  }, id)

/** Distance from `value` to the nearest line of a `base` grid. */
const offGrid = (value: number, base: number) => {
  const remainder = ((value % base) + base) % base
  return Math.min(remainder, base - remainder)
}

/**
 * On the grid within one layout unit (1/64px in Chromium and WebKit, 1/60px
 * in Firefox), or `tolerance`.
 */
const onGrid = (value: number, base = 8, tolerance = 1 / 50) =>
  offGrid(value, base) < tolerance

test.beforeEach(async ({ page }, testInfo) => {
  if (testInfo.title.includes('rem base')) return
  await page.goto('/?claims')
  await page.locator('#readme-claims[data-hydrated]').waitFor()
  // The Boxes snap after hydration: wait until the first one has snapped to
  // whole rows, whatever its height, so each test asserts its own values.
  await expect
    .poll(async () => {
      const height = (await measure(page, 'end-pad8')).boxes[0]?.height ?? 0
      return height > 0 && onGrid(height)
    })
    .toBe(true)
})

test('the grid helper reports a probe 3px off a grid line (negative control)', async ({
  page,
}) => {
  const top = await page
    .locator('[data-claim="control-off-grid"] [data-control]')
    .evaluate(
      (element) =>
        element.getBoundingClientRect().top -
        element.parentElement!.getBoundingClientRect().top
    )
  expect(top).toBe(11)
  expect(offGrid(top, 8)).toBe(3)
  expect(onGrid(top)).toBe(false)
})

test('README: Wrap text in Box: the last baseline lands on a grid line when its distance to the bottom edge is whole rows', async ({
  page,
}) => {
  // 8px bottom padding: one row below the last baseline.
  const pad8 = await measure(page, 'end-pad8')
  expect(pad8.boxes[0].height).toBe(24)
  expect(onGrid(pad8.probes[0])).toBe(true)

  // The README's worked example: 7px padding and a 1px border make one row.
  const pad7Border = await measure(page, 'end-pad7-border')
  expect(pad7Border.boxes[0].height).toBe(24)
  expect(onGrid(pad7Border.probes[0])).toBe(true)

  // Padding alone is not the condition: 8px and a 1px border miss by 1px.
  const pad8Border = await measure(page, 'end-pad8-border')
  expect(pad8Border.boxes[0].height).toBe(24)
  expect(offGrid(pad8Border.probes[0], 8)).toBeCloseTo(1, 2)
})

test('README: Keep the text a direct child of the Box: text-box-trim does not inherit, so a grandchild trims only with its own trim-both, and its edge inherits', async ({
  page,
  browserName,
}) => {
  // The stylesheet trims the Box's direct child elements: a direct child
  // holding the text is trimmed and its last baseline lands on the grid.
  const direct = await page
    .locator('[data-claim="direct-child-element"] [data-direct]')
    .evaluate((element) => [
      getComputedStyle(element).getPropertyValue('text-box-trim'),
      element.getBoundingClientRect().height,
    ])
  expect(direct[0]).toBe('trim-both')
  expect(direct[1] as number).toBeLessThan(24)
  expect(onGrid((await measure(page, 'direct-child-element')).probes[0])).toBe(
    true
  )

  const untrimmed = await measure(page, 'nested-grandchild')
  const trimmed = await measure(page, 'nested-grandchild-trimmed')
  expect(untrimmed.textBox).toBe(true)
  // The trim does not reach a grandchild of the Box's content.
  expect(untrimmed.nested!.trim).toBe('none')
  expect(trimmed.nested!.trim).toBe('trim-both')
  // Its edge does: the Box's --bk-text-box-edge reaches both.
  expect(untrimmed.nested!.edge).toBe('cap alphabetic')
  expect(trimmed.nested!.edge).toBe('cap alphabetic')
  // With its own trim the grandchild is trimmed below its 24px line.
  expect(trimmed.nested!.height).toBeLessThan(24)
  // Without it, Chromium and WebKit keep the full 24px line. Firefox 155
  // trims the inline-block anyway, so there the README's advice is more
  // cautious than needed; if either changes, revisit the README.
  if (browserName === 'firefox') {
    expect(untrimmed.nested!.height).toBeLessThan(24)
  } else {
    expect(untrimmed.nested!.height).toBe(24)
  }
})

test('README: Trim to cap height: --bk-text-box-edge switches the trim from ex to cap', async ({
  page,
}) => {
  const ex = await measure(page, 'end-pad8')
  const cap = await measure(page, 'edge-cap')
  const edgeOf = (claim: string) =>
    page
      .locator(`[data-claim="${claim}"] .bk-pad-content`)
      .evaluate((element) =>
        getComputedStyle(element).getPropertyValue('text-box-edge')
      )
  expect(await edgeOf('end-pad8')).toBe('ex alphabetic')
  expect(await edgeOf('edge-cap')).toBe('cap alphabetic')
  // Cap height is taller than x-height, so the cap-trimmed text is taller.
  expect(cap.contentHeight!).toBeGreaterThan(ex.contentHeight!)
  // And the Box still snaps its last baseline onto the grid.
  expect(onGrid(cap.probes[0])).toBe(true)

  // Set on an ancestor, the variable reaches the Box the same way.
  const ancestor = await measure(page, 'edge-cap-ancestor')
  expect(await edgeOf('edge-cap-ancestor')).toBe('cap alphabetic')
  expect(ancestor.contentHeight).toBe(cap.contentHeight)
  expect(onGrid(ancestor.probes[0])).toBe(true)
})

test('README: Give line-height in multiples of the base: whole-row baselines keep every line on the grid; tall inline content changes the interval', async ({
  page,
}) => {
  const lines = await measure(page, 'lines')
  expect(lines.boxes[0].height).toBe(72)
  expect(lines.probes.map((probe) => onGrid(probe))).toEqual([true, true, true])
  expect(lines.probes[1] - lines.probes[0]).toBeCloseTo(24, 2)

  // A 37px inline-block enlarges the second line box: the last baseline is
  // still snapped, but the first line no longer sits a whole row above.
  const tall = await measure(page, 'lines-tall-inline')
  expect(onGrid(tall.probes[2])).toBe(true)
  expect(tall.probes[1] - tall.probes[0]).not.toBeCloseTo(24, 0)
  expect(onGrid(tall.probes[0])).toBe(false)

  // A run raised with vertical-align: super, no taller than the line, also
  // moves the second line's baseline off the whole-row interval.
  const raised = await measure(page, 'lines-super')
  expect(onGrid(raised.probes[2])).toBe(true)
  expect(raised.probes[1] - raised.probes[0]).not.toBeCloseTo(24, 0)
  expect(onGrid(raised.probes[0])).toBe(false)

  // A whole-row gap starts the next Box on a grid line; a 12px gap does not.
  const stacked = await measure(page, 'stacked')
  expect(stacked.boxes[1].top).toBeCloseTo(40, 2)
  expect(stacked.probes.map((probe) => onGrid(probe))).toEqual([true, true])
  const offRow = await measure(page, 'stacked-off-row')
  expect(onGrid(offRow.boxes[1].top)).toBe(false)
  expect(onGrid(offRow.probes[1])).toBe(false)
})

for (const root of [16, 20]) {
  test(`README: Follow the reader's text size: a 0.5rem rem base follows a ${root}px root on the client`, async ({
    page,
  }) => {
    await page.goto(`/?claims&root=${root}`)
    await page.locator('#readme-claims[data-hydrated]').waitFor()
    const base = root / 2
    await expect
      .poll(async () => {
        const rem = await measure(page, 'rem')
        return [
          rem.boxes[0]?.height,
          ...rem.probes.map((probe) => onGrid(probe, base, 1 / 32)),
        ]
      })
      .toEqual([5 * base, true, true])
  })
}

test('README: Let Boxes size from their content: a Box re-snaps when its content grows, and a fixed height cannot grow', async ({
  page,
}) => {
  const before = await measure(page, 'content-sized')
  expect(before.boxes[0].height).toBe(24)
  await page
    .locator('[data-claim="content-sized"] [data-grow]')
    .evaluate((element) => {
      element.append(
        ' and more words, enough to wrap this Box onto a second and a third line inside its narrow column'
      )
    })
  await expect
    .poll(async () => {
      const after = await measure(page, 'content-sized')
      return [
        after.boxes[0].height > 24,
        onGrid(after.boxes[0].height),
        onGrid(after.probes[0]),
      ]
    })
    .toEqual([true, true, true])

  const fixed = await measure(page, 'fixed-height')
  expect(fixed.boxes[0].height).toBe(24)
  expect(fixed.contentHeight!).toBeGreaterThan(24)
})

test('README: Keep measured Boxes clear of size-changing CSS transforms: CSS zoom stays on the grid, scale() can miss it', async ({
  page,
}) => {
  // CSS zoom is accounted for: on the grid in unzoomed px, within 1/32px.
  const zoom = await measure(page, 'zoom')
  expect(zoom.boxes[0].layoutHeight).toBe(24)
  expect(onGrid(zoom.boxes[0].height / 0.8, 8, 1 / 32)).toBe(true)
  expect(onGrid(zoom.probes[0] / 0.8, 8, 1 / 32)).toBe(true)

  // scale() changes the measured rectangle while the correction is applied
  // in layout px, so the Box misses the grid. If this starts passing on the
  // grid, the README's limit is out of date.
  const scale = await measure(page, 'scale')
  expect(onGrid(scale.boxes[0].layoutHeight)).toBe(false)
  expect(onGrid(scale.probes[0] / 0.8, 8, 1 / 32)).toBe(false)
})
