import assert from 'node:assert/strict'
import { timingSafeEqual } from 'node:crypto'
import { test } from 'node:test'
import worker from './worker.mjs'

// Cloudflare extends SubtleCrypto with this function. Use Node's equivalent in tests.
crypto.subtle.timingSafeEqual = timingSafeEqual
const env = {
  MONITOR_API_URL: 'https://lifequest.example',
  MONITOR_METRICS_TOKEN: 'metrics-fixture',
  TELEGRAM_BOT_TOKEN: '123:test-fixture',
  TELEGRAM_WEBHOOK_SECRET: 'webhook-fixture',
  TELEGRAM_CHAT_ID: '-1001234',
  TELEGRAM_ADMIN_IDS: '42, 55',
}

function fakeKv() {
  const values = new Map()
  return {
    async get(key, type) {
      const value = values.get(key) ?? null
      return type === 'json' ? JSON.parse(value) : value
    },
    async put(key, value) { values.set(key, value) },
  }
}

async function dispatch(message, secret = env.TELEGRAM_WEBHOOK_SECRET, runtime = env) {
  let pending
  const response = await worker.fetch(new Request('https://worker.example/telegram/webhook', {
    method: 'POST',
    headers: { 'X-Telegram-Bot-Api-Secret-Token': secret },
    body: JSON.stringify({ message }),
  }), runtime, { waitUntil(task) { pending = task } })
  await pending
  return response
}

const privateMessage = (text, id = 42, type = 'private') => ({
  text, from: { id, is_bot: false }, chat: { id, type },
})

test('webhook rejects forged requests and ignores users outside private admin chats', async (t) => {
  const upstream = t.mock.method(globalThis, 'fetch', async () => Response.json({ ok: true }))
  assert.equal((await dispatch(privateMessage('/status'), 'wrong-secret')).status, 403)
  assert.equal((await dispatch(privateMessage('/status', 333))).status, 204)
  assert.equal((await dispatch(privateMessage('/status', 42, 'group'))).status, 204)
  assert.equal(upstream.mock.calls.length, 0)
})

test('approved private commands show a menu and read authenticated metrics', async (t) => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    const { hostname, pathname } = new URL(url)
    if (hostname === 'api.telegram.org') {
      calls.push([pathname.split('/').at(-1), JSON.parse(init.body)])
      return Response.json({ ok: true })
    }
    if (pathname === '/metrics') {
      assert.equal(init.headers.Authorization, 'Bearer metrics-fixture')
      return Response.json({
        instance_id: 'instance', http_5xx_last_5m: 0, gemini_consecutive_failures: 1,
        quest_completion_failures: 0, ai_requests_observed: 3,
      })
    }
    return Response.json({ status: 'ok' })
  })
  await dispatch(privateMessage('/start'))
  await dispatch(privateMessage('/status', 55))
  assert.deepEqual(calls[0][1].scope, { type: 'chat', chat_id: 42 })
  assert.match(calls[1][1].text, /\/testalert/)
  assert.equal(calls[2][1].chat_id, 55)
  assert.match(calls[2][1].text, /PostgreSQL: reachable\nGroq: 1 consecutive failed requests/)
})

test('test alert targets the alerts chat and observes the stored cooldown', async (t) => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (_url, init) => {
    calls.push(JSON.parse(init.body))
    return Response.json({ ok: true })
  })
  const runtime = { ...env, MONITOR_STATE: fakeKv() }
  await dispatch(privateMessage('/testalert'), env.TELEGRAM_WEBHOOK_SECRET, runtime)
  await dispatch(privateMessage('/testalert'), env.TELEGRAM_WEBHOOK_SECRET, runtime)
  assert.equal(calls[0].chat_id, env.TELEGRAM_CHAT_ID)
  assert.equal(calls.slice(1).every(({ chat_id }) => chat_id === 42), true)
  assert.match(calls[2].text, /recently/)
})

test('scheduled monitor persists incidents across invocations and sends recovery once', async (t) => {
  let apiAvailable = false
  let metricsAvailable = true
  let failures = 3
  let completionFailures = 1
  const messages = []
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    const { hostname, pathname } = new URL(url)
    if (hostname === 'api.telegram.org') {
      messages.push(JSON.parse(init.body).text)
      return Response.json({ ok: true })
    }
    if (pathname === '/health' && !apiAvailable) return new Response(null, { status: 503 })
    if (pathname === '/metrics') {
      if (!metricsAvailable) return new Response(null, { status: 401 })
      return Response.json({
        instance_id: 'instance', http_5xx_last_5m: 0, gemini_consecutive_failures: failures,
        quest_completion_failures: completionFailures, ai_requests_observed: 3,
      })
    }
    return Response.json({ status: 'ok' })
  })
  const runtime = { ...env, MONITOR_STATE: fakeKv() }
  await worker.scheduled(null, runtime)
  assert.equal(messages.length, 0)
  await worker.scheduled(null, runtime)
  await worker.scheduled(null, runtime)
  assert.deepEqual(messages, ['[ERROR] LifeQuest API is unreachable.'])

  apiAvailable = true
  await worker.scheduled(null, runtime)
  assert.equal(messages.filter((text) => /^\[RECOVERED\] LifeQuest API/.test(text)).length, 1)
  assert.equal(messages.filter((text) => /failed quest completion/.test(text)).length, 1)

  failures = 0
  metricsAvailable = false
  const previous = messages.length
  await worker.scheduled(null, runtime)
  assert.equal(messages.length, previous)
  metricsAvailable = true
  completionFailures = 2
  await worker.scheduled(null, runtime)
  assert.equal(messages.filter((text) => /failed quest completion/.test(text)).length, 2)
  assert.equal(messages.filter((text) => /^\[RECOVERED\] LifeQuest Groq/.test(text)).length, 1)
})

test('Telegram failure logs identify the cause without exposing the bot token', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {})
  const upstream = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 401 }))
  const runtime = { ...env, TELEGRAM_BOT_TOKEN: `  ${env.TELEGRAM_BOT_TOKEN}  ` }
  await dispatch(privateMessage('/start'), env.TELEGRAM_WEBHOOK_SECRET, runtime)
  assert.equal(upstream.mock.calls.length, 2)
  assert.match(upstream.mock.calls[0].arguments[0], /bot123:test-fixture\/setMyCommands$/)

  const messages = () => warn.mock.calls.map(({ arguments: [line] }) => line)
  assert.ok(messages().includes('Telegram setMyCommands failed: HTTP 401'))
  assert.ok(messages().includes('Telegram sendMessage failed: HTTP 401'))
  assert.ok(messages().every((line) => !line.includes(env.TELEGRAM_BOT_TOKEN)))

  upstream.mock.mockImplementation(async () => { throw new Error(`Network error: ${env.TELEGRAM_BOT_TOKEN}`) })
  await dispatch(privateMessage('/help'))
  assert.ok(messages().includes('Telegram sendMessage failed: could not reach Telegram'))
  assert.ok(messages().every((line) => !line.includes(env.TELEGRAM_BOT_TOKEN)))

  await dispatch(privateMessage('/help'), env.TELEGRAM_WEBHOOK_SECRET, { ...env, TELEGRAM_BOT_TOKEN: 'invalid' })
  assert.ok(messages().includes('Telegram sendMessage failed: TELEGRAM_BOT_TOKEN has an invalid format'))
})

test('upstream redirects are never followed with credentials', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {})
  const upstream = t.mock.method(globalThis, 'fetch', async (_url, options) => {
    assert.equal(options.redirect, 'manual')
    return Response.redirect('https://unexpected.example', 302)
  })

  await dispatch(privateMessage('/help'))
  assert.equal(upstream.mock.calls.length, 1)
  assert.ok(warn.mock.calls.some(({ arguments: [line] }) => line === 'Telegram sendMessage failed: HTTP 302'))
})
