export interface WindowListenerTracker {
  /** Listeners of the tracked types the target still holds. */
  count(): number
  /**
   * Of those, the listeners registered with an AbortSignal that has not
   * aborted yet: transient listeners their owner will release by aborting.
   */
  pending(): number
}

/**
 * Counts the listeners of `eventTypes` registered on `target`, by wrapping its
 * addEventListener and removeEventListener.
 *
 * The lifecycle probe installs this inside the page from its source text
 * (see installNativeLifecycleProbe), so it must stay self-contained: it may
 * reference nothing outside its own body.
 */
export function trackWindowListeners(
  target: Pick<Window, 'addEventListener' | 'removeEventListener'>,
  eventTypes: readonly string[]
): WindowListenerTracker {
  const types = new Set(eventTypes)
  // Browsers key a listener by type, callback and capture flag. Keep the
  // signal it was registered with: aborting that signal removes it without a
  // removeEventListener call.
  const listeners = new Map<
    string,
    Map<EventListenerOrEventListenerObject, AbortSignal | undefined>
  >()
  const keyOf = (
    type: string,
    options: boolean | AddEventListenerOptions | undefined
  ) =>
    `${type}:${typeof options === 'boolean' ? options : Boolean(options?.capture)}`
  const originalAdd = target.addEventListener.bind(target)
  const originalRemove = target.removeEventListener.bind(target)

  target.addEventListener = ((
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | AddEventListenerOptions
  ) => {
    // Browsers accept null options and read them as {}.
    const signal =
      options && typeof options === 'object' ? options.signal : undefined
    if (listener && types.has(type) && !signal?.aborted) {
      const key = keyOf(type, options)
      const registered = listeners.get(key) ?? new Map()
      // Adding a registered listener again is a no-op, signal included.
      if (!registered.has(listener)) {
        registered.set(listener, signal)
        signal?.addEventListener(
          'abort',
          () => {
            if (registered.get(listener) === signal) registered.delete(listener)
          },
          { once: true }
        )
      }
      listeners.set(key, registered)
    }
    return originalAdd(type, listener, options)
  }) as typeof target.addEventListener

  target.removeEventListener = ((
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | EventListenerOptions
  ) => {
    if (listener && types.has(type)) {
      listeners.get(keyOf(type, options))?.delete(listener)
    }
    return originalRemove(type, listener, options)
  }) as typeof target.removeEventListener

  return {
    count: () =>
      [...listeners.values()].reduce(
        (total, registered) => total + registered.size,
        0
      ),
    pending: () =>
      [...listeners.values()].reduce(
        (total, registered) =>
          total +
          [...registered.values()].filter((signal) => signal !== undefined)
            .length,
        0
      ),
  }
}
