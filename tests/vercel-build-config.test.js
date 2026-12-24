import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { env, execPath } from 'node:process'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

const workspaceRoot = fileURLToPath(new URL('../', import.meta.url))

function importViteConfig({ vercelEnv, apiBaseUrl }) {
  const childEnv = { ...env, VERCEL_ENV: vercelEnv }
  if (apiBaseUrl === undefined) {
    delete childEnv.VITE_API_BASE_URL
  } else {
    childEnv.VITE_API_BASE_URL = apiBaseUrl
  }

  return spawnSync(
    execPath,
    ['--input-type=module', '-e', 'await import("./vite.config.js")'],
    { cwd: workspaceRoot, env: childEnv, encoding: 'utf8' },
  )
}

test('Vercel production build requires a public API origin', () => {
  const result = importViteConfig({ vercelEnv: 'production' })

  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /VITE_API_BASE_URL must point to the public API/)
})

test('Vercel production build rejects local, non-HTTPS, and path-based API URLs', () => {
  for (const apiBaseUrl of [
    'http://127.0.0.1:8000',
    'https://localhost:8000',
    'https://api.example.com/v1',
  ]) {
    const result = importViteConfig({ vercelEnv: 'production', apiBaseUrl })

    assert.notEqual(result.status, 0, `Expected ${apiBaseUrl} to be rejected`)
    assert.match(result.stderr, /must be an HTTPS public API origin/)
  }
})

test('Vercel production build accepts a public HTTPS API origin', () => {
  const result = importViteConfig({
    vercelEnv: 'production',
    apiBaseUrl: 'https://api.example.com',
  })

  assert.equal(result.status, 0, result.stderr)
})

test('non-production builds do not require a public API origin', () => {
  const result = importViteConfig({ vercelEnv: 'preview' })

  assert.equal(result.status, 0, result.stderr)
})

test('Vercel rewrites nested application routes to the SPA entry point', () => {
  const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'))

  assert.deepEqual(config.rewrites, [{ source: '/(.*)', destination: '/' }])
})
