// Status buttons shown under every lead in Telegram. The bot updates the
// message when someone on the team presses one (see api/telegram.js).

export const STATUSES = {
  answered: "✅ ענה",
  noanswer: "📵 לא ענה",
  callback: "🔁 לחזור אליו",
  irrelevant: "🚫 לא רלוונטי",
};

export function statusRows() {
  return [
    [
      { text: STATUSES.answered, callback_data: "st:answered" },
      { text: STATUSES.noanswer, callback_data: "st:noanswer" },
    ],
    [
      { text: STATUSES.callback, callback_data: "st:callback" },
      { text: STATUSES.irrelevant, callback_data: "st:irrelevant" },
    ],
  ];
}
