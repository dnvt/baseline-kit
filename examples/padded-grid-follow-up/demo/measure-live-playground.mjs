import { mkdir, writeFile } from 'node:fs/promises'
import { chromium, webkit } from 'playwright'

const source = 'https://dnvt.me/baseline-kit'
const viewport = { width: 390, height: 844 }
const stage = '.bk-demo__render'
const paragraph = `${stage} .bk-demo__specimen[data-style="body"]`
const content = `${paragraph} .bk-pad-content`

async function waitForStableBox(page, lineHeight) {
	await page.evaluate(() => document.fonts.ready.then(() => true))
	await page.waitForFunction(
		({ paragraph, content, lineHeight }) => {
			const host = document.querySelector(paragraph)
			const text = document.querySelector(content)
			return host.dataset.bkSnapState === 'measured' &&
				getComputedStyle(text).lineHeight === `${lineHeight}px` &&
				document.querySelector('[data-bk-demo-readout]').dataset.style === 'body' &&
				document.querySelector('[data-bk-demo-status]').dataset.total === '6'
		},
		{ paragraph, content, lineHeight },
	)
	return page.evaluate(async ({ stage, paragraph, content }) => {
		const elements = [stage, paragraph, content].map(selector => document.querySelector(selector))
		const readout = document.querySelector('[data-bk-demo-readout]')
		const status = document.querySelector('[data-bk-demo-status]')
		const geometry = () => [elements.map(element => {
			const { y, height, width } = element.getBoundingClientRect()
			return [y + scrollY, height, width]
		}), readout.textContent, status.textContent]
		const readoutMatches = () => Math.abs(Number(readout.dataset.height) - elements[1].getBoundingClientRect().height) <= 1 / 32
		let previous = JSON.stringify(geometry())
		let stableFrames = 0
		for (let frame = 0; frame < 60; frame++) {
			await new Promise(requestAnimationFrame)
			const current = JSON.stringify(geometry())
			stableFrames = current === previous && readoutMatches() ? stableFrames + 1 : 0
			if (stableFrames === 12) return stableFrames
			previous = current
		}
		throw new Error('Paragraph geometry never settled')
	}, { stage, paragraph, content })
}

async function readCase(page, lineHeight) {
	await page.getByRole('spinbutton', { name: 'Line height' }).fill(String(lineHeight))
	const stableAnimationFrames = await waitForStableBox(page, lineHeight)
	const state = await page.evaluate(({ stage, paragraph, content }) => {
		const host = document.querySelector(paragraph)
		const text = document.querySelector(content)
		const stageElement = document.querySelector(stage)
		const demo = document.querySelector('[data-bk-demo]')
		const status = document.querySelector('[data-bk-demo-status]')
		const readout = document.querySelector('[data-bk-demo-readout]')
		const node = [...text.childNodes].find(child => child.nodeType === Node.TEXT_NODE && child.textContent.trim())
		const sourceText = node.data
		const glyph = new Range()
		const style = getComputedStyle(text)
		const base = Number(demo.dataset.base)
		const origin = stageElement.getBoundingClientRect().top
		const gridOrigin = demo.querySelector('.bk-demo__grid').getBoundingClientRect().top
		const boxBounds = () => {
			const { top, bottom, height, width } = host.getBoundingClientRect()
			return { start: top - origin, end: bottom - origin, height, width }
		}
		const before = boxBounds()
		function glyphPositions(textNodes) {
			const positions = []
			for (const textNode of textNodes) {
				for (let index = 0; index < textNode.length; index++) {
					if (!textNode.data[index].trim()) continue
					glyph.setStart(textNode, index)
					glyph.setEnd(textNode, index + 1)
					positions.push(glyph.getBoundingClientRect().top)
				}
			}
			return positions
		}
		const original = glyphPositions([node])
		const byLine = new Map()
		let index = 0
		for (let character = 0; character < sourceText.length; character++) {
			if (!sourceText[character].trim()) continue
			const glyphTop = original[index++]
			const indices = byLine.get(glyphTop) ?? []
			indices.push(character)
			byLine.set(glyphTop, indices)
		}
		const lines = [...byLine].map(([glyphTop, indices], line) => {
			const whitespace = indices.filter(character => /\s/u.test(sourceText[character + 1] ?? ''))
			const sample = whitespace.length ? whitespace : indices
			const split = sample[Math.floor(sample.length / 2)] + 1
			const tail = node.splitText(split)
			const marker = document.createElement('span')
			marker.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline'
			text.insertBefore(marker, tail)
			const absolute = marker.getBoundingClientRect().top
			const baselineY = absolute - origin
			const phase = ((baselineY % base) + base) % base
			const matched = JSON.stringify(original) === JSON.stringify(glyphPositions([node, tail]))
			const boundsMatched = JSON.stringify(before) === JSON.stringify(boxBounds())
			marker.remove()
			node.appendData(tail.data)
			tail.remove()
			if (!matched || !boundsMatched || node.data !== sourceText) {
				throw new Error(`Baseline marker changed the glyph positions or box on line ${line + 1}`)
			}
			return {
				line: line + 1,
				baselineY,
				baselineDocumentY: absolute + scrollY,
				glyphTopY: glyphTop - origin,
				phase,
				nearestGridDistance: Math.min(phase, base - phase),
			}
		})
		const field = name => demo.querySelector(`[name="bk-demo-${name}"]`)
		const checkedValue = name => demo.querySelector(`[name="bk-demo-${name}"]:checked`).value
		return {
			viewport: { width: innerWidth, height: innerHeight, devicePixelRatio },
			controls: {
				selected: demo.querySelector('[role="tab"][aria-selected="true"]').textContent.trim(),
				base,
				trim: checkedValue('trim'),
				padding: checkedValue('pad'),
				syncLineHeight: field('sync').checked,
				lineHeight: Number(field('line').value),
				gridVisible: demo.dataset.grid === 'on',
			},
			font: {
				status: document.fonts.status,
				interAvailable: document.fonts.check(`${style.fontSize} Inter`),
				family: style.fontFamily,
				size: style.fontSize,
				weight: style.fontWeight,
			},
			computed: {
				lineHeight: style.lineHeight,
				trim: style.textBoxTrim,
				edge: style.textBoxEdge,
				textBoxSupported: CSS.supports('text-box', 'trim-both cap alphabetic'),
				boxState: host.dataset.bkSnapState,
			},
			stageOriginDocumentY: origin + scrollY,
			gridOriginDocumentY: gridOrigin + scrollY,
			box: before,
			lines,
			advances: lines.slice(1).map(({ baselineY }, at) => baselineY - lines[at].baselineY),
			wrapPreserved: JSON.stringify(original) === JSON.stringify(glyphPositions([node])),
			badge: status.textContent.trim(),
			paragraphReadout: readout.textContent.trim(),
		}
	}, { stage, paragraph, content })
	if (!state.wrapPreserved || state.lines.length !== 6 || state.advances.some(advance => advance !== lineHeight)) {
		throw new Error(`${lineHeight}px case failed line-count, wrap, or line-advance checks`)
	}
	const { controls, font, computed } = state
	if (controls.selected !== 'P' || controls.base !== 8 || controls.trim !== 'cap' || controls.padding !== 'auto' ||
		controls.syncLineHeight || controls.lineHeight !== lineHeight || !controls.gridVisible ||
		font.status !== 'loaded' || !font.interAvailable || !computed.textBoxSupported || computed.boxState !== 'measured') {
		throw new Error(`${lineHeight}px case did not meet the fixed sample conditions`)
	}
	return { ...state, stableAnimationFrames }
}

const observed = []
for (const engine of [chromium, webkit]) {
	const browser = await engine.launch()
	try {
		const page = await browser.newPage({ viewport })
		const errors = []
		page.on('pageerror', error => errors.push(error.message))
		const response = await page.goto(source, { waitUntil: 'domcontentloaded' })
		if (response.status() !== 200) throw new Error(`Live page returned ${response.status()}`)
		await page.locator('[data-bk-demo][data-panel="ready"]').waitFor()
		await page.getByRole('tab', { name: 'P', exact: true }).click()
		await page.locator('[data-bk-demo][data-style="body"]').waitFor()
		await page.getByRole('checkbox', { name: 'Sync line height with Grid size' }).uncheck()
		const cases = []
		for (const lineHeight of [24, 25]) cases.push(await readCase(page, lineHeight))
		if (errors.length) throw new Error(errors.join('\n'))
		observed.push({ browser: engine.name(), version: browser.version(), httpStatus: response.status(), cases })
	} finally {
		await browser.close()
	}
}

const differingGeometry = observed.some(({ cases }) => cases.some((state, at) => {
	return JSON.stringify(state.lines.map(({ baselineY }) => baselineY)) !==
		JSON.stringify(observed[0].cases[at].lines.map(({ baselineY }) => baselineY))
}))
if (differingGeometry) throw new Error('Browser baseline coordinates differ. Check the figure before regenerating evidence.')

const outputDirectory = new URL('./test-results/', import.meta.url)
await mkdir(outputDirectory, { recursive: true })
await writeFile(new URL('live-playground.json', outputDirectory), JSON.stringify({
	capturedAt: new Date().toISOString(),
	url: source,
	method: 'A zero-size inline baseline marker is placed at an interior word boundary per rendered line. Each marker is removed immediately. All nonspace glyph vertical positions and the paragraph outer bounds are compared with the untouched specimen while the marker is present.',
	coordinateSystem: 'CSS pixels, downward from the top of .bk-demo__render. Grid phase is baselineY modulo the 8px stage base.',
	badgeScope: 'The live badge counts the last baseline of each of the six specimens.',
	browserGeometryAgrees: !differingGeometry,
	comparisonWithEarlierReview: observed.every(({ cases }) =>
		cases[1].lines.map(({ phase }) => phase).join(',') === '3,4,5,6,7,0' &&
		cases[1].badge === '6 of 6 baselines on grid'
	) ? 'At 25px, the line phases and the unchanged badge reproduce the earlier review.' :
		'At 25px, the line phases or the badge differ from the earlier review. See each browser case.',
	observed,
}, null, 2) + '\n')
