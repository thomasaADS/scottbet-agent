// Status buttons shown under every lead in Telegram. The bot updates the
// message when someone on the team presses one (see api/telegram.js).

export const STATUSES = {
  answered: "✅ ענה",
  noanswer: "📵 לא ענה",
  callback: "🔁 לחזור אליו",
  irrelevant: "🚫 לא רלוונטי",
};

/**
 * @param {string} [ref] where the lead is stored, e.g. "w:<lead id>" for website
 *   leads or "fb:<row>" for Facebook-form rows, so the sheet can be updated too.
 */
export function statusRows(ref = "") {
  const data = (key) => (ref ? `st:${key}:${ref}` : `st:${key}`);
  return [
    [
      { text: STATUSES.answered, callback_data: data("answered") },
      { text: STATUSES.noanswer, callback_data: data("noanswer") },
    ],
    [
      { text: STATUSES.callback, callback_data: data("callback") },
      { text: STATUSES.irrelevant, callback_data: data("irrelevant") },
    ],
  ];
}
