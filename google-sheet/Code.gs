var BOT = "PASTE_BOT_TOKEN_HERE"; // from @BotFather; never commit the real token
var CHAT = "-5311276607";
var FB_SHEET = "גיליון1";
var WEB_SHEET = "לידים מהאתר";
var WEB_HEADERS = ["תאריך ושעה", "שם", "טלפון", "הגיע מ", "קמפיין", "קהל", "מודעה", "עמוד", "חשוד", "נספר בפיקסל", "עיר", "מכשיר", "IP", "רשת", "סטטוס", "סומן ע\"י", "זמן סימון", "מזהה"];

function statusButtons(ref) {
  return [
    [{ text: "✅ ענה", callback_data: "st:answered:" + ref }, { text: "📵 לא ענה", callback_data: "st:noanswer:" + ref }],
    [{ text: "🔁 לחזור אליו", callback_data: "st:callback:" + ref }, { text: "🚫 לא רלוונטי", callback_data: "st:irrelevant:" + ref }],
    [{ text: "💰 הפקיד", callback_data: "st:dep:" + ref }]
  ];
}

function telegram(text, ref) {
  var payload = { chat_id: CHAT, text: text };
  var phone = text.match(/טלפון: ([+\d]+)/);
  var name = text.match(/שם: (.+)/);
  if (phone) {
    var digits = phone[1].replace(/\D/g, "");
    if (digits.indexOf("0") === 0) digits = "972" + digits.slice(1);
    var first = name ? name[1].split(" ")[0] : "";
    var greeting = "היי " + first + ", כאן scottbet 👋 קיבלנו את הפרטים שהשארת.";
    var rows = [[{ text: "💬 שליחת וואטסאפ", url: "https://wa.me/" + digits + "?text=" + encodeURIComponent(greeting) }]];
    if (ref) rows = rows.concat(statusButtons(ref));
    payload.reply_markup = { inline_keyboard: rows };
  }
  var response = UrlFetchApp.fetch("https://api.telegram.org/bot" + BOT + "/sendMessage", {
    method: "post",
    contentType: "application/json",
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  });
  return response.getResponseCode() === 200;
}

// Finds a column by its header, adding it at the end if it is missing.
function column(sheet, header) {
  var lastCol = Math.max(sheet.getLastColumn(), 1);
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var index = headers.indexOf(header);
  if (index >= 0) return index + 1;
  sheet.getRange(1, lastCol + 1).setValue(header);
  return lastCol + 1;
}

function setStatus(sheet, row, data) {
  sheet.getRange(row, column(sheet, "סטטוס")).setValue(data.status);
  sheet.getRange(row, column(sheet, "סומן ע\"י")).setValue(data.by);
  sheet.getRange(row, column(sheet, "זמן סימון")).setValue(data.at);
}

function doPost(e) {
  var data = JSON.parse(e.postData.contents);
  var book = SpreadsheetApp.getActiveSpreadsheet();

  // A status button was pressed in Telegram.
  if (data.type === "status") {
    if (data.source === "fb") {
      setStatus(book.getSheetByName(FB_SHEET), Number(data.ref), data);
    } else if (data.source === "w") {
      var web = book.getSheetByName(WEB_SHEET);
      if (web) {
        var ids = web.getRange(1, column(web, "מזהה"), web.getLastRow(), 1).getValues();
        for (var i = ids.length - 1; i >= 1; i--) {
          if (String(ids[i][0]) === String(data.ref)) { setStatus(web, i + 1, data); break; }
        }
      }
    }
    return ContentService.createTextOutput("ok");
  }

  // A new lead from the website.
  var sheet = book.getSheetByName(WEB_SHEET) || book.insertSheet(WEB_SHEET);
  if (sheet.getLastRow() === 0) sheet.appendRow(WEB_HEADERS);
  var time = Utilities.formatDate(new Date(), "Asia/Jerusalem", "dd/MM/yyyy HH:mm");
  sheet.appendRow([
    time,
    data.name,
    "'" + data.phone,
    data.sourceLabel || "",
    data.campaign || "ישיר",
    data.adset || "",
    data.ad || "",
    data.placement === "register" ? "עמוד הרשמה" : "דף הבית",
    data.warnings ? "⚠️ " + data.warnings : "",
    data.countedInPixel ? "כן" : "לא",
    data.city || "",
    data.device || "",
    data.ip || "",
    data.network || "",
    "", "", "",
    data.id || ""
  ]);
  return ContentService.createTextOutput("ok");
}

// New rows from the Facebook lead form are sent to Telegram, with status buttons.
function sendNewFacebookLeads() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(FB_SHEET);
  var props = PropertiesService.getScriptProperties();
  var done = Number(props.getProperty("lastRow") || 1);
  var last = sheet.getLastRow();
  if (last <= done) return;
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var rows = sheet.getRange(done + 1, 1, last - done, headers.length).getValues();
  for (var i = 0; i < rows.length; i++) {
    var lead = {};
    for (var j = 0; j < headers.length; j++) lead[headers[j]] = rows[i][j];
    var row = done + i + 1;
    var platform = lead["platform"] === "ig" ? "אינסטגרם" : lead["platform"] === "fb" ? "פייסבוק" : lead["platform"];
    var sent = telegram([
      "🔵 ליד חדש מטופס פייסבוק",
      "שם: " + lead["שם_מלא"],
      "טלפון: " + String(lead["מספר_טלפון"]).replace("p:", ""),
      "אימייל: " + lead['דוא"ל'],
      "פלטפורמה: " + platform,
      "קמפיין: " + lead["campaign_name"],
      "מודעה: " + lead["ad_name"]
    ].join("\n"), "fb:" + row + ":" + String(lead["id"]).replace(/\D/g, ""));
    if (!sent) return;
    props.setProperty("lastRow", String(row));
  }
}

// Run once only, the first time. Running it again makes every lead arrive twice.
function setup() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(FB_SHEET);
  PropertiesService.getScriptProperties().setProperty("lastRow", String(sheet.getLastRow()));
  ScriptApp.newTrigger("sendNewFacebookLeads").timeBased().everyMinutes(1).create();
  telegram("✅ החיבור בין הגיליון לטלגרם פעיל");
}
