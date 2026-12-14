// Buttons under every lead in Telegram, and what each one means.
//
// callback_data: "st:<key>[:<source>:<a>[:<b>]]"
//   source "w"  -> website lead, a = lead id
//   source "fb" -> Facebook lead-form row, a = sheet row, b = Meta lead id

export const STATUSES = {
  answered: "✅ ענה",
  noanswer: "📵 לא ענה",
  callback: "🔁 לחזור אליו",
  irrelevant: "🚫 לא רלוונטי",
};

export const DEPOSIT_AMOUNTS = [100, 200, 500, 1000];

export const formatIls = (amount) => `₪${Number(amount).toLocaleString("en-US")}`;
export const depositLabel = (amount) => `💰 הפקיד ${formatIls(amount)}`;

const data = (key, ref) => (ref ? `st:${key}:${ref}` : `st:${key}`);

/** The WhatsApp row (or any URL buttons) from an existing keyboard, so it is kept on every edit. */
export function urlRows(markup) {
  return (markup?.inline_keyboard || []).filter((row) => row.every((button) => button.url));
}

export function mainKeyboard(ref, keep = []) {
  return {
    inline_keyboard: [
      ...keep,
      [
        { text: STATUSES.answered, callback_data: data("answered", ref) },
        { text: STATUSES.noanswer, callback_data: data("noanswer", ref) },
      ],
      [
        { text: STATUSES.callback, callback_data: data("callback", ref) },
        { text: STATUSES.irrelevant, callback_data: data("irrelevant", ref) },
      ],
      [{ text: "💰 הפקיד", callback_data: data("dep", ref) }],
    ],
  };
}

export function depositKeyboard(ref, keep = []) {
  const amount = (value) => ({ text: formatIls(value), callback_data: data(`d${value}`, ref) });
  return {
    inline_keyboard: [
      ...keep,
      [amount(100), amount(200)],
      [amount(500), amount(1000)],
      [{ text: "✏️ סכום אחר", callback_data: data("dother", ref) }],
      [{ text: "↩️ ביטול", callback_data: data("dback", ref) }],
    ],
  };
}

/** Parses callback_data into { key, ref, source, a, b }. */
export function parseData(value) {
  const [prefix, key, source, a, b] = String(value || "").split(":");
  if (prefix !== "st" || !key) return null;
  const ref = source ? [source, a, b].filter((part) => part !== undefined && part !== "").join(":") : "";
  return { key, ref, source: source || "", a: a || "", b: b || "" };
}

/** Reads a deposit amount typed by the team: "750", "1,500", "₪750", "750 ש\"ח". */
export function parseAmount(text) {
  const match = String(text || "").replace(/[,\s]/g, "").match(/\d+(?:\.\d{1,2})?/);
  if (!match) return null;
  const amount = Number(match[0]);
  return amount >= 10 && amount <= 1000000 ? amount : null;
}
