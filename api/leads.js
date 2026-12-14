// Receives the signup form and forwards the lead to:
//   TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID  - the team's Telegram group (required)
//   LEADS_WEBHOOK_URL                      - the Google Sheet script (optional)
// and reports CompleteRegistration to Meta for clean sign-ups from Meta ads.
//
// The data Meta needs later (click ids, browser, page) is sealed into a hidden
// link inside the Telegram message, so the status buttons can report
// QualifiedLead and Purchase without a database.

import { sendWebsiteEvent, visitorContext } from "./_lib/meta.js";
import { checkToken, clientInfo, isAutomated, isBlocked, looksLikeVpn, looksMadeUp, looksOdd, markSent, networkInfo, repeatCounts } from "./_lib/guard.js";
import { describeSource } from "./_lib/source.js";
import { mainKeyboard } from "./_lib/lead-status.js";
import { later, tg } from "./_lib/telegram-api.js";
import { seal } from "./_lib/vault.js";

function clean(value, max) {
  return String(value ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max);
}

/** Pretend success so whoever sent it cannot tell it was dropped. */
function drop(response, reason, details) {
  console.warn("Lead dropped", JSON.stringify({ reason, ...details }));
  return response.status(200).json({ ok: true, count: false });
}

export default async function handler(request, response) {
  if (request.method !== "POST") {
    response.setHeader("Allow", "POST");
    return response.status(405).json({ error: "Method not allowed" });
  }

  const body = typeof request.body === "object" && request.body ? request.body : {};
  const lead = {
    name: clean(body.name, 100),
    phone: clean(body.phone, 20).replace(/[\s-]/g, ""),
    ageConfirmed: body.ageConfirmed === true,
    source: clean(body.source, 500),
    referrer: clean(body.referrer, 120),
    placement: clean(body.placement, 40),
    receivedAt: new Date().toISOString(),
  };

  const origin = describeSource(lead.source, lead.referrer);
  lead.sourceLabel = origin.label;
  const client = clientInfo(request);
  const network = await networkInfo(client.ip);
  const details = { ip: client.ip, network: `${network.asn} ${network.org}`.trim(), country: client.country, name: lead.name, phone: lead.phone };

  // Silent drops: bots and blocked senders.
  const tokenState = checkToken(body.token);
  if (clean(body.website, 200)) return drop(response, "honeypot", details);
  if (tokenState !== "ok") return drop(response, tokenState, details);
  if (isAutomated(request, body.wd)) return drop(response, "automated", details);
  if (isBlocked(client.ip, network.asn)) return drop(response, "blocked", details);

  // Visible errors: things a real person can fix.
  if (lead.name.length < 2) return response.status(400).json({ error: "נא להזין שם מלא" });
  const local = lead.phone.replace(/^\+?972/, "0");
  if (!/^05\d{8}$/.test(local) || looksMadeUp(local)) return response.status(400).json({ error: "נא להזין מספר נייד ישראלי תקין" });
  lead.phone = local;
  if (!lead.ageConfirmed) return response.status(400).json({ error: "יש לאשר גיל 18+" });

  // Same phone again within 30 minutes: already with the team, do not send twice.
  const repeats = repeatCounts(client.ip, lead.phone);
  if (repeats.duplicatePhone) return drop(response, "duplicate_phone", details);

  // Warning signs: shown in Telegram, and the lead is not reported to Meta.
  const warnings = [];
  if (repeats.sameIp > 0) warnings.push(`אותה כתובת IP שלחה כבר ${repeats.sameIp} לידים ב-24 שעות`);
  if (repeats.samePhone > 0) warnings.push("המספר כבר נשלח היום");
  if (looksOdd(lead.phone)) warnings.push("מספר טלפון שנראה מומצא");
  if (client.country && client.country !== "IL") warnings.push(`נשלח מחוץ לישראל (${client.country})`);
  if (looksLikeVpn(network.org)) warnings.push(`נשלח דרך VPN / שרת (${network.org})`);

  const params = new URLSearchParams(lead.source);
  const host = String(request.headers.host || "scottbet.net");
  const visitor = visitorContext(request, {
    search: lead.source,
    url: `https://${host}${lead.placement === "register" ? "/register" : "/"}`,
  });
  const fromMetaAd = Boolean(visitor.fbc) || /^(facebook|fb|instagram|ig|meta|an|msg)$/i.test(params.get("utm_source") || "");
  const countForMeta = warnings.length === 0 && fromMetaAd;

  Object.assign(lead, {
    id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    ip: client.ip,
    country: client.country,
    city: client.city,
    device: client.device,
    network: `${network.org}${network.asn ? ` (${network.asn})` : ""}`,
    suspicious: warnings.length > 0,
    warnings: warnings.join(" | "),
    countedInPixel: countForMeta,
    campaign: params.get("utm_campaign") || params.get("utm_source") || "ישיר",
    adset: params.get("utm_term") || "",
    ad: params.get("utm_content") || "",
  });

  const { LEADS_WEBHOOK_URL, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID } = process.env;
  if (!TELEGRAM_BOT_TOKEN || !TELEGRAM_CHAT_ID) {
    console.error("Lead received but Telegram is not configured");
    return response.status(503).json({ error: "ההרשמה אינה זמינה כרגע, נסו שוב מאוחר יותר" });
  }

  const time = new Date().toLocaleString("he-IL", { timeZone: "Asia/Jerusalem", dateStyle: "short", timeStyle: "short" });
  const international = `972${lead.phone.slice(1)}`;
  const firstName = lead.name.split(/\s+/)[0];
  const greeting = `היי ${firstName}, כאן scottbet 👋 קיבלנו את הפרטים שהשארת באתר.`;
  const text = [
    warnings.length ? "⚠️ ליד חשוד · טופס באתר" : "🟢 ליד חדש · טופס באתר",
    ...warnings.map((warning) => `⚠️ ${warning}`),
    `${origin.icon} הגיע מ: ${origin.label}`,
    `שם: ${lead.name}`,
    `טלפון: ${lead.phone}`,
    `קמפיין: ${lead.campaign}`,
    ...(lead.adset ? [`קהל: ${lead.adset}`] : []),
    ...(lead.ad ? [`מודעה: ${lead.ad}`] : []),
    `עמוד: ${lead.placement === "register" ? "עמוד הרשמה (/register)" : "דף הבית"}`,
    `זמן: ${time}`,
    `IP: ${client.ip || "?"} · ${client.city ? `${client.city}, ` : ""}${client.country || "?"} · ${client.device}`,
    `רשת: ${network.org || "לא ידוע"}${network.asn ? ` (${network.asn})` : ""}`,
    countForMeta ? "📊 נספר בפיקסל של מטא" : "🚫 לא נספר בפיקסל (לא הגיע ממודעת מטא, או חשוד)",
  ].join("\n");

  // The first emoji (2 UTF-16 units) links to the sealed context for the status buttons.
  const sealed = seal({ v: 1, id: lead.id, count: countForMeta, visitor });
  const sent = await tg("sendMessage", {
    chat_id: TELEGRAM_CHAT_ID,
    text,
    entities: [{ type: "text_link", offset: 0, length: 2, url: `https://${host}/#c=${sealed}` }],
    link_preview_options: { is_disabled: true },
    reply_markup: mainKeyboard(`w:${lead.id}`, [
      [{ text: "💬 שליחת וואטסאפ", url: `https://wa.me/${international}?text=${encodeURIComponent(greeting)}` }],
    ]),
  });
  if (!sent.ok) {
    console.error("Lead delivery to Telegram failed", sent.description);
    return response.status(502).json({ error: "שגיאה בשליחה, נסו שוב" });
  }
  markSent(client.ip, lead.phone);

  // The sheet and Meta must not hold up the visitor's confirmation.
  const followUps = [];
  if (LEADS_WEBHOOK_URL) {
    followUps.push(
      fetch(LEADS_WEBHOOK_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(lead),
        signal: AbortSignal.timeout(15000),
      }).catch((error) => console.error("Sheet delivery failed", error instanceof Error ? error.message : error)),
    );
  }
  const eventId = clean(body.eventId, 80);
  if (countForMeta && /^[\w-]{6,80}$/.test(eventId)) {
    followUps.push(sendWebsiteEvent({ name: "CompleteRegistration", eventId, visitor, phone: lead.phone, firstName }));
  }
  const pending = Promise.allSettled(followUps);
  const awaitHere = later(pending);
  if (awaitHere) await awaitHere;

  return response.status(200).json({ ok: true, count: countForMeta });
}
