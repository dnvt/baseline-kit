import { useEffect } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { App, type Reading } from './app'

const root = document.getElementById('root')
if (!root) throw new Error('The specimen root is missing')

const { mode, reading } = root.dataset
if (
  (mode !== 'specimens' && mode !== 'ssr') ||
  (reading !== 'wide' && reading !== 'narrow')
) {
  throw new Error('The server rendered an unknown specimen')
}

function HydrationMarker({ target }: { target: HTMLElement }) {
  useEffect(() => {
    target.dataset.hydration = 'committed'
  }, [target])
  return null
}

function hydrate(
  target: HTMLElement,
  mode: 'specimens' | 'ssr',
  reading: Reading
) {
  target.dataset.hydration = 'hydrating'
  hydrateRoot(
    target,
    <>
      <App mode={mode} reading={reading} />
      <HydrationMarker target={target} />
    </>
  )
}

if (root.dataset.hydration === 'held') {
  const release = document.getElementById('release-hydration')
  if (!(release instanceof HTMLButtonElement))
    throw new Error('The hydration control is missing')
  release.disabled = false
  release.addEventListener(
    'click',
    () => {
      release.setAttribute('aria-disabled', 'true')
      release.textContent = 'Hydration released'
      hydrate(root, mode, reading)
    },
    { once: true }
  )
} else {
  hydrate(root, mode, reading)
}
