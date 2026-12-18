;(() => {
  if (globalThis.sadaWatch) return
  const controller = new AbortController()
  globalThis.sadaWatch = controller
  let timer
  const notify = () => {
    clearTimeout(timer)
    timer = setTimeout(
      () => chrome.runtime.sendMessage({ op: 'devices' }).catch(() => controller.abort()),
      150,
    )
  }
  navigator.mediaDevices?.addEventListener('devicechange', notify, { signal: controller.signal })
  document.addEventListener(
    'playing',
    () => {
      if (!globalThis.sadaReady) {
        globalThis.sadaReady = true
        notify()
      }
    },
    { capture: true, signal: controller.signal },
  )
})()
