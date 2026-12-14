// Seals small JSON payloads so they can travel inside a Telegram message
// (as a hidden link) without a database. AES-256-GCM, key derived from
// LEAD_FORM_SECRET. Nobody without the secret can read or alter them.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { deflateRawSync, inflateRawSync } from "node:zlib";

const key = () => createHash("sha256").update(`lead-vault|${process.env.LEAD_FORM_SECRET || process.env.TELEGRAM_BOT_TOKEN || ""}`).digest();

export function seal(value) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([cipher.update(deflateRawSync(Buffer.from(JSON.stringify(value)))), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64url");
}

/** Returns the sealed value, or null if it is missing, altered or not ours. */
export function unseal(text) {
  try {
    const raw = Buffer.from(String(text || ""), "base64url");
    if (raw.length < 29) return null;
    const decipher = createDecipheriv("aes-256-gcm", key(), raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    const data = Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]);
    return JSON.parse(inflateRawSync(data).toString("utf8"));
  } catch {
    return null;
  }
}

/** Finds a sealed payload carried by a text_link entity whose URL contains `#<tag>=`. */
export function findSealed(entities, tag) {
  for (const entity of entities || []) {
    if (entity.type !== "text_link") continue;
    const marker = `#${tag}=`;
    const at = String(entity.url || "").indexOf(marker);
    if (at >= 0) return unseal(entity.url.slice(at + marker.length));
  }
  return null;
}
