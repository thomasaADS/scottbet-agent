// Server-side events for the Meta Conversions API. The access token lives only
// in the META_CAPI_TOKEN environment variable and never reaches the browser.
import { createHash } from "node:crypto";

const sha256 = (value) => createHash("sha256").update(value).digest("hex");

/** Israeli mobile numbers to E.164 digits without "+", as Meta expects. */
export function normalizePhone(phone) {
  const digits = String(phone ?? "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("972")) return digits;
  if (digits.startsWith("0")) return `972${digits.slice(1)}`;
  return digits;
}

export function cookie(request, name) {
  const match = String(request.headers.cookie ?? "").match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
  return match ? decodeURIComponent(match[1]) : undefined;
}

function clientIp(request) {
  return String(request.headers["x-real-ip"] || String(request.headers["x-forwarded-for"] ?? "").split(",")[0]).trim() || undefined;
}

/** Click and browser identifiers of the visitor making this request. */
export function visitorContext(request, { search = "", url = "" } = {}) {
  let fbc = cookie(request, "_fbc");
  const fbclid = new URLSearchParams(search).get("fbclid");
  if (!fbc && fbclid) fbc = `fb.1.${Date.now()}.${fbclid}`;
  return {
    fbc,
    fbp: cookie(request, "_fbp"),
    ip: clientIp(request),
    ua: request.headers["user-agent"],
    url,
  };
}

function userData({ fbc, fbp, ip, ua, phone, firstName }) {
  const data = { country: [sha256("il")] };
  if (ip) data.client_ip_address = ip;
  if (ua) data.client_user_agent = ua;
  if (fbp) data.fbp = fbp;
  if (fbc) data.fbc = fbc;
  const normalized = normalizePhone(phone);
  if (normalized) data.ph = [sha256(normalized)];
  if (firstName) data.fn = [sha256(String(firstName).trim().toLowerCase())];
  return data;
}

async function post(body, label) {
  const token = process.env.META_CAPI_TOKEN;
  const pixelId = process.env.META_PIXEL_ID;
  if (!token || !pixelId) return false;
  try {
    const response = await fetch(`https://graph.facebook.com/v21.0/${pixelId}/events?access_token=${encodeURIComponent(token)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) console.error("Meta event rejected", label, response.status, (await response.text()).slice(0, 300));
    return response.ok;
  } catch (error) {
    console.error("Meta event failed", label, error instanceof Error ? error.message : error);
    return false;
  }
}

/**
 * A website event. `visitor` is the context captured at sign-up (or the current
 * request). Resolves to true when Meta accepted it. Never throws.
 */
export function sendWebsiteEvent({ name, eventId, visitor, phone, firstName, customData }) {
  const event = {
    event_name: name,
    event_time: Math.floor(Date.now() / 1000),
    event_id: eventId,
    action_source: "website",
    event_source_url: visitor.url || undefined,
    user_data: userData({ ...visitor, phone, firstName }),
  };
  if (customData) event.custom_data = customData;
  return post(JSON.stringify({ data: [event] }), name);
}

/** Backwards-compatible wrapper for events built from the current request. */
export function sendMetaEvent(request, { name, eventId, sourceUrl, phone, firstName }) {
  return sendWebsiteEvent({ name, eventId, visitor: visitorContext(request, { url: sourceUrl }), phone, firstName });
}

/**
 * A lead-ads CRM event ("Conversion Leads"), matched by the Meta lead id from
 * the lead form. The id is written into the JSON as a raw integer because it
 * can exceed JavaScript's safe integer range.
 */
export function sendLeadAdEvent({ name, eventId, leadId, phone, customData = {} }) {
  if (!/^\d{6,20}$/.test(String(leadId || ""))) return Promise.resolve(false);
  const event = {
    event_name: name,
    event_time: Math.floor(Date.now() / 1000),
    event_id: eventId,
    action_source: "system_generated",
    user_data: { lead_id: "__LEAD_ID__", ...(normalizePhone(phone) ? { ph: [sha256(normalizePhone(phone))] } : {}) },
    custom_data: { event_source: "crm", lead_event_source: "ScottBet Telegram", ...customData },
  };
  const body = JSON.stringify({ data: [event] }).replace('"__LEAD_ID__"', String(leadId));
  return post(body, `${name} (lead ad)`);
}
