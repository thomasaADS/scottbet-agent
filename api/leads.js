// Receives the signup form. Forwards each lead to whichever destinations are
// configured as environment variables in Vercel:
//   LEADS_WEBHOOK_URL                      - any HTTPS endpoint (CRM, Zapier, Make, Google Sheet script)
//   TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID  - a Telegram chat or group
// With nothing configured the request is rejected so that leads are never
// silently dropped.

import { sendMetaEvent } from "./_lib/meta.js";
import { checkToken, clientInfo, isBlocked, looksLikeVpn, networkInfo, repeatCounts } from "./_lib/guard.js";
import { describeSource } from "./_lib/source.js";
import { statusRows } from "./_lib/lead-status.js";

function clean(value, max) {
  return String(value ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max);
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

  // Bots: hidden field filled, or no valid page token / submitted too fast.
  // Answer "ok" so the sender cannot tell it was dropped.
  const tokenState = checkToken(body.token);
  const network = await networkInfo(client.ip);
  const blocked = isBlocked(client.ip, network.asn);
  if (clean(body.website, 200) || tokenState !== "ok" || blocked) {
    const reason = blocked ? "blocked" : clean(body.website, 200) ? "honeypot" : tokenState;
    console.warn("Lead dropped", JSON.stringify({ reason, ip: client.ip, network: `${network.asn} ${network.org}`.trim(), country: client.country, name: lead.name, phone: lead.phone }));
    return response.status(200).json({ ok: true, count: false });
  }

  if (lead.name.length < 2) return response.status(400).json({ error: "נא להזין שם מלא" });
  const local = lead.phone.replace(/^\+?972/, "0");
  if (!/^05\d{8}$/.test(local)) return response.status(400).json({ error: "נא להזין מספר נייד ישראלי תקין" });
  lead.phone = local;
  if (!lead.ageConfirmed) return response.status(400).json({ error: "יש לאשר גיל 18+" });

  // Warning signs: shown in Telegram, and the lead is not reported to Meta.
  const repeats = repeatCounts(client.ip, lead.phone);
  const warnings = [];
  if (repeats.sameIp > 0) warnings.push(`אותה כתובת IP שלחה כבר ${repeats.sameIp} לידים ב-24 שעות`);
  if (repeats.samePhone > 0) warnings.push("המספר כבר נשלח קודם");
  if (client.country && client.country !== "IL") warnings.push(`נשלח מחוץ לישראל (${client.country})`);
  if (looksLikeVpn(network.org)) warnings.push(`נשלח דרך VPN / שרת (${network.org})`);
  const params = new URLSearchParams(lead.source);
  const fromMetaAd = Boolean(params.get("fbclid")) || /(^|;\s*)_fbc=/.test(String(request.headers.cookie || "")) || /^(facebook|fb|instagram|ig|meta)$/i.test(params.get("utm_source") || "");
  const countForMeta = warnings.length === 0 && fromMetaAd;
  lead.ip = client.ip;
  lead.country = client.country;
  lead.suspicious = warnings.length > 0;
  lead.id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  lead.campaign = params.get("utm_campaign") || params.get("utm_source") || "ישיר";
  lead.adset = params.get("utm_term") || "";
  lead.ad = params.get("utm_content") || "";
  lead.city = client.city;
  lead.device = client.device;
  lead.network = `${network.org}${network.asn ? ` (${network.asn})` : ""}`;
  lead.warnings = warnings.join(" | ");
  lead.countedInPixel = countForMeta;

  const { LEADS_WEBHOOK_URL, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID } = process.env;
  const deliveries = [];

  if (LEADS_WEBHOOK_URL) {
    deliveries.push(
      fetch(LEADS_WEBHOOK_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(lead),
      }),
    );
  }

  if (TELEGRAM_BOT_TOKEN && TELEGRAM_CHAT_ID) {
    const campaign = new URLSearchParams(lead.source).get("utm_campaign") || new URLSearchParams(lead.source).get("utm_source");
    const time = new Date().toLocaleString("he-IL", { timeZone: "Asia/Jerusalem", dateStyle: "short", timeStyle: "short" });
    const digits = lead.phone.replace(/\D/g, "");
    const international = digits.startsWith("972") ? digits : digits.startsWith("0") ? `972${digits.slice(1)}` : digits;
    const firstName = lead.name.split(/\s+/)[0];
    const greeting = `היי ${firstName}, כאן scottbet 👋 קיבלנו את הפרטים שהשארת באתר.`;
    const text = [
      warnings.length ? "⚠️ ליד חשוד · טופס באתר" : "🟢 ליד חדש · טופס באתר",
      ...warnings.map((warning) => `⚠️ ${warning}`),
      `${origin.icon} הגיע מ: ${origin.label}`,
      `שם: ${lead.name}`,
      `טלפון: ${lead.phone}`,
      `קמפיין: ${campaign || "ישיר"}`,
      ...(params.get("utm_term") ? [`קהל: ${params.get("utm_term")}`] : []),
      ...(params.get("utm_content") ? [`מודעה: ${params.get("utm_content")}`] : []),
      `עמוד: ${lead.placement === "register" ? "עמוד הרשמה (/register)" : "דף הבית"}`,
      `זמן: ${time}`,
      `IP: ${client.ip || "?"} · ${client.city ? `${client.city}, ` : ""}${client.country || "?"} · ${client.device}`,
      `רשת: ${network.org || "לא ידוע"}${network.asn ? ` (${network.asn})` : ""}`,
      countForMeta ? "📊 נספר בפיקסל של מטא" : "🚫 לא נספר בפיקסל (לא הגיע ממודעת מטא, או חשוד)",
    ].join("\n");
    deliveries.push(
      fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: TELEGRAM_CHAT_ID,
          text,
          reply_markup: {
            inline_keyboard: [
              [{ text: "💬 שליחת וואטסאפ", url: `https://wa.me/${international}?text=${encodeURIComponent(greeting)}` }],
              ...statusRows(`w:${lead.id}`),
            ],
          },
        }),
      }),
    );
  }

  if (deliveries.length === 0) {
    console.error("Lead received but no destination is configured");
    return response.status(503).json({ error: "ההרשמה אינה זמינה כרגע, נסו שוב מאוחר יותר" });
  }

  const results = await Promise.allSettled(deliveries);
  const delivered = results.some((result) => result.status === "fulfilled" && result.value.ok);
  if (!delivered) {
    console.error("Lead delivery failed for every destination");
    return response.status(502).json({ error: "שגיאה בשליחה, נסו שוב" });
  }

  // The lead reached a destination, so count it as a conversion server-side too.
  const eventId = clean(body.eventId, 80);
  if (countForMeta && /^[\w-]{6,80}$/.test(eventId)) {
    await sendMetaEvent(request, {
      name: "Lead",
      eventId,
      sourceUrl: `https://${String(request.headers.host ?? "")}/`,
      phone: lead.phone,
      firstName: lead.name.split(/\s+/)[0],
    });
  }

  return response.status(200).json({ ok: true, count: countForMeta });
}
