const commands = [
  { command: 'start', description: 'Open the LifeQuest Monitor menu' },
  { command: 'help', description: 'List available commands' },
  { command: 'status', description: 'Check FastAPI, PostgreSQL and Groq' },
  { command: 'testalert', description: 'Send a test message to the alerts chat' },
]
const help = commands.map(({ command, description }) => `/${command} — ${description}`).join('\n')

class UpstreamHttpError extends Error {
  constructor(status) {
    super(`Upstream HTTP ${status}`)
    this.status = status
  }
}

async function readJson(url, options = {}) {
  const response = await fetch(url, {
    // Older Workers reject 'error'. Keep redirects manual and reject their non-2xx status.
    redirect: 'manual',
    signal: AbortSignal.timeout(8_000),
    ...options,
  })
  if (!response.ok) throw new UpstreamHttpError(response.status)
  return response.json()
}

function apiUrl(env, path) {
  const base = new URL(env.MONITOR_API_URL)
  if (base.protocol !== 'https:') throw new Error('MONITOR_API_URL must use HTTPS')
  return new URL(path, base)
}

async function isHealthy(env, path) {
  try {
    return (await readJson(apiUrl(env, path))).status === 'ok'
  } catch {
    return false
  }
}

async function readMetrics(env) {
  try {
    const data = await readJson(apiUrl(env, '/metrics'), {
      headers: { Authorization: `Bearer ${env.MONITOR_METRICS_TOKEN}` },
    })
    // FastAPI retains the original metrics field name for compatibility.
    const metrics = {
      instance: data.instance_id,
      serverErrors: data.http_5xx_last_5m,
      groqFailures: data.gemini_consecutive_failures,
      completionFailures: data.quest_completion_failures,
      aiRequests: data.ai_requests_observed,
    }
    const counters = [metrics.serverErrors, metrics.groqFailures, metrics.completionFailures]
    return typeof metrics.instance === 'string' &&
      counters.every((value) => Number.isSafeInteger(value) && value >= 0) ? metrics : null
  } catch {
    return null
  }
}

async function checkLifeQuest(env) {
  const api = await isHealthy(env, '/health')
  if (!api) return { api, database: null, metrics: null }

  const [database, metrics] = await Promise.all([
    isHealthy(env, '/health/db'),
    readMetrics(env),
  ])
  return { api, database, metrics }
}

function telegramFailure(method, reason) {
  // Fetch errors can include a URL containing the bot token. Log only known fields.
  console.warn(`Telegram ${method} failed: ${reason}`)
  return new Error('Telegram request failed')
}

async function telegram(env, method, body) {
  const token = typeof env.TELEGRAM_BOT_TOKEN === 'string' ? env.TELEGRAM_BOT_TOKEN.trim() : ''
  if (!token) throw telegramFailure(method, 'TELEGRAM_BOT_TOKEN is missing')
  if (!/^\d+:[\w-]+$/.test(token)) {
    throw telegramFailure(method, 'TELEGRAM_BOT_TOKEN has an invalid format')
  }

  let result
  try {
    result = await readJson(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  } catch (error) {
    const reason = error instanceof UpstreamHttpError ? `HTTP ${error.status}`
      : error?.name === 'TimeoutError' ? 'request timed out'
      : error instanceof SyntaxError ? 'invalid response'
      : 'could not reach Telegram'
    throw telegramFailure(method, reason)
  }

  if (result?.ok !== true) {
    const reason = Number.isInteger(result?.error_code) ? `API error ${result.error_code}` : 'request rejected'
    throw telegramFailure(method, reason)
  }
}

function send(env, chatId, text) {
  return telegram(env, 'sendMessage', { chat_id: chatId, text })
}

function privateCommand(update, env) {
  const message = update?.message
  const sender = message?.from
  if (message?.chat?.type !== 'private' || sender?.is_bot ||
      !Number.isSafeInteger(sender?.id) || sender.id !== message.chat.id ||
      typeof message.text !== 'string') return null

  const allowed = (env.TELEGRAM_ADMIN_IDS ?? '').split(',').map((id) => id.trim())
  if (!allowed.includes(String(sender.id))) return null

  const command = /^\/([a-z]+)(?:@\w+)?(?:\s|$)/i.exec(message.text)?.[1]?.toLowerCase()
  return command ? { chatId: sender.id, command } : null
}

async function statusMessage(env) {
  const { api, database, metrics } = await checkLifeQuest(env)
  const groq = !metrics ? 'metrics unavailable'
    : metrics.aiRequests == null ? 'request history unavailable'
    : metrics.aiRequests === 0 ? 'no Groq requests observed'
    : `${metrics.groqFailures} consecutive failed requests`
  const db = database === null ? 'check unavailable' : database ? 'reachable' : 'unavailable'
  return `LifeQuest status\nBackend: ${api ? 'online' : 'unreachable (may be waking up)'}\nPostgreSQL: ${db}\nGroq: ${groq}`
}

async function testAlert(env, chatId) {
  if (!env.MONITOR_STATE) return send(env, chatId, 'Bind MONITOR_STATE to enable test alerts.')
  if (await env.MONITOR_STATE.get('last-test-alert')) {
    return send(env, chatId, 'A test alert was sent recently. Try again in a minute.')
  }
  try {
    await send(env, env.TELEGRAM_CHAT_ID, '[TEST] LifeQuest Telegram monitoring is connected.')
  } catch {
    return send(env, chatId, 'Could not send a test alert. Check the alerts chat and bot permissions.')
  }
  await env.MONITOR_STATE.put('last-test-alert', 'sent', { expirationTtl: 60 })
  return send(env, chatId, 'Test notification sent to the LifeQuest alerts chat.')
}

async function handleCommand(env, { chatId, command }) {
  switch (command) {
    case 'start':
      // Set the command menu for this approved private chat only.
      try {
        await telegram(env, 'setMyCommands', { scope: { type: 'chat', chat_id: chatId }, commands })
      } catch {
        console.warn('Could not set the Telegram command menu.')
      }
      return send(env, chatId, `Welcome to LifeQuest Monitor.\n\n${help}`)
    case 'help':
      return send(env, chatId, help)
    case 'status':
      return send(env, chatId, await statusMessage(env))
    case 'testalert':
      return testAlert(env, chatId)
  }
}

const alertRules = {
  api: ['[ERROR] LifeQuest API is unreachable.', '[RECOVERED] LifeQuest API is responding.'],
  database: ['[ERROR] LifeQuest PostgreSQL health check failed.', '[RECOVERED] LifeQuest PostgreSQL is reachable.'],
  server: ['[WARNING] LifeQuest API recorded at least five HTTP 5xx responses in five minutes.', '[RECOVERED] LifeQuest API error count is below the alert threshold.'],
  groq: ['[WARNING] LifeQuest recorded three consecutive Groq request failures.', '[RECOVERED] LifeQuest Groq failure count is below the alert threshold.'],
}

async function sendTransition(env, active, rule, incident) {
  // Missing observations preserve existing incidents instead of announcing recovery.
  if (incident === null || Boolean(active[rule]) === incident) return
  try {
    await send(env, env.TELEGRAM_CHAT_ID, alertRules[rule][incident ? 0 : 1])
    active[rule] = incident
  } catch {
    console.warn(`LifeQuest ${rule} alert delivery failed. The next check will retry if applicable.`)
  }
}

async function monitor(env) {
  const store = env.MONITOR_STATE
  if (!store) throw new Error('Create a KV binding named MONITOR_STATE')

  const state = await store.get('monitor', 'json') ?? { apiMisses: 0, databaseMisses: 0, active: {} }
  const { api, database, metrics } = await checkLifeQuest(env)
  state.apiMisses = api ? 0 : Math.min(2, state.apiMisses + 1)
  if (database !== null) state.databaseMisses = database ? 0 : Math.min(2, state.databaseMisses + 1)

  await sendTransition(env, state.active, 'api', api ? false : state.apiMisses >= 2 ? true : null)
  await sendTransition(env, state.active, 'database',
    database === true ? false : database === false && state.databaseMisses >= 2 ? true : null)

  if (metrics) {
    await sendTransition(env, state.active, 'server', metrics.serverErrors >= 5)
    await sendTransition(env, state.active, 'groq', metrics.groqFailures >= 3)
    const previousFailures = metrics.instance === state.instance ? state.completionFailures : 0
    if (metrics.completionFailures > previousFailures) {
      try {
        await send(env, env.TELEGRAM_CHAT_ID, '[ERROR] LifeQuest recorded a failed quest completion.')
        state.instance = metrics.instance
        state.completionFailures = metrics.completionFailures
      } catch {
        console.warn('LifeQuest quest-completion alert delivery failed.')
      }
    } else {
      state.instance = metrics.instance
      state.completionFailures = metrics.completionFailures
    }
  }
  await store.put('monitor', JSON.stringify(state))
}

function validWebhookSecret(request, expected) {
  const received = request.headers.get('X-Telegram-Bot-Api-Secret-Token')
  if (!expected || !received || !/^[A-Za-z0-9_-]+$/.test(received)) return false
  const bytes = new TextEncoder()
  const incoming = bytes.encode(received)
  const configured = bytes.encode(expected)
  return incoming.length === configured.length && crypto.subtle.timingSafeEqual(incoming, configured)
}

export default {
  async fetch(request, env, context) {
    const path = new URL(request.url).pathname
    if (path === '/' && request.method === 'GET') {
      return Response.json({ service: 'lifequest-telegram' })
    }
    if (path !== '/telegram/webhook') return new Response(null, { status: 404 })
    if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } })
    if (!validWebhookSecret(request, env.TELEGRAM_WEBHOOK_SECRET)) return new Response(null, { status: 403 })

    let update
    try {
      update = await request.json()
    } catch {
      return new Response(null, { status: 400 })
    }
    const command = privateCommand(update, env)
    // Acknowledge Telegram immediately. Render checks may take several seconds.
    if (command) context.waitUntil(handleCommand(env, command).catch(() => {
      console.warn('LifeQuest Telegram command failed.')
    }))
    return new Response(null, { status: 204 })
  },

  async scheduled(_event, env) {
    await monitor(env)
  },
}
