// alerts.mjs - optional Telegram alerts (set TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID)
const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const CHAT = process.env.TELEGRAM_CHAT_ID;
export const alertsEnabled = !!(TOKEN && CHAT);

export async function sendAlert(text) {
  if (!alertsEnabled) return false;
  try {
    const res = await fetch(`https://api.telegram.org/bot${TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: CHAT, text: String(text).slice(0, 3500) }),
      signal: AbortSignal.timeout(10000)
    });
    return res.ok;
  } catch {
    return false;
  }
}
