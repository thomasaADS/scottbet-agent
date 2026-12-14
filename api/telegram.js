// Telegram webhook: status buttons under each lead, and replies with a deposit
// amount. Telegram signs every call with the secret in TELEGRAM_WEBHOOK_SECRET.
//
//   ✅ ענה                -> Meta QualifiedLead
//   💰 הפקיד + amount     -> Meta Purchase (ILS)
//   other statuses        -> message (and sheet) only
//
// Website leads are matched to the ad click with the context sealed into the
// message at sign-up. Lead-form leads are matched by their Meta lead id.

import { sendLeadAdEvent, sendWebsiteEvent } from "./_lib/meta.js";
import { STATUSES, depositKeyboard, depositLabel, formatIls, mainKeyboard, parseAmount, parseData, urlRows } from "./_lib/lead-status.js";
import { tg } from "./_lib/telegram-api.js";
import { findSealed, seal } from "./_lib/vault.js";

const STATUS_PREFIX = "📌 סטטוס:";

const now = () => new Date().toLocaleString("he-IL", { timeZone: "Asia/Jerusalem", dateStyle: "short", timeStyle: "short" });
const nameOf = (user) => [user?.first_name, user?.last_name].filter(Boolean).join(" ") || user?.username || "צוות";

/** The lead text without its status line, plus the hidden links that must survive edits. */
function leadParts(message) {
  const lines = String(message.text || "").split("\n");
  const kept = lines.filter((line) => !line.startsWith(STATUS_PREFIX));
  const body = kept.join("\n");
  const links = (message.entities || []).filter((entity) => entity.type === "text_link" && entity.offset + entity.length <= body.length);
  return { body, links, keep: urlRows(message.reply_markup) };
}

const field = (body, label) => (body.match(new RegExp(`^${label}: (.+)$`, "m")) || [])[1]?.trim() || "";

/** Reports the status to Meta. Returns a short note for the status line. */
async function report(kind, amount, ref, body, links) {
  if (kind !== "qualified" && kind !== "purchase") return "";
  const name = kind === "qualified" ? "QualifiedLead" : "Purchase";
  const customData = kind === "purchase" ? { value: amount, currency: "ILS" } : undefined;
  const phone = field(body, "טלפון");

  if (ref.source === "fb") {
    if (!ref.b) return " · לא דווח לפייסבוק (חסר מזהה ליד)";
    const ok = await sendLeadAdEvent({ name, eventId: `${kind === "qualified" ? "ql" : "dep"}_fb_${ref.b}`, leadId: ref.b, phone, customData });
    return ok ? " · 📊 דווח לפייסבוק" : " · ⚠️ הדיווח לפייסבוק נכשל";
  }

  const context = findSealed(links, "c");
  if (ref.source !== "w" || !context) return " · לא דווח לפייסבוק (ליד ישן)";
  if (!context.count) return " · לא דווח לפייסבוק (ליד חשוד או לא ממודעה)";
  const ok = await sendWebsiteEvent({
    name,
    eventId: `${kind === "qualified" ? "ql" : "dep"}_${context.id}`,
    visitor: context.visitor,
    phone,
    firstName: field(body, "שם").split(/\s+/)[0],
    customData,
  });
  return ok ? " · 📊 דווח לפייסבוק" : " · ⚠️ הדיווח לפייסבוק נכשל";
}

/** Mirrors the status into the Google Sheet when the lead is stored there. */
async function syncSheet(ref, label, who, at) {
  if (!process.env.LEADS_WEBHOOK_URL || !ref.source || !ref.a) return;
  try {
    await fetch(process.env.LEADS_WEBHOOK_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "status", source: ref.source, ref: ref.a, status: label, by: who, at }),
      signal: AbortSignal.timeout(15000),
    });
  } catch (error) {
    console.error("Sheet status update failed", error instanceof Error ? error.message : error);
  }
}

/** Writes the status line on the lead message, reports to Meta and the sheet. */
async function applyStatus({ chatId, messageId, body, links, keep }, ref, label, kind, amount, who) {
  const at = now();
  const note = await report(kind, amount, ref, body, links);
  const result = await tg("editMessageText", {
    chat_id: chatId,
    message_id: messageId,
    text: `${body}\n${STATUS_PREFIX} ${label} · ${who} · ${at}${note}`,
    entities: links,
    link_preview_options: { is_disabled: true },
    reply_markup: mainKeyboard(ref.ref, keep),
  });
  await syncSheet(ref, label, who, at);
  return result.ok;
}

async function onButton(query) {
  const ref = parseData(query.data);
  const message = query.message;
  if (!ref || !message) return tg("answerCallbackQuery", { callback_query_id: query.id });
  const who = nameOf(query.from);
  const parts = leadParts(message);
  const target = { chatId: message.chat.id, messageId: message.message_id, ...parts };

  if (ref.key === "dep" || ref.key === "dback") {
    await tg("editMessageReplyMarkup", {
      chat_id: target.chatId,
      message_id: target.messageId,
      reply_markup: ref.key === "dep" ? depositKeyboard(ref.ref, parts.keep) : mainKeyboard(ref.ref, parts.keep),
    });
    return tg("answerCallbackQuery", { callback_query_id: query.id, text: ref.key === "dep" ? "בחרו את סכום ההפקדה" : "" });
  }

  if (ref.key === "dother") {
    // Ask for the amount as a reply. Everything needed to finish is sealed into the question.
    const name = field(parts.body, "שם") || "הליד";
    const question = `💰 כמה הפקיד/ה ${name}? השיבו להודעה הזו עם הסכום בשקלים, לדוגמה 750`;
    const sealed = seal({ v: 1, ref: query.data, mid: target.messageId, body: parts.body, links: parts.links, keep: parts.keep });
    await tg("sendMessage", {
      chat_id: target.chatId,
      text: question,
      entities: [{ type: "text_link", offset: 0, length: 2, url: `https://scottbet.net/#q=${sealed}` }],
      link_preview_options: { is_disabled: true },
      reply_parameters: { message_id: target.messageId, allow_sending_without_reply: true },
      reply_markup: { force_reply: true, input_field_placeholder: "סכום בשקלים" },
    });
    await tg("editMessageReplyMarkup", { chat_id: target.chatId, message_id: target.messageId, reply_markup: mainKeyboard(ref.ref, parts.keep) });
    return tg("answerCallbackQuery", { callback_query_id: query.id, text: "השיבו להודעה עם הסכום" });
  }

  let label;
  let kind = "";
  let amount = 0;
  const preset = ref.key.match(/^d(\d+)$/);
  if (preset) {
    amount = Number(preset[1]);
    label = depositLabel(amount);
    kind = "purchase";
  } else if (STATUSES[ref.key]) {
    label = STATUSES[ref.key];
    if (ref.key === "answered") kind = "qualified";
  } else {
    return tg("answerCallbackQuery", { callback_query_id: query.id });
  }

  const ok = await applyStatus(target, ref, label, kind, amount, who);
  return tg("answerCallbackQuery", { callback_query_id: query.id, text: ok ? `סומן: ${label}` : "לא הצלחתי לעדכן, נסו שוב" });
}

async function onReply(message) {
  const question = message.reply_to_message;
  const saved = question?.from?.is_bot ? findSealed(question.entities, "q") : null;
  if (!saved) return;
  const amount = parseAmount(message.text);
  if (!amount) {
    await tg("sendMessage", {
      chat_id: message.chat.id,
      text: "לא הבנתי את הסכום. השיבו להודעת השאלה עם מספר בלבד, לדוגמה 750",
      reply_parameters: { message_id: message.message_id, allow_sending_without_reply: true },
    });
    return;
  }
  const ref = parseData(saved.ref);
  const target = { chatId: message.chat.id, messageId: saved.mid, body: saved.body, links: saved.links, keep: saved.keep };
  const ok = await applyStatus(target, ref, depositLabel(amount), "purchase", amount, nameOf(message.from));
  await tg("editMessageText", {
    chat_id: message.chat.id,
    message_id: question.message_id,
    text: ok ? `✅ נרשמה הפקדה של ${formatIls(amount)}` : "⚠️ לא הצלחתי לעדכן את הליד, נסו שוב",
  });
}

export default async function handler(request, response) {
  if (request.method !== "POST") return response.status(405).end();
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!secret || request.headers["x-telegram-bot-api-secret-token"] !== secret) return response.status(401).end();

  const update = typeof request.body === "object" && request.body ? request.body : {};
  try {
    if (update.callback_query && String(update.callback_query.data || "").startsWith("st:")) await onButton(update.callback_query);
    else if (update.message?.reply_to_message) await onReply(update.message);
  } catch (error) {
    console.error("Telegram webhook failed", error instanceof Error ? error.stack : error);
  }
  return response.status(200).json({ ok: true });
}
