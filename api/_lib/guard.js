// Spam protection for the lead form. Nothing here needs a database:
//  - a signed form token proves the visitor loaded the page and waited a few seconds
//  - a hidden "honeypot" field catches bots that fill every input
//  - repeat checks remember recent IPs and phones on the warm server instance
import { createHmac, timingSafeEqual } from "node:crypto";

const MIN_FILL_MS = 3000; // humans take longer than this to fill the form
const MAX_TOKEN_AGE_MS = 6 * 60 * 60 * 1000;
const REPEAT_WINDOW_MS = 24 * 60 * 60 * 1000;

const secret = () => process.env.LEAD_FORM_SECRET || process.env.TELEGRAM_BOT_TOKEN || "scottbet";

const sign = (value) => createHmac("sha256", secret()).update(value).digest("hex").slice(0, 32);

export function issueToken() {
  const issued = String(Date.now());
  return `${issued}.${sign(issued)}`;
}

/** @returns {"ok" | "missing" | "invalid" | "too_fast" | "expired"} */
export function checkToken(token) {
  const [issued, mac] = String(token ?? "").split(".");
  if (!issued || !mac) return "missing";
  const expected = sign(issued);
  if (mac.length !== expected.length || !timingSafeEqual(Buffer.from(mac), Buffer.from(expected))) return "invalid";
  const age = Date.now() - Number(issued);
  if (!Number.isFinite(age) || age < 0) return "invalid";
  if (age < MIN_FILL_MS) return "too_fast";
  if (age > MAX_TOKEN_AGE_MS) return "expired";
  return "ok";
}

export function clientInfo(request) {
  const headers = request.headers;
  const ip = String(headers["x-real-ip"] || String(headers["x-forwarded-for"] || "").split(",")[0] || "").trim();
  const country = String(headers["x-vercel-ip-country"] || "").toUpperCase();
  let city = "";
  try {
    city = decodeURIComponent(String(headers["x-vercel-ip-city"] || ""));
  } catch {
    city = "";
  }
  const agent = String(headers["user-agent"] || "");
  const device = /iphone|ipad/i.test(agent) ? "iPhone" : /android/i.test(agent) ? "Android" : /windows/i.test(agent) ? "Windows" : /mac os/i.test(agent) ? "Mac" : "אחר";
  return { ip, country, city, device };
}

// Recent successful submissions seen by this server instance (one region, so
// a warm instance sees most traffic). Recorded only after delivery succeeded,
// so a failed attempt can be retried by the visitor.
const recentIps = new Map();
const recentPhones = new Map();
const DUPLICATE_PHONE_MS = 30 * 60 * 1000;

function prune(map) {
  const now = Date.now();
  for (const [key, times] of map) if (now - times[times.length - 1] > REPEAT_WINDOW_MS) map.delete(key);
}

function count(map, key) {
  const now = Date.now();
  return (map.get(key) || []).filter((at) => now - at < REPEAT_WINDOW_MS);
}

/** How this IP and phone were seen before, without recording anything. */
export function repeatCounts(ip, phone) {
  prune(recentIps);
  prune(recentPhones);
  const phoneTimes = phone ? count(recentPhones, phone) : [];
  const lastPhone = phoneTimes.length ? phoneTimes[phoneTimes.length - 1] : 0;
  return {
    sameIp: ip ? count(recentIps, ip).length : 0,
    samePhone: phoneTimes.length,
    duplicatePhone: Boolean(lastPhone) && Date.now() - lastPhone < DUPLICATE_PHONE_MS,
  };
}

/** Call after the lead was delivered. */
export function markSent(ip, phone) {
  const now = Date.now();
  if (ip) recentIps.set(ip, [...count(recentIps, ip), now]);
  if (phone) recentPhones.set(phone, [...count(recentPhones, phone), now]);
}

/**
 * Made-up mobile numbers: the seven digits after the 05X prefix are all the
 * same, a straight run (1234567 / 7654321), or use only two distinct digits.
 * @param {string} local e.g. "0521234567"
 */
export function looksMadeUp(local) {
  const tail = local.slice(3);
  if (/^(\d)\1{6}$/.test(tail)) return true;
  if ("01234567890".includes(tail) || "09876543210".includes(tail)) return true;
  if (new Set(tail).size <= 2) return true;
  return false;
}

/** Headless or remote-controlled browsers, from the user agent and the page's own report. */
export function isAutomated(request, reportedByPage) {
  const agent = String(request.headers["user-agent"] || "");
  if (reportedByPage === true) return true;
  return /HeadlessChrome|PhantomJS|Puppeteer|Playwright|Selenium|python-requests|curl\/|wget/i.test(agent) || agent.length < 20;
}

// Networks and addresses that sent fake sign-ups. Matching sign-ups are dropped silently.
// Add an IP or an AS number here (or in the BLOCKED_LEAD_SOURCES environment variable,
// comma separated) to block it.
const BLOCKED = ["178.92.67.21", "AS215294"];

// Organisation names that indicate a VPN, proxy or server rather than a home or mobile connection.
const VPN_HINTS = /\b(vpn|proxy|hosting|host|datacenter|data center|server|cloud|vps|uab|m247|datacamp|lumina|ovh|hetzner|leaseweb|digitalocean|linode|akamai|vultr|choopa|amazon|aws|google|microsoft|azure|oracle|contabo|scaleway|zenlayer|cdn77|private internet|nordvpn|expressvpn|surfshark|proton|mullvad|tefincom|packethub|clouvider|g-core|gcore|tor|stiftung|foundation)\b/i;

/** Looks up who owns the IP. Never throws; returns empty values on failure. */
export async function networkInfo(ip) {
  if (!ip) return { org: "", asn: "" };
  try {
    const response = await fetch(`https://ipinfo.io/${encodeURIComponent(ip)}/json`, { signal: AbortSignal.timeout(2000) });
    if (!response.ok) return { org: "", asn: "" };
    const data = await response.json();
    const org = String(data.org || "");
    const asn = (org.match(/^AS\d+/) || [""])[0];
    return { org: org.replace(/^AS\d+\s*/, ""), asn };
  } catch {
    return { org: "", asn: "" };
  }
}

export function isBlocked(ip, asn) {
  const extra = String(process.env.BLOCKED_LEAD_SOURCES || "").split(",").map((s) => s.trim()).filter(Boolean);
  const list = [...BLOCKED, ...extra];
  return list.includes(ip) || (asn !== "" && list.includes(asn));
}

export function looksLikeVpn(org) {
  return Boolean(org) && VPN_HINTS.test(org);
}

/** Numbers made of three or fewer runs of digits (e.g. 054-7888333): flagged, not blocked. */
export function looksOdd(local) {
  const runs = local.slice(3).match(/(\d)\1*/g) || [];
  return runs.length <= 3;
}
