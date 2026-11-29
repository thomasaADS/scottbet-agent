/**
 * First-touch attribution: remembers how the visitor arrived (campaign
 * parameters and referring site) so the lead can be labelled with its source
 * even if they browse other pages before signing up.
 */
const KEY = "scottbet:first-touch";

export interface FirstTouch {
  /** Query string of the first page viewed, e.g. "?utm_source=google&gclid=...". */
  search: string;
  /** Referring site of the first page viewed, or "" for direct visits. */
  referrer: string;
  /** Path of the first page viewed. */
  landing: string;
}

function read(): FirstTouch | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as FirstTouch) : null;
  } catch {
    return null;
  }
}

/** Call once on page load. Keeps the first value for the whole visit. */
export function rememberFirstTouch() {
  if (read()) return;
  let referrer = "";
  try {
    const host = document.referrer ? new URL(document.referrer).hostname : "";
    if (host && host !== window.location.hostname) referrer = host;
  } catch {
    referrer = "";
  }
  const touch: FirstTouch = { search: window.location.search, referrer, landing: window.location.pathname };
  try {
    sessionStorage.setItem(KEY, JSON.stringify(touch));
  } catch {
    /* storage unavailable: fall back to the current page below */
  }
}

export function firstTouch(): FirstTouch {
  return read() ?? { search: window.location.search, referrer: "", landing: window.location.pathname };
}
