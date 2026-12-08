# Same height. Different baseline.

This is the React fixture and measurement record for the follow-up to [The Padded Grid](https://medium.com/design-bootcamp/the-padded-grid-a-designers-hack-to-achieve-baseline-fit-fc40d022bc84). The fixture uses Baseline Kit 7.3.0 and React 19.3.0.

## Run the fixture

Install Bun, then run these commands from the `demo` directory.

```sh
bun install --frozen-lockfile
bun run dev
```

- [Editorial spread and card](http://127.0.0.1:43139/) shows the guide reveal, the equal-height boxes, and the card. Resize from a 680px viewport to 390px to see the paragraph add a line.
- [Narrow editorial spread](http://127.0.0.1:43139/?reading=narrow) uses the shorter opening copy from the article.
- [Hydration comparison](http://127.0.0.1:43139/ssr?hydrate=hold) holds hydration while the styled server HTML is visible. Choose **Release hydration** to compare the measured Box and the CSS-padded paragraph in the same document.

To measure the fixture again, stop the dev server, then run:

```sh
bun run typecheck
bunx playwright install chromium webkit
bun run test
```

The tests write captures and geometry to `demo/test-results`. The records below include the browser and viewport. The live playground record also includes browser versions.

## Measurement records

| Specimen | Evidence |
| --- | --- |
| Editorial spread and guide states | [Chromium](evidence/chromium-editorial.json), [WebKit](evidence/webkit-editorial.json) |
| Equal-height boxes and wrapping card | [Chromium](evidence/chromium-border-and-card.json), [WebKit](evidence/webkit-border-and-card.json) |
| [Live playground](https://dnvt.me/baseline-kit) at 24px and 25px line height | [Both browsers](evidence/live-playground.json) |
| Measured Box and CSS padding before and after hydration | [Chromium](evidence/chromium-ssr.json), [WebKit](evidence/webkit-ssr.json) |

Run `bun run measure:playground` from `demo` to repeat the live experiment. It saves the new result to `demo/test-results/live-playground.json`.

## Atelier’s CSS padding rule

Atelier’s regular Text and Heading use CSS to place text on the grid before hydration. With an 8px grid, an 8px inset below the baseline, and at least 1px above, the top inset is `round(up, 1cap + 9px, 8px) - 1cap - 8px`. Each additional line adds its entire line height, so the top inset stays the same when lines advance by whole grid rows.

The [React fixture’s CSS](demo/styles.css.ts) demonstrates the calculation and checks for support for both trim and rounding. The fallback preserves ordinary text metrics and keeps the box on whole rows in the fixture. Atelier also matches the browser’s rounding of cap height to its layout units, which accounts for the fractional difference in the simpler WebKit fixture.
