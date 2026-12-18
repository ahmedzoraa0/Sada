// Runs only in the extension's isolated world. Never change native playback methods.
;(() => {
  if (globalThis.sadaDirect) return
  const originals = new WeakMap(),
    refs = new Set(),
    roots = new WeakSet()
  let target = null,
    epoch = 0,
    scheduled = false
  const observer = new MutationObserver((changes) => {
    const added = changes.some((c) =>
      Array.from(c.addedNodes).some(
        (n) =>
          n.nodeType === 1 && (n.matches('audio,video') || n.shadowRoot || n.querySelector('audio,video')),
      ),
    )
    if (added && target !== null && !scheduled) {
      scheduled = true
      queueMicrotask(() => {
        scheduled = false
        if (target !== null) apply(target)
      })
    }
  })
  function find(root, items) {
    if (!roots.has(root)) {
      roots.add(root)
      observer.observe(root, { childList: true, subtree: true })
    }
    for (const el of root.querySelectorAll('audio,video')) items.add(el)
    for (const el of root.querySelectorAll('*')) if (el.shadowRoot) find(el.shadowRoot, items)
  }
  async function apply(sink) {
    if (sink !== target) epoch++
    const revision = epoch,
      items = new Set()
    target = sink
    if (sink === null) observer.disconnect()
    else find(document, items)
    for (const ref of refs) {
      const el = ref.deref()
      if (!el) refs.delete(ref)
      else if (sink === null) items.add(el)
    }
    const result = { ok: 0, bad: 0 }
    await Promise.all(
      [...items].map(async (el) => {
        if (!originals.has(el)) {
          originals.set(el, el.sinkId || '')
          refs.add(new WeakRef(el))
        }
        const next = sink ?? originals.get(el)
        let timer
        try {
          if (el.sinkId !== next) {
            const work = el.setSinkId(next).then(() => {
              if (epoch !== revision && el.sinkId !== (target ?? originals.get(el)))
                return el.setSinkId(target ?? originals.get(el))
            })
            const limit = new Promise((_, reject) => {
              timer = setTimeout(() => reject(Error('Timeout')), 2500)
            })
            await Promise.race([work, limit])
          }
          if (el.sinkId !== next) throw Error('Verification failed')
          result.ok++
        } catch (e) {
          result.bad++
          result.error = e.name
        } finally {
          if (timer) clearTimeout(timer)
        }
      }),
    )
    if (sink === null && !result.bad) delete globalThis.sadaDirect
    return result
  }
  globalThis.sadaDirect = apply
})()
