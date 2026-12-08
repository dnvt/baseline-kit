export const CSS = `
  :root {
    color-scheme: light;
    --paper: #fffdf8;
    --ink: #21201d;
    --accent: #343068;
    --guide: #7a73a8;
    --baseline: #cec9e0;
    --grid-step: 8px;
    background: var(--paper);
    color: var(--ink);
    font: 16px/24px Arial, sans-serif;
  }

  * { box-sizing: border-box; }

  body { margin: 0; }

  main {
    --bk-text-box-edge: cap alphabetic;
    inline-size: min(100%, 680px);
    margin-inline: auto;
    padding-block: 24px;
  }

  main > section { container: specimen / inline-size; }

  main > h1,
  main > section > h2 {
    margin: 0 16px 16px;
  }

  h1 { font-size: 24px; line-height: 32px; }
  h2 { font-size: 18px; line-height: 24px; }
  h3 { font-size: 16px; line-height: 24px; }

  main > section + section { margin-block-start: 32px; }

  figure { margin: 0; }

  button,
  .guide-controls label {
    min-inline-size: 32px;
    min-block-size: 32px;
  }

  button {
    padding: 3px 12px;
    border: 1px solid var(--accent);
    border-radius: 4px;
    background: var(--paper);
    color: var(--accent);
    font: inherit;
    cursor: pointer;
  }

  button[aria-pressed='true'] {
    background: var(--accent);
    color: var(--paper);
    box-shadow: inset 0 0 0 2px var(--paper);
  }

  :focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 3px;
  }

  #release-hydration { margin: 16px 16px 0; }

  .guide-controls {
    display: flex;
    flex-wrap: wrap;
    column-gap: 16px;
    margin: 0 16px 8px;
    border: 0;
    padding: 0;
  }

  .guide-controls label {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    cursor: pointer;
  }

  .guide-controls label:has(:focus-visible) {
    outline: 2px solid var(--accent);
    outline-offset: 1px;
  }

  .spread {
    position: relative;
    isolation: isolate;
    display: grid;
    grid-template-columns: minmax(0, 7fr) minmax(0, 3fr);
    align-items: start;
    column-gap: 32px;
    padding: 16px 24px;
  }

  .spread[data-reading='narrow'] {
    grid-template-columns: minmax(0, 105fr) minmax(0, 62fr);
    column-gap: 24px;
    padding-inline: 16px;
  }

  .spread[data-guides='columns'] .spread-column {
    box-shadow: inset 1px 0 var(--guide), inset -1px 0 var(--guide);
  }

  .spread[data-guides='baselines']::before {
    position: absolute;
    z-index: -1;
    inset: 0;
    background: repeating-linear-gradient(
      to bottom,
      var(--baseline) 0 1px,
      transparent 1px var(--grid-step)
    );
    content: '';
    pointer-events: none;
  }

  .type-passage { font: 400 16px/24px Georgia, 'Times New Roman', serif; }
  .type-note { font: 400 13px/16px Arial, sans-serif; }

  .grid-text { margin: 0; overflow-wrap: anywhere; }

  .pair {
    display: flex;
    flex-wrap: wrap;
    align-items: start;
    gap: 16px;
    padding: 16px;
  }

  .pair-box {
    display: block;
    margin: 0;
    box-shadow: inset 0 0 0 1px var(--guide);
    font: 400 20px/24px Arial, sans-serif;
  }

  .pair-box[data-border='1'] { border-block-end: 1px solid var(--accent); }

  .card-stage {
    display: grid;
    grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
    align-items: start;
    gap: 16px;
    padding: 16px;
  }

  .card-column {
    display: grid;
    gap: 16px;
  }

  .card {
    display: grid;
    justify-items: start;
    gap: 8px;
    padding: 16px;
    border-radius: 4px;
    box-shadow: inset 0 0 0 1px var(--guide);
  }

  .card h3 { font-weight: 700; }

  .card hr {
    align-self: start;
    justify-self: stretch;
    block-size: 8px;
    margin: 0;
    border: 0;
    background: linear-gradient(var(--guide), var(--guide)) center / 100% 1px no-repeat;
  }

  .render-comparison {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    align-items: start;
    gap: 16px;
    padding: 16px;
  }

  .render-comparison h3 { margin: 0 0 8px; }

  .css-text { padding-block: 8px; }

  @supports (text-box: trim-both cap alphabetic) and (padding-top: round(up, 1cap, 8px)) {
    .css-text {
      text-box: trim-both cap alphabetic;
      padding-block-start: calc(round(up, 1cap + 9px, 8px) - 1cap - 8px);
    }
  }

  .following-line { margin: 0; }

  @container specimen (width <= 500px) {
    .card-stage { grid-template-columns: minmax(0, 1fr); }
  }
`
