/**
 * The Ughly Duck: whitelist entries → Google Sheet.
 *
 * Setup (once):
 * 1. Create a Google Sheet. Extensions → Apps Script. Replace the code with this file. Save.
 * 2. Deploy → New deployment → type "Web app".
 *    Execute as: Me. Who has access: Anyone. Deploy, allow access, copy the Web app URL (ends in /exec).
 * 3. Vercel → Settings → Environment Variables: VITE_WL_ENDPOINT = that URL → Redeploy.
 * After changing this code: Deploy → Manage deployments → ✏️ → Version: New version → Deploy (the URL stays).
 *
 * The site sends entries as a GET with a `callback` (JSONP), which mobile browsers don't block.
 * Each entry adds a row to the "Entries" tab: time, wallet, reply link, ticked tasks.
 * One row per wallet: sending the same wallet again doesn't add a second row.
 * Opening the URL in a browser with no parameters shows {"ok":true,"status":"ready"}.
 */

const SHEET = "Entries";
const TASK_IDS = ["follow", "repost", "tag", "telegram", "wallet"];

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (!p.wallet && !p.reply) return reply_(p.callback, { ok: true, status: "ready" });
  return reply_(p.callback, save_(p.wallet, p.reply, String(p.tasks || "").split(",")));
}

function doPost(e) {
  let d = {};
  try {
    d = JSON.parse((e && e.postData && e.postData.contents) || "{}");
  } catch (err) {
    return reply_("", { ok: false, error: "bad json" });
  }
  return reply_("", save_(d.wallet, d.reply, Array.isArray(d.tasks) ? d.tasks : String(d.tasks || "").split(",")));
}

function save_(walletIn, replyIn, tasksIn) {
  const wallet = String(walletIn || "").trim();
  const reply = String(replyIn || "").trim();
  if (!/^0x[0-9a-fA-F]{40}$/.test(wallet)) return { ok: false, error: "bad wallet" };
  if (!/^https:\/\/(www\.)?(x|twitter)\.com\/[A-Za-z0-9_]{1,15}\/status\/\d{5,25}(\?.*)?$/.test(reply) || reply.length > 300) {
    return { ok: false, error: "bad reply link" };
  }
  const tasks = tasksIn.map((t) => String(t).trim()).filter((t) => TASK_IDS.indexOf(t) !== -1);

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sh = ss.getSheetByName(SHEET) || ss.insertSheet(SHEET);
    if (sh.getLastRow() === 0) sh.appendRow(["Time", "Wallet", "Reply link", "Tasks"]);

    const rows = sh.getLastRow() - 1;
    const wallets = rows > 0 ? sh.getRange(2, 2, rows, 1).getValues().map((r) => String(r[0]).toLowerCase()) : [];
    if (wallets.indexOf(wallet.toLowerCase()) !== -1) return { ok: true, duplicate: true };

    // Values are validated above, so none can start with "=" and run as a formula.
    sh.appendRow([new Date(), wallet, reply, tasks.join(", ")]);
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function reply_(callback, obj) {
  const json = JSON.stringify(obj);
  // Only a plain function name is accepted, so the callback can't inject script.
  if (callback && /^[A-Za-z_$][\w$]{0,63}$/.test(callback)) {
    return ContentService.createTextOutput(callback + "(" + json + ");").setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(json).setMimeType(ContentService.MimeType.JSON);
}
