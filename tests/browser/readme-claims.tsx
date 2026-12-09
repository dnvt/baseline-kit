import { Box, Config } from '@baseline-kit/react'
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'

/**
 * Fixtures for the README's "Keeping text on the grid" claims, rendered with
 * `?claims`. Each case is a `[data-claim]` section whose top is the grid
 * origin. A zero-size inline-block probe (`[data-probe]`) sits on the
 * alphabetic baseline of the line it ends, so its bottom edge is that line's
 * baseline. The spec, readme-claims.spec.ts, measures these against the grid.
 */

export const CLAIM_TEXT: CSSProperties = {
  fontFamily: 'sans-serif',
  fontSize: 16,
  lineHeight: '24px',
}

const PROBE: CSSProperties = {
  display: 'inline-block',
  width: 0,
  height: 0,
  verticalAlign: 'baseline',
}

const SECTION: CSSProperties = {
  display: 'flow-root',
  position: 'relative',
  width: 320,
  margin: '0 0 40px',
}

export const Probe = () => <span data-probe="" style={PROBE} />

const Case = ({ id, children }: { id: string; children: ReactNode }) => (
  <section data-claim={id} style={SECTION}>
    {children}
  </section>
)

const BORDER: CSSProperties = { borderBottom: '1px solid currentColor' }

export function ReadmeClaimsFixture() {
  // Set after hydration, so the spec measures client-snapped Boxes only.
  const [hydrated, setHydrated] = useState(false)
  useEffect(() => setHydrated(true), [])
  return (
    <div
      id="readme-claims"
      data-hydrated={hydrated ? '' : undefined}
      style={CLAIM_TEXT}
    >
      {/* Wrap text in Box: the end of the Box (PR #42's table). */}
      <Case id="end-pad8">
        <Box snapping="height" snapEdge="top" block={[0, 8]}>
          Grid text
          <Probe />
        </Box>
      </Case>
      <Case id="end-pad8-border">
        <Box snapping="height" snapEdge="top" block={[0, 8]} style={BORDER}>
          Grid text
          <Probe />
        </Box>
      </Case>
      <Case id="end-pad7-border">
        <Box snapping="height" snapEdge="top" block={[0, 7]} style={BORDER}>
          Grid text
          <Probe />
        </Box>
      </Case>

      {/* Keep the text a direct child of the Box. The stylesheet trims the
          Box's direct children too; a grandchild needs its own trim. */}
      <Case id="direct-child-element">
        <Box
          snapping="height"
          snapEdge="top"
          block={[0, 8]}
          style={{ ['--bk-text-box-edge' as string]: 'cap alphabetic' }}
        >
          <div data-direct="">
            Grid text
            <Probe />
          </div>
        </Box>
      </Case>
      <Case id="nested-grandchild">
        <Box
          snapping="height"
          snapEdge="top"
          block={[0, 8]}
          style={{ ['--bk-text-box-edge' as string]: 'cap alphabetic' }}
        >
          <div>
            <span data-nested="" style={{ display: 'inline-block' }}>
              Grid text
            </span>
          </div>
        </Box>
      </Case>
      <Case id="nested-grandchild-trimmed">
        <Box
          snapping="height"
          snapEdge="top"
          block={[0, 8]}
          style={{ ['--bk-text-box-edge' as string]: 'cap alphabetic' }}
        >
          <div>
            <span
              data-nested=""
              style={{ display: 'inline-block', textBoxTrim: 'trim-both' }}
            >
              Grid text
            </span>
          </div>
        </Box>
      </Case>

      {/* Trim to cap height. */}
      <Case id="edge-cap">
        <Box
          snapping="height"
          snapEdge="top"
          block={[0, 8]}
          style={{ ['--bk-text-box-edge' as string]: 'cap alphabetic' }}
        >
          Grid text
          <Probe />
        </Box>
      </Case>

      <Case id="edge-cap-ancestor">
        <div style={{ ['--bk-text-box-edge' as string]: 'cap alphabetic' }}>
          <Box snapping="height" snapEdge="top" block={[0, 8]}>
            Grid text
            <Probe />
          </Box>
        </div>
      </Case>

      {/* Give line-height in multiples of the base. */}
      <Case id="lines">
        <Box snapping="height" snapEdge="top" block={[0, 8]}>
          First line
          <Probe />
          <br />
          Second line
          <Probe />
          <br />
          Third line
          <Probe />
        </Box>
      </Case>
      <Case id="lines-tall-inline">
        <Box snapping="height" snapEdge="top" block={[0, 8]}>
          First line
          <Probe />
          <br />
          Second{' '}
          <span
            style={{ display: 'inline-block', width: 4, height: 37 }}
          />{' '}
          line
          <Probe />
          <br />
          Third line
          <Probe />
        </Box>
      </Case>
      <Case id="stacked">
        <Box snapping="height" snapEdge="top" block={[0, 8]}>
          First Box
          <Probe />
        </Box>
        <Box
          snapping="height"
          snapEdge="top"
          block={[0, 8]}
          style={{ marginTop: 16 }}
        >
          Second Box
          <Probe />
        </Box>
      </Case>

      <Case id="lines-super">
        <Box snapping="height" snapEdge="top" block={[0, 8]}>
          First line
          <Probe />
          <br />
          Second <span style={{ verticalAlign: 'super' }}>raised</span> line
          <Probe />
          <br />
          Third line
          <Probe />
        </Box>
      </Case>
      <Case id="stacked-off-row">
        <Box snapping="height" snapEdge="top" block={[0, 8]}>
          First Box
          <Probe />
        </Box>
        <Box
          snapping="height"
          snapEdge="top"
          block={[0, 8]}
          style={{ marginTop: 12 }}
        >
          Second Box
          <Probe />
        </Box>
      </Case>

      {/* Follow the reader's text size with a rem base (load with ?root=N). */}
      <Case id="rem">
        <Config base="0.5rem">
          <Box snapping="height" snapEdge="top" block={[0, 0]}>
            <span
              style={{
                display: 'block',
                fontSize: '1rem',
                lineHeight: '1.5rem',
              }}
            >
              Grid text
              <Probe />
              <br />
              Second line
              <Probe />
            </span>
          </Box>
        </Config>
      </Case>

      {/* Let Boxes size from their content. */}
      <Case id="content-sized">
        <Box snapping="height" snapEdge="top" block={[0, 8]}>
          <span data-grow="">Grid text</span>
          <Probe />
        </Box>
      </Case>
      <Case id="fixed-height">
        <Box snapping="height" snapEdge="top" block={[0, 8]} height={24}>
          Grid text that is long enough to wrap onto several lines inside a
          narrow Box with a fixed height.
          <Probe />
        </Box>
      </Case>

      {/* Keep measured Boxes clear of size-changing CSS transforms. */}
      <Case id="zoom">
        <div style={{ zoom: 0.8 }}>
          <Box snapping="height" snapEdge="top" block={[0, 8]}>
            Grid text
            <Probe />
          </Box>
        </div>
      </Case>
      <Case id="scale">
        <div style={{ transform: 'scale(0.8)', transformOrigin: '0 0' }}>
          <Box snapping="height" snapEdge="top" block={[0, 8]}>
            Grid text
            <Probe />
          </Box>
        </div>
      </Case>

      {/* Negative control for the measurement helper: 3px off a grid line. */}
      <Case id="control-off-grid">
        <span
          data-control=""
          style={{
            position: 'absolute',
            top: 11,
            left: 0,
            width: 10,
            height: 0,
          }}
        />
      </Case>
    </div>
  )
}
