# LifeQuest Telegram Worker

This Worker runs on Cloudflare's Free plan. It receives private admin commands
from Telegram and checks the existing Render API on a schedule.

## Deploy in Cloudflare

1. Open the existing `lifequest-telegram` Worker and click **Edit code**.
   Replace the starter script with the entire contents of [worker.mjs](worker.mjs)
   and click **Deploy**. Visiting the Worker root should return
   `{"service":"lifequest-telegram"}`.
2. In **Settings → Runtime variables and secrets**, confirm these production settings.

   | Name | Type | Value |
   | --- | --- | --- |
   | `TELEGRAM_BOT_TOKEN` | Secret | Token from BotFather |
   | `TELEGRAM_WEBHOOK_SECRET` | Secret | Random value also used when calling Telegram's `setWebhook` |
   | `MONITOR_METRICS_TOKEN` | Secret | Same value as on the Render API |
   | `MONITOR_API_URL` | Text | Public Render API origin |
   | `TELEGRAM_CHAT_ID` | Text | Alerts channel ID or public channel username |
   | `TELEGRAM_ADMIN_IDS` | Text | Comma-separated numeric Telegram user IDs |

3. Under **Storage & databases → Workers KV**, create a namespace called
   `lifequest-monitor-state`. Under the Worker's **Bindings → Add binding**,
   bind that namespace as `MONITOR_STATE`. It stores alert state and the best-effort
   test alert cooldown. The bot must have posting permission in the alerts channel.
4. Under **Settings → Trigger Events**, add a Cron Trigger with
   `*/5 * * * *` for checks every five minutes. Two failed observations trigger
   API and database outage alerts. Metrics alerts depend on the data available at
   each check. Render may take time to wake up after inactivity.

## Register the Telegram webhook

Stop any local LifeQuest command listener before switching Telegram to webhook mode.
Run the following in PowerShell after deploying the Worker. Enter the public
Worker origin, then enter the two secret values at the masked prompts.

```powershell
$workerOrigin = (Read-Host 'Public https://...workers.dev URL').TrimEnd('/')
$botToken = [System.Net.NetworkCredential]::new('', (Read-Host 'BotFather token' -AsSecureString)).Password
$hookSecret = [System.Net.NetworkCredential]::new('', (Read-Host 'Cloudflare webhook secret' -AsSecureString)).Password

try {
    $result = Invoke-RestMethod -Method Post `
        -Uri "https://api.telegram.org/bot$botToken/setWebhook" `
        -ContentType 'application/json' `
        -Body (@{
            url = "$workerOrigin/telegram/webhook"
            secret_token = $hookSecret
            allowed_updates = @('message')
        } | ConvertTo-Json) -ErrorAction Stop

    if ($result.ok) { Write-Output 'Telegram webhook registered.' }
    else { Write-Warning 'Telegram did not register the webhook.' }
} catch {
    Write-Warning 'Webhook registration failed. Check the token, secret format and Worker URL.'
} finally {
    Remove-Variable botToken, hookSecret
}
```

In a private chat with the bot, send `/start`, then `/status`. Send
`/testalert` after binding KV to check delivery to the alerts chat. For scheduled
checks, look under **Settings → Trigger Events → View events**. These checks
use the existing backend endpoints and need no database credentials on Cloudflare.

Run the local tests with `node --test telegram-worker/worker.test.mjs`.
