// Turns campaign parameters and the referring site into a readable lead source.

const AI_CHATS = [
  ["chatgpt.com", "ChatGPT"],
  ["chat.openai.com", "ChatGPT"],
  ["openai.com", "ChatGPT"],
  ["perplexity.ai", "Perplexity"],
  ["claude.ai", "Claude"],
  ["gemini.google.com", "Gemini"],
  ["copilot.microsoft.com", "Copilot"],
  ["you.com", "You.com"],
  ["deepseek.com", "DeepSeek"],
];

const SOCIAL = [
  ["facebook.com", "פייסבוק"],
  ["fb.com", "פייסבוק"],
  ["instagram.com", "אינסטגרם"],
  ["tiktok.com", "טיקטוק"],
  ["t.me", "טלגרם"],
  ["telegram.org", "טלגרם"],
  ["twitter.com", "X (טוויטר)"],
  ["x.com", "X (טוויטר)"],
  ["t.co", "X (טוויטר)"],
  ["youtube.com", "יוטיוב"],
  ["whatsapp.com", "וואטסאפ"],
  ["wa.me", "וואטסאפ"],
];

const SEARCH = [
  ["google.", "גוגל"],
  ["bing.com", "Bing"],
  ["duckduckgo.com", "DuckDuckGo"],
  ["yahoo.com", "Yahoo"],
  ["yandex.", "Yandex"],
];

const match = (host, list) => list.find(([needle]) => host === needle || host.endsWith(`.${needle}`) || host.includes(needle));

/**
 * @param {string} search  query string of the first page viewed
 * @param {string} referrer  hostname of the referring site
 * @returns {{ icon: string, label: string }}
 */
export function describeSource(search, referrer) {
  const params = new URLSearchParams(search || "");
  const utmSource = (params.get("utm_source") || "").toLowerCase();
  const utmMedium = (params.get("utm_medium") || "").toLowerCase();
  const host = (referrer || "").toLowerCase().replace(/^www\./, "");

  // AI assistants: ChatGPT and others tag their links with utm_source.
  const aiByUtm = utmSource && match(utmSource, AI_CHATS);
  const aiByReferrer = host && match(host, AI_CHATS);
  if (aiByUtm || aiByReferrer) return { icon: "🤖", label: `צ'אט AI (${(aiByUtm || aiByReferrer)[1]})` };

  if (params.get("gclid") || params.get("gbraid") || params.get("wbraid")) return { icon: "🔎", label: "גוגל ממומן (Google Ads)" };
  if (params.get("fbclid") || /^(facebook|fb|instagram|ig|meta|an|msg|threads)$/.test(utmSource)) {
    const paid = /cpc|paid|ads?/.test(utmMedium) || Boolean(params.get("utm_campaign"));
    const networks = { fb: "פייסבוק", facebook: "פייסבוק", ig: "אינסטגרם", instagram: "אינסטגרם", an: "Audience Network", msg: "מסנג'ר", threads: "Threads" };
    const network = networks[utmSource] || "פייסבוק / אינסטגרם";
    return { icon: "📣", label: `${network} ${paid ? "ממומן" : ""}`.trim() };
  }
  if (params.get("ttclid") || utmSource === "tiktok") return { icon: "📣", label: "טיקטוק ממומן" };
  if (utmSource === "google") return { icon: "🔎", label: /cpc|paid|ads?/.test(utmMedium) ? "גוגל ממומן (Google Ads)" : "גוגל" };
  if (utmSource) return { icon: "🏷️", label: `קמפיין (${utmSource})` };

  const search_ = host && match(host, SEARCH);
  if (search_) return { icon: "🔎", label: `${search_[1]} אורגני (חיפוש)` };
  const social = host && match(host, SOCIAL);
  if (social) return { icon: "💬", label: `${social[1]} (קישור)` };
  if (host) return { icon: "🔗", label: `אתר מפנה (${host})` };
  return { icon: "➡️", label: "ישיר (הקלדת כתובת או קישור שמור)" };
}
