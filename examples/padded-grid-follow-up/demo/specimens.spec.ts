import { writeFile } from 'node:fs/promises'
import { expect, test, type Locator, type Page } from '@playwright/test'

const tolerance = 1 / 32

async function textGeometry(locator: Locator) {
  return locator.evaluate((host, threshold) => {
    const box = (element: Element) => {
      const { x, y, width, height } = element.getBoundingClientRect()
      return [x + window.scrollX, y + window.scrollY, width, height]
    }
    const content = host.querySelector('.bk-pad-content') ?? host
    const [text] = content.childNodes
    if (!(text instanceof Text) || content.childNodes.length !== 1) {
      throw new Error('The fixture probe expects one text node')
    }
    const value = text.data
    const range = new Range()
    const glyph = (node: Text, index: number) => {
      range.setStart(node, index)
      range.setEnd(node, index + 1)
      const { x, y, width, height } = range.getBoundingClientRect()
      return [x, y, width, height]
    }
    const offsets = Array.from({ length: value.length }, (_, index) => index)
    const original = offsets.map(index => glyph(text, index))
    const lineTops = [
      ...new Set(original.filter(rect => rect[2] > 0).map(rect => rect[1])),
    ]
    const visible = offsets.filter(index => /\S/.test(value[index]))
    const originalBox = box(host)
    const matches = (first: number[], second: number[]) =>
      first.every(
        (value, index) => Math.abs(value - second[index]) <= threshold
      )
    const baselines = lineTops.map(top => {
      const indices = offsets.filter(
        index => original[index][1] === top && original[index][2] > 0
      )
      const candidates = indices.filter(
        index => index < value.length && /\s/.test(value[index])
      )
      for (const offset of [
        ...candidates,
        ...indices
          .slice()
          .reverse()
          .map(index => index + 1),
      ]) {
        const end = text.splitText(offset)
        const marker = document.createElement('span')
        marker.style.cssText =
          'display:inline-block;width:0;height:0;font-size:0;line-height:0;vertical-align:baseline'
        text.after(marker)
        const baseline = marker.getBoundingClientRect().bottom
        const preserved =
          matches(originalBox, box(host)) &&
          visible.every(index => {
            const measured =
              index < offset ? glyph(text, index) : glyph(end, index - offset)
            // Splitting a text run may change local kerning. Its vertical text ranges must stay fixed.
            return matches(
              [original[index][1], original[index][3]],
              [measured[1], measured[3]]
            )
          })
        marker.remove()
        end.remove()
        text.data = value
        if (
          preserved &&
          baseline >= top &&
          baseline <= top + original[indices[0]][3] + threshold
        ) {
          return baseline + window.scrollY
        }
      }
      throw new Error(
        `The baseline probe changed the layout near line top ${top}`
      )
    })
    const style = getComputedStyle(host)
    return {
      box: originalBox,
      text: value,
      glyphs: original.map(([x, y, width, height]) => [
        x + window.scrollX,
        y + window.scrollY,
        width,
        height,
      ]),
      baselines,
      font: {
        family: style.fontFamily,
        weight: style.fontWeight,
        size: style.fontSize,
        leading: style.lineHeight,
      },
      trim: style.textBoxTrim,
      edge: style.textBoxEdge,
      borderEnd: style.borderBlockEndWidth,
      paddingEnd: style.paddingBlockEnd,
      contentMarginEnd: getComputedStyle(content).marginBlockEnd,
    }
  }, tolerance)
}

async function bounds(locator: Locator) {
  return locator.evaluate(element => {
    const { x, y, width, height } = element.getBoundingClientRect()
    return [x + window.scrollX, y + window.scrollY, width, height]
  })
}

async function ready(page: Page) {
  await expect(page.locator('#root')).toHaveAttribute(
    'data-hydration',
    'committed'
  )
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
}

function closeTo(value: number, expected: number) {
  expect(Math.abs(value - expected)).toBeLessThanOrEqual(tolerance)
}

function onGrid(value: number) {
  closeTo(value, Math.round(value / 8) * 8)
}

test('the editorial spread retains both column relationships as guides change', async ({
  page,
  browser,
}, info) => {
  const captures = []
  for (const width of [680, 390]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto(width === 680 ? '/' : '/?reading=narrow')
    await ready(page)
    const spread = page.locator('[data-figure=editorial]')
    const measure = async () => ({
      stage: await bounds(spread),
      columns: await Promise.all(
        (await spread.locator('.spread-column').all()).map(bounds)
      ),
      passage: await textGeometry(spread.locator('[data-text-role=passage]')),
      note: await textGeometry(spread.locator('[data-text-role=note]')),
      scroll: await page.evaluate(() => [
        document.documentElement.scrollWidth,
        document.documentElement.scrollHeight,
      ]),
    })
    const off = await measure()
    const passage = off.passage.baselines
    const note = off.note.baselines
    expect(passage).toHaveLength(3)
    expect(note).toHaveLength(4)
    expect(off.scroll[0]).toBe(width)
    for (const [index, baseline] of passage.entries())
      closeTo(baseline - passage[0], index * 24)
    for (const [index, baseline] of note.entries())
      closeTo(baseline - note[0], index * 16)
    for (const baseline of [...passage, ...note])
      onGrid(baseline - off.stage[1])
    closeTo(passage[0], note[0])
    closeTo(passage[2], note[3])
    for (const name of ['Off', 'Columns', 'Baselines']) {
      await page.getByRole('radio', { name, exact: true }).check()
      expect(await measure()).toEqual(off)
      await spread.screenshot({
        path: info.outputPath(`editorial-${width}-${name.toLowerCase()}.png`),
      })
    }
    captures.push({ width, ...off })
  }
  await writeFile(
    info.outputPath('editorial.json'),
    JSON.stringify({ browser: browser.version(), captures }, null, 2)
  )
})

test('one border moves the baseline, while the card wraps and stays on grid', async ({
  page,
  browser,
  browserName,
}, info) => {
  await page.goto('/')
  await ready(page)
  const border = page.locator('[data-figure=border]')
  const plain = await textGeometry(border.locator('[data-border="0"]'))
  const bordered = await textGeometry(border.locator('[data-border="1"]'))
  const origin = plain.box[1]
  closeTo(bordered.box[1], origin)
  closeTo(plain.box[3], 24)
  closeTo(bordered.box[3], 24)
  closeTo(plain.baselines[0] - origin, 16)
  closeTo(bordered.baselines[0] - origin, 15)
  expect([plain.borderEnd, bordered.borderEnd]).toEqual(['0px', '1px'])
  await border.screenshot({ path: info.outputPath('border.png') })

  const spread = page.locator('[data-figure=editorial]')
  const editorialPassage = await textGeometry(
    spread.locator('[data-text-role=passage]')
  )
  const editorialNote = await textGeometry(
    spread.locator('[data-text-role=note]')
  )
  const stage = page.locator('[data-figure=card]')
  const card = stage.getByRole('article', { name: 'Grid notes' })
  const button = card.getByRole('button', { name: 'Save note' })
  const measureCard = async () => ({
    stage: await bounds(stage),
    card: await bounds(card),
    following: await bounds(stage.locator('[data-following]')),
    passage: await textGeometry(card.locator('[data-text-role=passage]')),
    note: await textGeometry(
      stage
        .getByRole('complementary', { name: 'Margin note' })
        .locator('[data-text-role=note]')
    ),
  })
  const wide = await measureCard()
  expect(wide.passage.font).toEqual(editorialPassage.font)
  expect(wide.passage.text).toBe(editorialPassage.text)
  expect(wide.note.font).toEqual(editorialNote.font)
  expect(wide.note.text).toBe(editorialNote.text)
  await stage.screenshot({ path: info.outputPath('card-680.png') })
  await page.setViewportSize({ width: 390, height: 900 })
  await expect
    .poll(async () => (await measureCard()).passage.baselines.length)
    .toBeGreaterThan(wide.passage.baselines.length)
  const narrow = await measureCard()
  expect(narrow.passage.text).toBe(wide.passage.text)
  for (const state of [wide, narrow]) {
    onGrid(state.card[3])
    closeTo(state.following[1] - state.card[1] - state.card[3], 16)
    onGrid(state.following[1] - state.stage[1])
    for (const baseline of state.passage.baselines)
      onGrid(baseline - state.stage[1])
  }
  await stage.screenshot({ path: info.outputPath('card-390.png') })
  const radio = page.getByRole('radio', { name: 'Off', exact: true })
  // The default macOS WebKit tab mode uses Option+Tab to visit every control.
  const tab =
    browserName === 'webkit' && process.platform === 'darwin'
      ? 'Alt+Tab'
      : 'Tab'
  await page.keyboard.press(tab)
  await expect(radio).toBeFocused()
  await page.keyboard.press(tab)
  await expect(button).toBeFocused()
  const control = await button.evaluate(node => ({
    focusVisible: node.matches(':focus-visible'),
    outline: getComputedStyle(node).outlineWidth,
    width: node.getBoundingClientRect().width,
    height: node.getBoundingClientRect().height,
  }))
  expect(control.focusVisible).toBe(true)
  expect(Number.parseFloat(control.outline)).toBeGreaterThan(0)
  expect(control.width).toBeGreaterThanOrEqual(24)
  expect(control.height).toBeGreaterThanOrEqual(24)
  await page.keyboard.press('Space')
  await expect(button).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Enter')
  await expect(button).toHaveAttribute('aria-pressed', 'false')
  await page.keyboard.press(`Shift+${tab}`)
  await expect(radio).toBeFocused()
  await writeFile(
    info.outputPath('border-and-card.json'),
    JSON.stringify(
      {
        browser: browser.version(),
        origin,
        plain,
        bordered,
        wide,
        narrow,
        control,
        tab,
      },
      null,
      2
    )
  )
})

test('server HTML remains observable before and after releasing hydration', async ({
  page,
  browser,
}, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text())
  })
  const response = await page.goto('/ssr?hydrate=hold')
  if (!response)
    throw new Error('The server did not return a navigation response')
  const html = await response.text()
  expect(html).toContain('data-hydration="held"')
  expect(html.match(/I used to nudge a heading onto the line/g)).toHaveLength(2)
  await writeFile(info.outputPath('server.html'), html)

  const root = page.locator('#root')
  const section = page.getByRole('region', { name: 'Server-rendered text' })
  const release = page.getByRole('button', { name: 'Release hydration' })
  const measure = async () => {
    const captures = await Promise.all(
      ['box', 'css'].map(async variant => {
        const scope = page.locator(`[data-variant=${variant}]`)
        return {
          variant,
          origin: await bounds(scope),
          text: await textGeometry(scope.locator('[data-text-role=passage]')),
          following: await bounds(scope.locator('[data-following]')),
        }
      })
    )
    return Object.fromEntries(
      captures.map(capture => [capture.variant, capture])
    )
  }
  const support = await page.evaluate(async () => {
    await document.fonts.ready
    return {
      fonts: document.fonts.status,
      trim: CSS.supports('text-box: trim-both cap alphabetic'),
      rounding: CSS.supports('padding-top: round(up, 1cap, 8px)'),
    }
  })
  expect(support).toEqual({ fonts: 'loaded', trim: true, rounding: true })
  await expect(release).toBeEnabled()
  await expect(root).toHaveAttribute('data-hydration', 'held')
  const held = await measure()
  await section.screenshot({ path: info.outputPath('ssr-held.png') })
  await release.click()
  await ready(page)
  await expect.poll(async () => (await measure()).box.text.box[3] % 8).toBe(0)
  const hydrated = await measure()
  await section.screenshot({ path: info.outputPath('ssr-hydrated.png') })
  expect(hydrated.css.text.box).toEqual(held.css.text.box)
  expect(hydrated.css.text.baselines).toEqual(held.css.text.baselines)
  expect(hydrated.box.text.box[3]).not.toBe(held.box.text.box[3])
  for (const state of [held, hydrated]) {
    expect(state.box.text.text).toBe(state.css.text.text)
    expect(state.box.text.font).toEqual(state.css.text.font)
    expect(state.box.text.edge).toBe(state.css.text.edge)
  }
  await page.setViewportSize({ width: 390, height: 900 })
  await expect.poll(async () => (await measure()).box.text.box[3] % 8).toBe(0)
  const resized = await measure()
  expect(resized.box.text.baselines.length).toBeGreaterThan(
    hydrated.box.text.baselines.length
  )
  expect(errors).toEqual([])
  await writeFile(
    info.outputPath('ssr.json'),
    JSON.stringify(
      { browser: browser.version(), support, held, hydrated, resized, errors },
      null,
      2
    )
  )
})
