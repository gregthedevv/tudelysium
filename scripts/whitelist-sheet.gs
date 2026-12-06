/**
 * The Ughly Duck: whitelist entries → Google Sheet.
 *
 * Setup (once):
 * 1. Create a Google Sheet. Extensions → Apps Script. Replace the code with this file. Save.
 * 2. Deploy → New deployment → type "Web app".
 *    Execute as: Me. Who has access: Anyone. Deploy, allow access, copy the Web app URL (ends in /exec).
 * 3. Vercel → Settings → Environment Variables: VITE_WL_ENDPOINT = that URL → Redeploy.
 *
 * Each entry adds a row to the "Entries" tab: time, wallet, reply link, ticked tasks.
 * One row per wallet: sending the same wallet again doesn't add a second row.
 * To pick 50 at random, use the =RANDARRAY / SORTBY tip in the README, or a fair draw of your choice.
 */

const SHEET = "Entries";
const TASK_IDS = ["follow", "repost", "tag", "telegram", "wallet"];

function doPost(e) {
  let d;
  try {
    d = JSON.parse((e && e.postData && e.postData.contents) || "{}");
  } catch (err) {
    return out({ ok: false, error: "bad json" });
  }

  const wallet = String(d.wallet || "").trim();
  const reply = String(d.reply || "").trim();
  if (!/^0x[0-9a-fA-F]{40}$/.test(wallet)) return out({ ok: false, error: "bad wallet" });
  if (!/^https:\/\/(www\.)?(x|twitter)\.com\/[A-Za-z0-9_]{1,15}\/status\/\d{5,25}(\?.*)?$/.test(reply) || reply.length > 300) {
    return out({ ok: false, error: "bad reply link" });
  }
  const tasks = (Array.isArray(d.tasks) ? d.tasks : []).filter((t) => TASK_IDS.indexOf(t) !== -1);

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sh = ss.getSheetByName(SHEET) || ss.insertSheet(SHEET);
    if (sh.getLastRow() === 0) sh.appendRow(["Time", "Wallet", "Reply link", "Tasks"]);

    const rows = sh.getLastRow() - 1;
    const wallets = rows > 0 ? sh.getRange(2, 2, rows, 1).getValues().map((r) => String(r[0]).toLowerCase()) : [];
    if (wallets.indexOf(wallet.toLowerCase()) !== -1) return out({ ok: true, duplicate: true });

    // Values are validated above, so none can start with "=" and run as a formula.
    sh.appendRow([new Date(), wallet, reply, tasks.join(", ")]);
    return out({ ok: true });
  } finally {
    lock.releaseLock();
  }
}

function out(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
