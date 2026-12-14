// Telegram Bot API calls with retries: network errors, 5xx and 429 are retried.
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function tg(method, body, attempts = 3) {
  let last = { ok: false, description: "not sent" };
  for (let i = 0; i < attempts; i++) {
    try {
      const response = await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/${method}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(8000),
      });
      last = await response.json().catch(() => ({ ok: false, description: `HTTP ${response.status}` }));
      if (last.ok) return last;
      // Retry only on rate limits and server errors; a 400 will not fix itself.
      if (response.status === 429) await wait(Math.min(5, Number(last.parameters?.retry_after || 1)) * 1000);
      else if (response.status >= 500) await wait(400 * (i + 1));
      else return last;
    } catch (error) {
      last = { ok: false, description: error instanceof Error ? error.message : String(error) };
      await wait(400 * (i + 1));
    }
  }
  return last;
}

/** Keeps work running after the HTTP response is sent (Vercel), or awaits it elsewhere. */
export function later(promise) {
  const context = globalThis[Symbol.for("@vercel/request-context")]?.get?.();
  if (context?.waitUntil) context.waitUntil(promise);
  else return promise;
}
