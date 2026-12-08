import { useState } from 'react'
import { Box, Config } from 'baseline-kit'

export type Reading = 'wide' | 'narrow'

const copy = {
  wide: {
    passage:
      'I used to nudge a heading onto the line and move on. Then I put a note beside it. The two blocks looked fine on their own. I wanted them to read as one page.',
    note: 'In the first Padded Grid, I drew the spacers in Figma. Each piece carried its own adjustment.',
  },
  narrow: {
    passage:
      'I nudged a heading onto the line. Then I put a note beside it. They had to read as one.',
    note: 'I drew the spacers in Figma. Each piece carried its own adjustment.',
  },
}

function GridText({
  role,
  children,
}: {
  role: 'passage' | 'note'
  children: string
}) {
  return (
    <Box
      as='p'
      className={`grid-text type-${role}`}
      data-text-role={role}
      width='100%'
      block={[1, 8]}
      snapping='height'
      snapEdge='top'
    >
      {children}
    </Box>
  )
}

function EditorialSpread({ reading }: { reading: Reading }) {
  const [guides, setGuides] = useState('off')
  const text = copy[reading]

  return (
    <section aria-labelledby='editorial-title'>
      <h2 id='editorial-title'>Editorial spread</h2>
      <fieldset className='guide-controls'>
        <legend>Guides</legend>
        {[
          { value: 'off', label: 'Off' },
          { value: 'columns', label: 'Columns' },
          { value: 'baselines', label: 'Baselines' },
        ].map(({ value, label }) => (
          <label key={value}>
            <input
              type='radio'
              name='guides'
              value={value}
              checked={guides === value}
              onChange={() => setGuides(value)}
            />
            {label}
          </label>
        ))}
      </fieldset>
      <figure
        className='spread'
        data-figure='editorial'
        data-reading={reading}
        data-guides={guides}
      >
        <div className='spread-column passage-column'>
          <GridText role='passage'>{text.passage}</GridText>
        </div>
        <aside className='spread-column note-column' aria-label='Margin note'>
          <GridText role='note'>{text.note}</GridText>
        </aside>
      </figure>
    </section>
  )
}

function BorderPair() {
  return (
    <section aria-labelledby='border-title'>
      <h2 id='border-title'>Two text boxes</h2>
      <figure className='pair' data-figure='border'>
        <Box
          as='p'
          className='pair-box'
          data-border='0'
          block={[0, 8]}
          snapping='height'
          snapEdge='top'
        >
          Baseline
        </Box>
        <Box
          as='p'
          className='pair-box'
          data-border='1'
          block={[0, 8]}
          snapping='height'
          snapEdge='top'
        >
          Baseline
        </Box>
      </figure>
    </section>
  )
}

function GridCard() {
  const [saved, setSaved] = useState(false)

  return (
    <section aria-labelledby='card-title'>
      <h2 id='card-title'>React card</h2>
      <figure className='card-stage' data-figure='card'>
        <div className='card-column'>
          <article className='card' aria-labelledby='note-title'>
            <Box
              as='h3'
              id='note-title'
              className='grid-text type-passage'
              block={[1, 8]}
              snapping='height'
              snapEdge='top'
            >
              Grid notes
            </Box>
            <GridText role='passage'>{copy.wide.passage}</GridText>
            <hr />
            <button
              type='button'
              aria-pressed={saved}
              onClick={() => setSaved(value => !value)}
            >
              Save note
            </button>
          </article>
          <div data-following>
            <GridText role='note'>Next note</GridText>
          </div>
        </div>
        <aside aria-label='Margin note'>
          <GridText role='note'>{copy.wide.note}</GridText>
        </aside>
      </figure>
    </section>
  )
}

function RenderComparison() {
  return (
    <section aria-labelledby='comparison-title'>
      <h2 id='comparison-title'>Server-rendered text</h2>
      <div className='render-comparison'>
        <section aria-labelledby='measured-title'>
          <h3 id='measured-title'>Measured Box</h3>
          <div data-variant='box'>
            <GridText role='passage'>{copy.wide.passage}</GridText>
            <p className='following-line' data-following>
              Next note
            </p>
          </div>
        </section>
        <section aria-labelledby='css-title'>
          <h3 id='css-title'>CSS padding</h3>
          <div data-variant='css'>
            <p
              className='grid-text type-passage css-text'
              data-text-role='passage'
            >
              {copy.wide.passage}
            </p>
            <p className='following-line' data-following>
              Next note
            </p>
          </div>
        </section>
      </div>
    </section>
  )
}

export function App({
  mode,
  reading,
}: {
  mode: 'specimens' | 'ssr'
  reading: Reading
}) {
  return (
    <Config base={8}>
      <main>
        <h1>Padded Grid examples</h1>
        {mode === 'ssr' ? (
          <RenderComparison />
        ) : (
          <>
            <EditorialSpread reading={reading} />
            <BorderPair />
            <GridCard />
          </>
        )}
      </main>
    </Config>
  )
}
