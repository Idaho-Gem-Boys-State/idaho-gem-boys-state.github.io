/**
 * GEM BOYS STATE: BIRTH CERTIFICATE CHECK
 * =======================================
 * Families upload -> you look -> you pick a decision -> the file is permanently
 * deleted. Only the result is kept, on its own "Birth Certificates" tab. Other
 * tabs are only read.
 *
 * This file sits beside Code.gs in the same Apps Script project. Every function
 * here starts with "bc", so the two files never share a name.
 *
 * SETUP: follow SETUP.md, step 10. In short, signed in as the account that owns
 * both the application Sheet and the Form:
 *   1. Make the Google Form.
 *   2. Add the "Drive API" service, version v3.
 *   3. In Project Settings > Script Properties, save BC_FORM_ID and BC_FORM_LINK.
 *   4. Run bcSetup once and approve the permissions.
 *
 * KEEP THE FORM'S LINK AND ID PRIVATE. This code is public on GitHub, so never
 * type them into this file or site-details.yaml. Script Properties stay in the
 * Sheet's own script. Code.gs reads BC_FORM_LINK there for the approval emails.
 *
 * NEVER save, copy, log, or email a certificate or a link to one.
 */
const BC = {
  SEND_EMAILS: false,              // true = email the parent after each decision
  REMIND_DAYS: 3,                  // email the Sheet owner about files waiting this long
  DELETE_DAYS: 14,                 // delete any file still waiting after this long
  APPROVED: ['Approved', 'Sent to Post', 'Interviewed', 'Confirmed'],
  TAB: 'Birth Certificates',
  // Code.gs counts from columns A (Applicant ID) and D (Result) for the Dashboard.
  HEAD: ['Applicant ID', 'Student', 'Date of birth on application', 'Result', 'Received',
         'File to check', 'Your initials', 'Decision', 'Checked on', 'File deleted', 'Note to parent']
};
const BC_GOOD = 'Good', BC_REDO = 'Needs new copy';
/** Marks a file that should already be gone. bcDaily tries again to delete it. */
const BC_OLD = 'Old copy, being deleted: ';

function bcSetup() {
  if (typeof Drive === 'undefined') throw new Error('Add the Drive API service first (SETUP.md, step 10).');
  const formId = bcFormId_();
  if (!formId) throw new Error('Save the form\'s ID as BC_FORM_ID in Script Properties first (SETUP.md, step 10).');
  if (!bcFormLink_()) throw new Error('Save the form\'s link as BC_FORM_LINK in Script Properties first. It starts with https://forms.gle/ or https://docs.google.com/forms/ (SETUP.md, step 10).');
  const titles = FormApp.openById(formId).getItems().map(i => i.getTitle().toLowerCase());
  ['applicant id', 'last name', 'birth certificate'].forEach(t => {
    if (!titles.some(title => title.includes(t))) throw new Error('The form has no question with "' + t + '" in its title (SETUP.md, step 10).');
  });
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(BC.TAB);
  if (!sh) {
    sh = ss.insertSheet(BC.TAB, ss.getSheets().length);
    sh.getRange(1, 1, 1, BC.HEAD.length).setValues([BC.HEAD]).setFontWeight('bold');
    sh.setFrozenRows(1);
    sh.getRange('H2:H').setDataValidation(SpreadsheetApp.newDataValidation()
      .requireValueInList([BC_GOOD, BC_REDO], true).setAllowInvalid(false).build());
  }
  ScriptApp.getProjectTriggers()
    .filter(t => ['bcOnForm', 'bcOnEdit', 'bcDaily'].includes(t.getHandlerFunction()))
    .forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('bcOnForm').forForm(formId).onFormSubmit().create();
  ScriptApp.newTrigger('bcOnEdit').forSpreadsheet(ss).onEdit().create();
  ScriptApp.newTrigger('bcDaily').timeBased().everyDays(1).atHour(7).create();
  bcLocked_(bcAddApproved_);
  ss.toast('Birth certificate checking is ready.', 'Gem Boys State', 8);
}

/** A family submitted the form. */
function bcOnForm(e) {
  bcLocked_(() => {
    let id = '', last = '', files = [];
    e.response.getItemResponses().forEach(r => {
      const t = r.getItem().getTitle().toLowerCase();
      if (t.includes('applicant id')) id = String(r.getResponse()).trim().toUpperCase();
      else if (t.includes('last name')) last = String(r.getResponse()).trim();
      else if (t.includes('birth certificate')) files = [].concat(r.getResponse() || []);
    });
    const sh = bcTab_(), app = bcApplicants_()[id];
    // A name with no English letters can't be compared, so a person decides.
    const match = Boolean(app && bcPlain_(last) && bcPlain_(app.last) === bcPlain_(last));
    let row = match ? bcRow_(sh, id) : 0;
    if (row && bcGet_(sh, row, 'Result') === 'Verified') {        // already done: keep nothing
      const old = bcFiles_(sh, row).old, gone = bcDelete_(files);
      if (gone.left.length) {
        bcSet_(sh, row, { 'File to check': bcList_([], old.concat(gone.left)) });
        bcAlert_('An extra upload for ' + id + ' could not be deleted, so it will be tried again every morning: ' + gone.why);
      }
    } else {
      let gone = { left: [], why: '' };
      if (row) {                                                 // replace an earlier upload
        const had = bcFiles_(sh, row);
        gone = bcDelete_(had.now.concat(had.old));
      } else {
        row = bcAppend_(sh, match ? id : 'NO MATCH: ' + id,
          match ? app.first + ' ' + app.last : last, match ? app.dob : '');
      }
      bcSet_(sh, row, { 'File to check': bcList_(files, gone.left),
        'Result': match ? 'Ready to check' : 'ID and name don\'t match', 'Received': new Date(),
        'Your initials': '', 'Decision': '', 'Checked on': '', 'File deleted': '', 'Note to parent': '' });
      if (gone.left.length) bcAlert_('An earlier upload for ' + id + ' could not be deleted, so it will be tried again every morning: ' + gone.why);
    }
    try { FormApp.openById(bcFormId_()).deleteResponse(e.response.getId()); }
    catch (err) { bcAlert_('Could not clear a form response: ' + err.message); }
  });
}

/** You picked a decision. */
function bcOnEdit(e) {
  const sh = e.range.getSheet();
  if (sh.getName() !== BC.TAB || e.range.getRow() < 2) return;
  if (e.range.getColumn() !== bcCol_('Decision') || e.range.getNumRows() > 1 || e.range.getNumColumns() > 1) return;
  bcLocked_(() => {
    bcTab_();                                                    // stops if the columns were moved
    const row = e.range.getRow(), pick = e.range.getValue();
    if (![BC_GOOD, BC_REDO].includes(pick)) return;
    const stop = msg => { e.range.setValue(''); SpreadsheetApp.getActive().toast(msg, 'Not saved', 8); };
    const files = bcFiles_(sh, row);
    if (!files.now.length) return stop('There is no file waiting on this row.');
    if (!String(bcGet_(sh, row, 'Your initials')).trim()) return stop('Type your initials first.');
    const id = String(bcGet_(sh, row, 'Applicant ID'));
    if (pick === BC_GOOD && id.startsWith('NO MATCH')) return stop('This upload does not match an applicant.');
    const gone = bcDelete_(files.now.concat(files.old));
    if (gone.left.length) {
      bcSet_(sh, row, { 'Result': 'DELETE FAILED, try again', 'Decision': '' });
      return bcAlert_('The file for ' + id + ' was not deleted: ' + gone.why);
    }
    bcSet_(sh, row, { 'Result': pick === BC_GOOD ? 'Verified' : BC_REDO,
      'Checked on': new Date(), 'File to check': '', 'File deleted': new Date() });
    bcTell_(id, pick, bcGet_(sh, row, 'Note to parent'));
  });
}

/** Every morning: add newly approved students, remind you, and clear old files. */
function bcDaily() {
  bcLocked_(() => {
    bcAddApproved_();
    const sh = bcTab_(); let waiting = 0;
    for (let row = 2; row <= sh.getLastRow(); row++) {
      const files = bcFiles_(sh, row);
      if (files.old.length) {                                    // files that wouldn't delete before
        const gone = bcDelete_(files.old);
        files.old = gone.left;
        bcSet_(sh, row, { 'File to check': bcList_(files.now, files.old) });
        if (gone.left.length) bcAlert_('An old file on row ' + row + ' was not deleted: ' + gone.why);
      }
      const got = bcGet_(sh, row, 'Received');
      if (!files.now.length || !(got instanceof Date)) continue;
      const days = (Date.now() - got.getTime()) / 864e5;
      if (days >= BC.DELETE_DAYS) {
        const gone = bcDelete_(files.now);
        if (gone.left.length) bcAlert_('An old file on row ' + row + ' was not deleted: ' + gone.why);
        else bcSet_(sh, row, { 'Result': 'Expired, ask again', 'File to check': bcList_([], files.old), 'File deleted': new Date() });
      } else if (days >= BC.REMIND_DAYS) waiting++;
    }
    if (waiting) bcAlert_(waiting + ' birth certificate(s) have been waiting ' + BC.REMIND_DAYS + '+ days.');
  });
}

// ---------- helpers ----------
function bcAddApproved_() {
  const sh = bcTab_(), apps = bcApplicants_(), have = bcRowIds_(sh);
  Object.keys(apps).forEach(id => {
    if (BC.APPROVED.includes(apps[id].status) && !have.includes(id)) {
      const row = bcAppend_(sh, id, apps[id].first + ' ' + apps[id].last, apps[id].dob);
      bcSet_(sh, row, { 'Result': 'Not received' });
    }
  });
}
/** Reads Applications. Columns are found by Code.gs's hidden labels, so staff can still move or rename them. */
function bcApplicants_() {
  const sh = requireTab_(TAB.applications), map = columnMap_(sh);
  const v = sh.getDataRange().getDisplayValues();
  const c = (key, title) => { const i = map[key] ? map[key] - 1 : v[0].indexOf(title);
    if (i < 0) throw new Error('Applications has no "' + title + '" column.'); return i; };
  const k = { id: c('applicant_id', 'Applicant ID'), s: c('status', 'Status'), f: c('first_name', 'First name'),
    l: c('last_name', 'Last name'), d: c('birth_date', 'Date of birth'), p: c('parent_email', 'Parent email') };
  const out = {};
  v.slice(1).forEach(r => { const id = r[k.id].trim().toUpperCase();
    if (id) out[id] = { status: r[k.s].trim(), first: r[k.f], last: r[k.l], dob: r[k.d].split(' ')[0], parent: r[k.p].trim() }; });
  return out;
}
/** Permanently deletes files (skips the trash). Returns the ones still there, and why. */
function bcDelete_(ids) {
  const left = [], why = [];
  ids.forEach(id => { try { Drive.Files.remove(id); }
    catch (err) { if (!/not found/i.test(err.message)) { left.push(id); why.push(err.message.split(id).join('(file)')); } } });
  return { left: left, why: why.join('; ') };
}
function bcTell_(id, pick, note) {
  const app = bcApplicants_()[id];
  if (!BC.SEND_EMAILS || !app || !app.parent) return;
  const good = pick === BC_GOOD, link = bcFormLink_();
  MailApp.sendEmail(app.parent, 'Gem Boys State: ' + (good ? 'birth certificate verified' : 'please send a new copy'),
    'Hello,\n\n' + (good
      ? 'We checked ' + app.first + '\'s birth certificate and everything looks good. We have permanently deleted the copy you sent.'
      : 'Thank you for sending ' + app.first + '\'s birth certificate. We couldn\'t accept this copy' +
        (note ? ': ' + note : '.') +
        (link ? '\n\nPlease upload a new one here: ' + link + '\nApplicant ID: ' + id : '\n\nPlease reply to this email to ask how to send a new one.') +
        '\n\nWe have permanently deleted the first copy.') +
    '\n\nThank you,\nIdaho Gem Boys State');
}
/** Emails the Sheet's owner. A failed alert never stops the work itself. */
function bcAlert_(msg) {
  try { MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'Boys State birth certificates', msg); }
  catch (err) { console.error('A birth certificate alert could not be sent: ' + err.message); }
}
function bcLocked_(fn) { const l = LockService.getScriptLock(); l.waitLock(30000); try { return fn(); } finally { SpreadsheetApp.flush(); l.releaseLock(); } }
function bcProperty_(name) { return String(PropertiesService.getScriptProperties().getProperty(name) || '').trim(); }
/** The form's ID. The form's whole edit address works too. */
function bcFormId_() {
  const saved = bcProperty_('BC_FORM_ID');
  const inAddress = saved.match(/\/d\/(?!e\/)([\w-]+)/);
  return inAddress ? inAddress[1] : /^[\w-]+$/.test(saved) ? saved : '';
}
function bcFormLink_() {
  const link = bcProperty_('BC_FORM_LINK');
  return /^https:\/\/(forms\.gle|docs\.google\.com\/forms)\/\S+$/.test(link) ? link : '';
}
/** The tab, as long as its columns are where this script expects them. */
function bcTab_() {
  const s = SpreadsheetApp.getActive().getSheetByName(BC.TAB);
  if (!s) throw new Error('Run bcSetup first.');
  if (s.getRange(1, 1, 1, BC.HEAD.length).getValues()[0].join('|') !== BC.HEAD.join('|')) {
    throw new Error('The columns on the "' + BC.TAB + '" tab were moved or renamed. Put them back in this order: ' + BC.HEAD.join(', '));
  }
  return s;
}
function bcCol_(n) { return BC.HEAD.indexOf(n) + 1; }
function bcGet_(sh, row, n) { return sh.getRange(row, bcCol_(n)).getValue(); }
function bcSet_(sh, row, o) { Object.keys(o).forEach(n => sh.getRange(row, bcCol_(n)).setValue(o[n])); }
function bcAppend_(sh, id, name, dob) {
  const row = sh.getLastRow() + 1;
  const safe = s => /^[=+\-@]/.test(s) ? "'" + s : s;       // never let typed text run as a formula
  if (row > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), 100);
  sh.getRange(row, 3).setNumberFormat('@');
  bcSet_(sh, row, { 'Applicant ID': safe(id), 'Student': safe(name), 'Date of birth on application': dob });
  return row;
}
/** Every Applicant ID on the tab, read all at once. The first is row 2. */
function bcRowIds_(sh) {
  const last = sh.getLastRow();
  return last < 2 ? [] : sh.getRange(2, bcCol_('Applicant ID'), last - 1, 1).getValues().map(r => String(r[0]).trim().toUpperCase());
}
function bcRow_(sh, id) { const i = bcRowIds_(sh).indexOf(id); return i < 0 ? 0 : i + 2; }
function bcUrl_(id) { return 'https://drive.google.com/file/d/' + id + '/view'; }
function bcList_(now, old) { return now.map(bcUrl_).concat(old.map(id => BC_OLD + bcUrl_(id))).join('\n'); }
/** The files named on a row: the ones to look at now, and old ones that wouldn't delete. */
function bcFiles_(sh, row) {
  const files = { now: [], old: [] };
  String(bcGet_(sh, row, 'File to check')).split('\n').forEach(line => {
    const m = line.match(/\/d\/([\w-]+)/);
    if (m) files[line.startsWith(BC_OLD) ? 'old' : 'now'].push(m[1]);
  });
  return files;
}
function bcPlain_(s) { return String(s).normalize('NFD').replace(/[^A-Za-z]/g, '').toLowerCase(); }
