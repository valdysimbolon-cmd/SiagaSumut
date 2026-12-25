import assert from 'node:assert/strict'
import test from 'node:test'

import {
  createRiskAutoRefresh,
  RISK_AUTO_REFRESH_INTERVAL_MS,
} from '../src/hooks/riskAutoRefresh.js'

function fakeEventTarget() {
  const listeners = new Map()
  return {
    addEventListener(type, handler) {
      listeners.set(type, [...(listeners.get(type) || []), handler])
    },
    removeEventListener(type, handler) {
      listeners.set(type, (listeners.get(type) || []).filter((item) => item !== handler))
    },
    emit(type) {
      for (const handler of listeners.get(type) || []) handler()
    },
    listenerCount(type) {
      return (listeners.get(type) || []).length
    },
  }
}

function setup({ fetchRisks } = {}) {
  const documentRef = { ...fakeEventTarget(), visibilityState: 'visible' }
  const windowRef = fakeEventTarget()
  const successes = []
  const failures = []
  let intervalHandler = null
  let intervalMs = null
  let cleared = false
  const refresher = createRiskAutoRefresh({
    fetchRisks: fetchRisks || (async () => [{ regionCode: '1201' }]),
    onSuccess: (records, reason) => successes.push({ records, reason }),
    onFailure: (error, reason) => failures.push({ error, reason }),
    documentRef,
    windowRef,
    setIntervalFn: (handler, ms) => {
      intervalHandler = handler
      intervalMs = ms
      return 42
    },
    clearIntervalFn: () => {
      cleared = true
    },
  })
  return {
    refresher,
    documentRef,
    windowRef,
    successes,
    failures,
    tick: () => intervalHandler?.(),
    intervalMs: () => intervalMs,
    wasCleared: () => cleared,
  }
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

test('refreshes every 10 minutes while the tab is visible', async () => {
  const ctx = setup()
  ctx.refresher.start()
  assert.equal(ctx.intervalMs(), RISK_AUTO_REFRESH_INTERVAL_MS)
  assert.equal(RISK_AUTO_REFRESH_INTERVAL_MS, 10 * 60 * 1000)

  ctx.tick()
  await flush()
  assert.equal(ctx.successes.length, 1)
  assert.equal(ctx.successes[0].reason, 'interval')
  ctx.refresher.stop()
})

test('skips interval refresh while hidden, catches up when visible again', async () => {
  const ctx = setup()
  ctx.refresher.start()

  ctx.documentRef.visibilityState = 'hidden'
  ctx.tick()
  await flush()
  assert.equal(ctx.successes.length, 0)

  ctx.documentRef.visibilityState = 'visible'
  ctx.documentRef.emit('visibilitychange')
  await flush()
  assert.equal(ctx.successes.length, 1)
  assert.equal(ctx.successes[0].reason, 'visible')
  ctx.refresher.stop()
})

test('refreshes when the window regains focus', async () => {
  const ctx = setup()
  ctx.refresher.start()
  ctx.windowRef.emit('focus')
  await flush()
  assert.equal(ctx.successes.length, 1)
  assert.equal(ctx.successes[0].reason, 'focus')
  ctx.refresher.stop()
})

test('deduplicates overlapping refreshes', async () => {
  let calls = 0
  let release
  const gate = new Promise((resolve) => {
    release = resolve
  })
  const ctx = setup({
    fetchRisks: async () => {
      calls += 1
      await gate
      return []
    },
  })
  ctx.refresher.start()
  ctx.tick()
  ctx.windowRef.emit('focus')
  ctx.documentRef.emit('visibilitychange')
  release()
  await flush()
  assert.equal(calls, 1)
  assert.equal(ctx.successes.length, 1)
  ctx.refresher.stop()
})

test('reports failure without success so old data can stay on screen', async () => {
  const ctx = setup({
    fetchRisks: async () => {
      throw new Error('network down')
    },
  })
  ctx.refresher.start()
  ctx.tick()
  await flush()
  assert.equal(ctx.successes.length, 0)
  assert.equal(ctx.failures.length, 1)
  assert.equal(ctx.failures[0].error.message, 'network down')
  ctx.refresher.stop()
})

test('stop removes listeners, clears the timer, and silences late results', async () => {
  let release
  const gate = new Promise((resolve) => {
    release = resolve
  })
  const ctx = setup({
    fetchRisks: async () => {
      await gate
      return [{ regionCode: '1201' }]
    },
  })
  ctx.refresher.start()
  ctx.tick()
  ctx.refresher.stop()
  release()
  await flush()
  assert.equal(ctx.successes.length, 0)
  assert.equal(ctx.wasCleared(), true)
  assert.equal(ctx.documentRef.listenerCount('visibilitychange'), 0)
  assert.equal(ctx.windowRef.listenerCount('focus'), 0)
})
