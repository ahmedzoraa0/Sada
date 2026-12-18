importScripts('core.js')
const {
  tabs,
  storage: { session, local },
  scripting,
  action,
} = chrome
const queue = serial(),
  key = (id) => 'tab_' + id
const get = async (id) => (await session.get(key(id)))[key(id)]
const all = async () =>
  Object.entries(await session.get(null))
    .filter(([k]) => k.startsWith('tab_'))
    .map(([k, v]) => [Number(k.slice(4)), v])
async function save(id, r) {
  if (r) await session.set({ [key(id)]: r })
  else await session.remove(key(id))
  const text = r?.rec
    ? 'REC'
    : !r
      ? ''
      : { Active: 'ON', Waiting: '…', Connecting: '…', Partial: '±' }[r.status] || '!'
  await action.setBadgeBackgroundColor({ tabId: id, color: r?.rec ? '#d13250' : '#12685d' }).catch(() => {})
  await action.setBadgeText({ tabId: id, text }).catch(() => {})
}
let creating
function idle() {
  return queue('document', async () => {
    if (
      (await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] })).length &&
      (await engine('idle', 0)) === true
    )
      await chrome.offscreen.closeDocument()
  }).catch(() => {})
}
function engine(op, id, args = {}) {
  return op === 'route' ? queue('document', () => message(op, id, args)) : message(op, id, args)
}
async function message(op, id, args) {
  if (
    op === 'route' &&
    !(await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] })).length
  ) {
    creating ??= chrome.offscreen
      .createDocument({
        url: 'audio.html',
        reasons: ['USER_MEDIA', 'BLOBS'],
        justification: 'Process tab audio and export user-started recordings locally',
      })
      .finally(() => (creating = null))
    await creating
  }
  const result = await chrome.runtime.sendMessage({ to: 'audio', op, id, ...args })
  if (!result) throw Error('Audio engine unavailable')
  if (result?.error) throw Error(result.error)
  return result?.value
}
async function inject(id, params) {
  try {
    return await deadline(
      scripting.executeScript({ target: { tabId: id, allFrames: true }, ...params }),
      5000,
    )
  } catch (e) {
    if (e.message === 'Audio timeout') throw e
    return deadline(scripting.executeScript({ target: { tabId: id }, ...params }), 5000)
  }
}
const paused = async () => !!(await local.get('paused')).paused
const bypass = (id) => 'bypass_' + id
async function detach(id) {
  const key = 'direct_' + id
  const expected = (await session.get(key))[key] || []
  const res = await inject(id, {
    world: 'ISOLATED',
    func: async () => {
      globalThis.sadaWatch?.abort()
      delete globalThis.sadaWatch
      delete globalThis.sadaReady
      return globalThis.sadaDirect?.(null)
    },
  })
  if (
    res.some((f) => f.result?.bad) ||
    expected.some((doc) => !res.some((f) => f.documentId === doc && Number.isInteger(f.result?.ok)))
  )
    throw Error('Reset incomplete')
  await session.remove(key)
}
async function direct(id, c) {
  const output = c.outputs[0]
  await inject(id, { files: ['watch.js'] })
  const frames = await inject(id, {
    func: matchOutput,
    args: [
      { id: ['default', 'communications'].includes(output.id) ? output.id : 'physical', name: output.name },
    ],
  })
  let count = 0,
    bad = 0,
    reason = ''
  const key = 'direct_' + id,
    installed = new Set((await session.get(key))[key] || [])
  for (const f of frames) {
    const a = f.result
    if (!a || a.error) {
      if (f.frameId === 0 || a?.media) {
        bad++
        reason = a?.error || 'Unsupported'
      }
      continue
    }
    const target = { tabId: id, documentIds: [f.documentId] }
    try {
      await scripting.executeScript({ target, world: 'ISOLATED', files: ['direct.js'] })
      installed.add(f.documentId)
      const [res] = await deadline(
        scripting.executeScript({
          target,
          world: 'ISOLATED',
          func: (s) => globalThis.sadaDirect(s),
          args: [a.sink],
        }),
        5000,
      )
      if (!res?.result) throw Error('Unavailable')
      count += clamp(res.result.ok, 0, 100000)
      bad += clamp(res.result.bad, 0, 100000)
      if (res.result.bad) reason = res.result.error === 'NotAllowedError' ? 'Permission' : 'Failed'
    } catch {
      bad++
    }
  }
  await session.set({ [key]: [...installed] })
  return count ? (bad ? 'Partial' : 'Active') : bad ? reason || 'Failed' : 'Waiting'
}
async function muteOwned(id, r, on) {
  const t = await tabs.get(id)
  if (on && !t.mutedInfo.muted) {
    await tabs.update(id, { muted: true })
    r.held = true
  }
  if (!on && r.held) {
    if (
      t.mutedInfo.extensionId === chrome.runtime.id &&
      !(await session.get('solo')).solo?.muted.includes(id)
    )
      await tabs.update(id, { muted: false })
    r.held = false
  }
}
async function route(id, input, manual = true, force = false) {
  const t = await tabs.get(id),
    site = origin(t.url)
  if (!site) throw Error('Restricted page')
  if (await paused()) throw Error('Sada is off')
  if (manual) await session.remove(bypass(id))
  const old = await get(id),
    c = config(input)
  const r = {
    site,
    c,
    held: old?.held,
    rec: old?.rec,
    recordStart: old?.recordStart,
    until: old?.until,
    prev: old?.c.outputs[0].id !== c.outputs[0].id ? old?.c.outputs[0] : old?.prev,
  }
  const advanced =
    c.private ||
    c.mode === 'Advanced' ||
    (c.mode === 'Auto' && (force || needsDSP(c) || old?.engine === 'Advanced'))
  if (!advanced && needsDSP(c)) throw Error('Select Auto or Advanced for processing')
  if (!advanced && old?.rec) throw Error('Stop recording first')
  if (c.private) await muteOwned(id, r, true)
  const capture = async () => {
    const live =
      (await chrome.tabCapture.getCapturedTabs()).some((x) => x.tabId === id && x.status === 'active') &&
      old?.engine === 'Advanced'
    if (
      !live &&
      (!manual || !t.active || (await session.get('activated_' + id))['activated_' + id] !== site)
    ) {
      r.engine = 'Advanced'
      throw Error('needs-activation')
    }
    if ((await session.get('direct_' + id))['direct_' + id]) await detach(id)
    const token = live ? null : await deadline(chrome.tabCapture.getMediaStreamId({ targetTabId: id }), 5000)
    r.engine = 'Advanced'
    r.status = await engine('route', id, { token, c })
  }
  try {
    if (c.private && c.outputs.some((o) => ['default', 'communications'].includes(o.id))) {
      if (
        old?.engine === 'Advanced' &&
        (await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] })).length
      )
        await engine('close', id)
      if ((await session.get('direct_' + id))['direct_' + id]) await detach(id)
      r.rec = false
      r.engine = 'Advanced'
      r.status = 'ChooseDevice'
    } else if (advanced) await capture()
    else {
      if (old?.engine === 'Advanced') await engine('close', id).catch(() => {})
      r.engine = 'Direct'
      // A user-selected physical output can handle Web Audio and cross-origin players
      // through tab capture without touching the site's playback functions.
      if (c.mode === 'Auto' && manual && c.outputs[0].id !== 'default') {
        r.engine = old?.engine
        try {
          await capture()
        } catch (e) {
          r.detail = e.message
          r.engine = 'Direct'
          r.status = await direct(id, c)
          if (e.message === 'needs-activation' && ['Permission', 'Failed', 'Waiting'].includes(r.status))
            r.status = 'Activation'
        }
      } else r.status = await direct(id, c)
      if (r.engine === 'Direct' && r.status === 'Disconnected' && c.backup && !c.private) {
        if ((await direct(id, { outputs: [c.backup] })) === 'Active') r.status = 'Partial'
      }
    }
  } catch (e) {
    r.status = /needs-activation|invoked|activeTab|permission|cannot access/i.test(e.message)
      ? 'Activation'
      : 'Failed'
    r.detail = e.message
    r.engine ??= old?.engine || 'Direct'
  }
  if (origin((await tabs.get(id)).url) !== site) {
    if (r.engine === 'Advanced') await engine('close', id).catch(() => {})
    await muteOwned(id, r, false)
    await save(id, null)
    throw Error('Tab changed')
  }
  if (r.status === 'Failed' && r.engine === 'Advanced') r.rec = false
  if (!c.private || r.status === 'Active') await muteOwned(id, r, false)
  if (manual && r.status === 'Active') {
    await queue('memory', async () => {
      const { remembered = {} } = await local.get('remembered')
      if (remembered[site]) await local.set({ remembered: { ...remembered, [site]: c.outputs[0] } })
    })
  }
  await save(id, r)
  await levels()
  if (r.engine !== 'Advanced' || !['Active', 'Partial', 'Disconnected'].includes(r.status)) await idle()
  return r
}
async function reset(id, closed = false) {
  const r = await get(id)
  if ((await session.get('direct_' + id))['direct_' + id] && !closed) await detach(id)
  if (r?.engine === 'Advanced')
    await engine('close', id).catch(async (e) => {
      if ((await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] })).length) throw e
    })
  if (closed) await session.remove('direct_' + id)
  if (!closed) {
    const t = await tabs.get(id).catch(() => null)
    if (t?.mutedInfo.muted && t.mutedInfo.extensionId === chrome.runtime.id)
      await tabs.update(id, { muted: false })
  }
  await chrome.alarms.clear('sleep' + id)
  await save(id, null)
  if (r?.engine === 'Advanced') await idle()
}
async function restore(id, batch = false) {
  const t = await tabs.get(id).catch(() => null)
  if (batch && !(await get(id)) && t?.mutedInfo.extensionId !== chrome.runtime.id) return
  if (t && !batch) await session.set({ [bypass(id)]: origin(t.url) })
  if ((await session.get('solo')).solo?.id === id) await solo(null)
  await reset(id, !t)
  if (!batch) await levels()
}
async function stopAll() {
  await queue('solo', () => solo(null))
  const ids = new Set([...(await tabs.query({})).map((t) => t.id), ...(await all()).map(([id]) => id)])
  const results = await Promise.allSettled([...ids].map((id) => queue(id, () => restore(id, true))))
  if ((await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] })).length) {
    const idle = await engine('stopAll', 0)
    if (idle === true) await chrome.offscreen.closeDocument()
  }
  if (results.some((r) => r.status === 'rejected'))
    throw Error('Reset incomplete. Reload affected tabs and retry.')
}
async function levels() {
  if (await paused()) return
  const ts = await tabs.query({}),
    routes = await all()
  const { meetings = {} } = await local.get('meetings')
  const calls = ts.filter((t) => {
    const mode = meetings[origin(t.url)]
    return mode === 'open' || (mode === 'audible' && t.audible && !t.mutedInfo.muted)
  })
  const duck = routes.some(
    ([id, r]) => r.c.priority && ts.some((t) => t.id === id && t.audible && !t.mutedInfo.muted),
  )
  await Promise.all(
    routes.map(async ([id, r]) => {
      if (r.engine !== 'Advanced' || r.fading || !['Active', 'Partial'].includes(r.status)) return
      const t = ts.find((t) => t.id === id)
      const value = t?.mutedInfo.muted
        ? 0
        : attenuation(r.c, t?.active, duck || (!!calls.length && !calls.some((a) => a.id === id)))
      await engine('factor', id, { value }).catch(() => {})
    }),
  )
}
async function solo(id) {
  const { solo } = await session.get('solo')
  if (solo) {
    for (const k of solo.muted) {
      const t = await tabs.get(k).catch(() => null)
      if (t?.mutedInfo.extensionId === chrome.runtime.id && !(await get(k))?.held)
        await tabs.update(k, { muted: false })
    }
    await session.remove('solo')
    if (solo.id === id || !id) return
  }
  if (!id) return
  const muted = []
  for (const t of await tabs.query({}))
    if (t.id !== id && origin(t.url) && !t.mutedInfo.muted) {
      await tabs.update(t.id, { muted: true })
      muted.push(t.id)
    }
  await session.set({ solo: { id, muted } })
}
async function syncRules() {
  const scripts = (await scripting.getRegisteredContentScripts?.()) || []
  if (scripts.some((s) => s.id === 'sada-early'))
    await scripting.unregisterContentScripts({ ids: ['sada-early'] })
}
async function navigate(id) {
  if (await paused()) return
  const t = await tabs.get(id),
    site = origin(t.url),
    r = await get(id)
  const skipped = (await session.get(bypass(id)))[bypass(id)]
  if (skipped && skipped === site) return
  if (skipped) await session.remove(bypass(id))
  if (r && r.site !== site) {
    await reset(id, true)
    await muteOwned(id, r, false)
  }
  if (!site) return
  if (r?.site === site && r.engine === 'Advanced' && r.status === 'Active') return
  const { rules = {}, remembered = {} } = await local.get(null)
  const output = remembered[site],
    rule = rules[site]
  const c = r?.site === site ? r.c : output ? { ...rule, outputs: [output] } : rule
  if (c) await route(id, c, false)
}
const navigation = new Map()
tabs.onUpdated.addListener((id, change) => {
  if (change.status === 'complete' || change.status === 'loading' || change.url) {
    if (change.url || change.status === 'loading')
      queue(id, async () => {
        const r = await get(id),
          site = origin((await tabs.get(id)).url)
        if (change.status === 'loading') await session.remove('direct_' + id)
        if ((await session.get('activated_' + id))['activated_' + id] !== site)
          await session.remove('activated_' + id)
        if (r && r.site !== site) {
          await reset(id, true)
          await muteOwned(id, r, false)
        }
      }).catch(() => {})
    clearTimeout(navigation.get(id))
    navigation.set(
      id,
      setTimeout(() => {
        navigation.delete(id)
        queue(id, () => navigate(id))
          .finally(levels)
          .catch(() => {})
      }, 160),
    )
  }
  if ('audible' in change || change.mutedInfo) levels().catch(() => {})
})
tabs.onActivated.addListener(() => levels().catch(() => {}))
tabs.onRemoved.addListener((id) =>
  queue(id, async () => {
    clearTimeout(navigation.get(id))
    navigation.delete(id)
    await session.remove('activated_' + id)
    await session.remove(bypass(id))
    await reset(id, true)
    if ((await session.get('solo')).solo?.id === id) await solo(null)
    await levels()
  }).catch(() => {}),
)
chrome.alarms.onAlarm.addListener((a) => {
  if (!a.name.startsWith('sleep')) return
  const id = +a.name.slice(5)
  queue(id, async () => {
    if (await paused()) return
    const r = await get(id)
    if (!r?.until) return
    if (!r.fading && r.engine === 'Advanced' && r.until > Date.now() + 500) {
      r.fading = true
      await save(id, r)
      await chrome.alarms.create(a.name, { when: r.until })
      await engine('factor', id, { value: 0, seconds: 1.3 }).catch(() => {})
    } else {
      await tabs.update(id, { muted: true })
      delete r.until
      delete r.fading
      await save(id, r)
      await levels()
    }
  }).catch(() => {})
})

async function dispatch(m, sender) {
  const { id, op } = m
  if (op === 'devices') {
    if (await paused()) return
    for (const [k, r] of await all())
      if (r.engine === 'Direct' && (!sender.tab || sender.tab.id === k))
        queue(k, async () => {
          const curr = await get(k)
          if (curr?.engine === 'Direct' && curr.site === origin((await tabs.get(k)).url))
            await route(k, curr.c, false)
        }).catch(() => {})
    return
  }
  if (sender.tab && !sender.url?.startsWith(chrome.runtime.getURL(''))) throw Error('Denied')
  if (op === 'idle') return idle()
  if (op === 'activated' && sender.url === chrome.runtime.getURL('popup.html')) {
    const t = await tabs.get(id)
    if (t.active) await session.set({ ['activated_' + id]: origin(t.url) })
    return
  }
  if (op === 'recordEnd') {
    if (m.key)
      await tabs.create({
        url: chrome.runtime.getURL('save.html') + '#' + encodeURIComponent(m.key),
        active: true,
      })
    return queue(id, async () => {
      const r = await get(id)
      if (r && (!r.recordStart || r.recordStart <= m.started)) {
        r.rec = false
        await save(id, r)
      }
    })
  }
  if (op === 'sync') {
    await syncRules()
    return levels()
  }
  if (op === 'power')
    return queue('power', async () => {
      if (m.off) {
        await local.set({ paused: true })
        try {
          await stopAll()
          await syncRules()
        } catch (e) {
          await local.set({ paused: false })
          throw e
        }
      } else await local.set({ paused: false })
    })
  if (await paused()) throw Error('Sada is off')
  if (op === 'solo')
    return queue('solo', async () => {
      if (!(await paused())) return solo(id)
    })
  if (op === 'resetAll') return queue('power', stopAll)
  if (op === 'group') {
    const t = await tabs.get(id)
    if (t.groupId < 0) throw Error('No tab group')
    const ts = await tabs.query({ groupId: t.groupId })
    const result = await Promise.allSettled(ts.map((a) => queue(a.id, () => route(a.id, m.c))))
    return result.map((v, i) => ({ title: ts[i].title, status: v.value?.status || v.reason?.message }))
  }
  return queue(id, async () => {
    const r = await get(id)
    if (await paused()) return
    switch (op) {
      case 'route':
        return route(id, m.c)
      case 'reset':
        return restore(id)
      case 'next':
      case 'previous': {
        const { favorites = [] } = await local.get('favorites')
        if (!favorites.length) throw Error('No favorites')
        const i = favorites.findIndex((o) => o.id === r?.c.outputs[0].id)
        const o =
          favorites[
            ((i < 0 && op === 'previous' ? 0 : i) + (op === 'next' ? 1 : -1) + favorites.length) %
              favorites.length
          ]
        return o.id === 'default' ? restore(id) : route(id, { ...r?.c, outputs: [o] })
      }
      case 'switch': {
        const { favorites = [] } = await local.get('favorites')
        const out = r?.prev || favorites.find((x) => x.id !== r?.c.outputs[0].id) || defaultOut
        return out.id === 'default' ? restore(id) : route(id, { ...r?.c, outputs: [out] })
      }
      case 'mute': {
        const t = await tabs.get(id)
        if (r?.held) throw Error('Privacy lock')
        await tabs.update(id, { muted: !t.mutedInfo.muted })
        return levels()
      }
      case 'timer': {
        if (!r) throw Error('Apply a route first')
        await chrome.alarms.clear('sleep' + id)
        r.fading = false
        r.until = m.minutes ? Date.now() + clamp(m.minutes, 1, 720) * 60000 : 0
        if (r.until) await chrome.alarms.create('sleep' + id, { when: r.until - 5000 })
        await save(id, r)
        return levels()
      }
      case 'record': {
        if (r?.rec) {
          r.rec = await engine('record', id)
          await save(id, r)
          return r.rec
        }
        const a =
          r?.engine === 'Advanced' && r.status === 'Active'
            ? r
            : await route(id, { ...m.c, mode: 'Advanced' })
        if (a.engine !== 'Advanced' || a.status !== 'Active') throw Error(a.detail || a.status)
        a.recordStart = Date.now()
        a.rec = await engine('record', id)
        await save(id, a)
        return a.rec
      }

      case 'report':
        if (r?.engine === 'Advanced') {
          r.status = m.status
          if (m.status === 'Ended') r.rec = false
          if (r.c.private) await muteOwned(id, r, m.status !== 'Active')
          await save(id, r)
          await levels()
          if (m.status === 'Ended') await idle()
        }
        break
    }
  })
}
chrome.runtime.onMessage.addListener((m, s, reply) => {
  if (m.to === 'audio') return
  dispatch(m, s).then(
    (value) => reply({ value }),
    (e) => reply({ error: e.message }),
  )
  return true
})
chrome.commands.onCommand.addListener((op, t) => {
  if (!t) return
  if (op === 'mixer') chrome.sidePanel.open({ windowId: t.windowId }).catch(() => {})
  else
    session
      .set({ ['activated_' + t.id]: origin(t.url) })
      .then(() => dispatch({ op, id: t.id }, {}))
      .catch(() => {})
})
chrome.runtime.onInstalled.addListener(() => {
  local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' })
  syncRules()
})
chrome.runtime.onStartup.addListener(() => {
  local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' })
  syncRules()
})
