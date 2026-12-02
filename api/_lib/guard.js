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

// Recent submissions seen by this server instance.
const recentIps = new Map();
const recentPhones = new Map();

function remember(map, key) {
  const now = Date.now();
  for (const [k, at] of map) if (now - at[at.length - 1] > REPEAT_WINDOW_MS) map.delete(k);
  const list = (map.get(key) || []).filter((at) => now - at < REPEAT_WINDOW_MS);
  list.push(now);
  map.set(key, list);
  return list.length - 1; // how many earlier submissions in the window
}

export function repeatCounts(ip, phone) {
  return {
    sameIp: ip ? remember(recentIps, ip) : 0,
    samePhone: phone ? remember(recentPhones, phone) : 0,
  };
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
