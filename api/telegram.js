// Telegram webhook: handles presses on the lead status buttons.
// Telegram signs every call with the secret set in TELEGRAM_WEBHOOK_SECRET.
import { STATUSES } from "./_lib/lead-status.js";

const STATUS_PREFIX = "📌 סטטוס:";

async function telegram(method, body) {
  const response = await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return response.json().catch(() => ({}));
}

export default async function handler(request, response) {
  if (request.method !== "POST") return response.status(405).end();
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!secret || request.headers["x-telegram-bot-api-secret-token"] !== secret) return response.status(401).end();

  const update = typeof request.body === "object" && request.body ? request.body : {};
  const query = update.callback_query;
  if (!query || !String(query.data || "").startsWith("st:")) return response.status(200).json({ ok: true });

  // "st:<status>" or "st:<status>:<source>:<ref>" (source "w" = website, "fb" = Facebook form row)
  const [, key, source, ref] = String(query.data).split(":");
  const label = STATUSES[key];
  const message = query.message;
  if (!label || !message) {
    await telegram("answerCallbackQuery", { callback_query_id: query.id });
    return response.status(200).json({ ok: true });
  }

  const who = [query.from?.first_name, query.from?.last_name].filter(Boolean).join(" ") || query.from?.username || "צוות";
  const time = new Date().toLocaleString("he-IL", { timeZone: "Asia/Jerusalem", dateStyle: "short", timeStyle: "short" });
  const body = String(message.text || "")
    .split("\n")
    .filter((line) => !line.startsWith(STATUS_PREFIX))
    .join("\n");
  const text = `${body}\n${STATUS_PREFIX} ${label} · ${who} · ${time}`;

  const result = await telegram("editMessageText", {
    chat_id: message.chat.id,
    message_id: message.message_id,
    text,
    reply_markup: message.reply_markup,
  });
  await telegram("answerCallbackQuery", {
    callback_query_id: query.id,
    text: result.ok ? `סומן: ${label}` : "לא הצלחתי לעדכן, נסו שוב",
  });

  // Mirror the status into the Google Sheet when the lead is stored there.
  if (process.env.LEADS_WEBHOOK_URL && source && ref) {
    try {
      await fetch(process.env.LEADS_WEBHOOK_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "status", source, ref, status: label, by: who, at: time }),
        signal: AbortSignal.timeout(8000),
      });
    } catch (error) {
      console.error("Sheet status update failed", error instanceof Error ? error.message : error);
    }
  }
  return response.status(200).json({ ok: true });
}
