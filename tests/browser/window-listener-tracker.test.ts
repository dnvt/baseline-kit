import { describe, expect, it } from 'vitest'
import {
  trackWindowListeners,
  type WindowListenerTracker,
} from './window-listener-tracker'

type Track = typeof trackWindowListeners

// The lifecycle probe rebuilds the tracker from its source text inside the
// page; run every case against that rebuilt copy too.
const rebuilt = new Function(
  `return (${trackWindowListeners.toString()})`
)() as Track

describe.each([
  ['imported', trackWindowListeners],
  ['rebuilt from source', rebuilt],
] as const)('trackWindowListeners (%s)', (_name, track: Track) => {
  const setup = (): [EventTarget, WindowListenerTracker] => {
    const target = new EventTarget()
    return [target, track(target, ['scroll', 'resize'])]
  }
  const noop = () => {}

  it('counts added listeners and subtracts removed ones', () => {
    const [target, tracker] = setup()
    target.addEventListener('scroll', noop)
    target.addEventListener('resize', noop)
    expect(tracker.count()).toBe(2)
    target.removeEventListener('scroll', noop)
    expect(tracker.count()).toBe(1)
  })

  it('subtracts a listener once its signal aborts', () => {
    const [target, tracker] = setup()
    const controller = new AbortController()
    target.addEventListener('scroll', noop, {
      passive: true,
      signal: controller.signal,
    })
    expect(tracker.count()).toBe(1)
    controller.abort()
    expect(tracker.count()).toBe(0)
  })

  it('never counts a listener added with an aborted signal', () => {
    const [target, tracker] = setup()
    target.addEventListener('scroll', noop, { signal: AbortSignal.abort() })
    expect(tracker.count()).toBe(0)
  })

  it('keeps an abort from removing a listener registered again without that signal', () => {
    const [target, tracker] = setup()
    const controller = new AbortController()
    target.addEventListener('scroll', noop, { signal: controller.signal })
    target.removeEventListener('scroll', noop)
    target.addEventListener('scroll', noop)
    controller.abort()
    expect(tracker.count()).toBe(1)
  })

  it('keeps counting a listener that is never removed', () => {
    const [target, tracker] = setup()
    const controller = new AbortController()
    target.addEventListener('resize', noop)
    target.addEventListener('scroll', noop, { signal: controller.signal })
    controller.abort()
    expect(tracker.count()).toBe(1)
  })

  it('ignores untracked event types', () => {
    const [target, tracker] = setup()
    target.addEventListener('pointerdown', noop)
    expect(tracker.count()).toBe(0)
  })

  it('counts one callback once per capture flag, like the browser', () => {
    const [target, tracker] = setup()
    target.addEventListener('scroll', noop)
    target.addEventListener('scroll', noop, { passive: true })
    target.addEventListener('scroll', noop, true)
    expect(tracker.count()).toBe(2)
    target.removeEventListener('scroll', noop, { capture: true })
    expect(tracker.count()).toBe(1)
  })

  it('reports a listener held by a live signal as pending until it aborts', () => {
    const [target, tracker] = setup()
    const controller = new AbortController()
    target.addEventListener('scroll', noop, { signal: controller.signal })
    expect([tracker.count(), tracker.pending()]).toEqual([1, 1])
    controller.abort()
    expect([tracker.count(), tracker.pending()]).toEqual([0, 0])
  })

  it('stops reporting a signal-held listener as pending once it is removed', () => {
    const [target, tracker] = setup()
    const controller = new AbortController()
    target.addEventListener('scroll', noop, { signal: controller.signal })
    target.removeEventListener('scroll', noop)
    expect([tracker.count(), tracker.pending()]).toEqual([0, 0])
  })

  it('never reports listeners without a live signal as pending', () => {
    const [target, tracker] = setup()
    target.addEventListener('resize', noop)
    target.addEventListener('scroll', noop, { signal: AbortSignal.abort() })
    expect([tracker.count(), tracker.pending()]).toEqual([1, 0])
  })

  it('accepts null options, as browsers do', () => {
    const [target, tracker] = setup()
    const nullOptions = null as unknown as undefined
    target.addEventListener('scroll', noop, nullOptions)
    target.addEventListener('pointerdown', noop, nullOptions)
    expect([tracker.count(), tracker.pending()]).toEqual([1, 0])
    target.removeEventListener('scroll', noop, nullOptions)
    expect(tracker.count()).toBe(0)
  })

  it('still delivers events to the listeners it wraps', () => {
    const [target] = setup()
    let calls = 0
    target.addEventListener('scroll', () => {
      calls += 1
    })
    target.dispatchEvent(new Event('scroll'))
    expect(calls).toBe(1)
  })
})
