/**
 * GEM BOYS STATE: WEBSITE FORMS → GOOGLE SHEET
 * =============================================
 * This script lives inside the program's Google Sheet. It:
 *   1. receives the delegate application and the program sponsor inquiry from
 *      gemboysstate.org, checks them, saves them here, and sends emails;
 *   2. builds and repairs the tabs of this Sheet ("setup"); and
 *   3. adds the "Boys State" menu.
 *
 * The QUESTIONS, deadlines, and email wording are not written here. They're in
 * site-details.yaml in the website, which publishes them at SITE_CONFIG_URL.
 * This script reads them from there, so each one is only edited in one place.
 *
 * After changing ANY code here, publish it again (SETUP.md, "After changing
 * the script"), or the website keeps using the old version.
 *
 * SAFETY, for whoever edits this next: anyone on the internet can send
 * requests to doGet and doPost. Only ever answer them with ContentService
 * (plain text or JSON), never with an HtmlService page. A page would let a
 * visitor run the other functions in this file, which can read applications.
 */

/** Where the website publishes the form questions and settings. */
const SITE_CONFIG_URL = 'https://gemboysstate.org/forms/config.json';

const LIMITS = {
  maxRequestChars: 100000, // a real application is far smaller than this
  minSeconds: { application: 20, sponsor_inquiry: 3 }, // nobody finishes a form faster than this
  perEmailPerHour: 3, // applications or messages from the same email address
  allPerTenMinutes: 60, // everything together
  graceMinutes: 15, // for a student who presses Submit right at the deadline
  wordsOver: 1.5, // refuse an answer only past one and a half times its word limit
  emailsToKeep: 10, // skip staff alerts when Google's daily limit is this close
};

const TIME_ZONE = 'America/Boise';
const EMAIL_PATTERN = /^[^\s@,;:<>()[\]\\"]+@(?:[a-z0-9-]+\.)+[a-z][a-z0-9-]+$/i;
/** Emails greet people by name, so a "name" must not be able to carry a link. */
const NOT_A_NAME = /[<>@{}[\]\\|/]|https?:|www\.|\.(com|net|org|info|biz|co|io|us|ru|cn|xyz|top|site|online|link|shop|club)\b/i;

/** Tab names. */
const TAB = {
  dashboard: 'Dashboard',
  applications: 'Applications',
  sponsorships: 'Sponsorships',
  matches: 'Match suggestions',
  inquiries: 'Sponsor inquiries',
  posts: 'Posts',
  schools: 'Schools',
};

/** Dropdown choices in the staff columns. */
const STATUS = {
  application: ['New', 'Reviewing', 'Approved', 'Waitlist', 'Not selected', 'Sent to Post', 'Interviewed', 'Confirmed', 'Withdrawn'],
  // "Needs sponsor" means their Post can't or won't pay. Only these applicants
  // are matched with a sponsor, so sponsor money never replaces a Post's.
  fee: ['Pending', 'Needs sponsor', 'Paid by family', 'Paid by Post', 'Paid by sponsor'],
  sponsorship: ['Unassigned', 'Assigned'],
  designation: ['County', 'High school', 'Anywhere'],
  inquiry: ['New', 'Contacted', 'Committed', 'Not interested'],
};

/** How the answer to the fee question reads in the Sheet. */
const PAYING = { help: 'Wants help', self: 'Family pays' };

/** Background colors for the dropdown choices. */
const STATUS_COLORS = {
  'New': '#fff2cc',
  'Reviewing': '#d2e3fc',
  'Approved': '#d9ead3',
  'Waitlist': '#fce5cd',
  'Not selected': '#f4cccc',
  'Sent to Post': '#e4d7f5',
  'Interviewed': '#c9e7f2',
  'Confirmed': '#a8d5ba',
  'Withdrawn': '#d9d9d9',
  'Pending': '#fff2cc',
  'Needs sponsor': '#fce5cd',
  'Paid by family': '#d9ead3',
  'Paid by Post': '#d9ead3',
  'Paid by sponsor': '#d9ead3',
  'Unassigned': '#fff2cc',
  'Assigned': '#d9ead3',
  'Contacted': '#d2e3fc',
  'Committed': '#d9ead3',
  'Not interested': '#d9d9d9',
};

const BUSY = { ok: false, message: 'We\'re very busy right now.' };
/** Flags for emails that didn't go out. "Send missing confirmations" looks for these. */
const NOT_EMAILED = { student: 'Student email not sent', parent: 'Parent email not sent' };

const META_KEY = 'gbs_column';
const MIN_ROWS = 2000;
const HEADER_PROTECTION = 'Column titles (used by the Boys State script)';

// ===========================================================================
// 1. RECEIVING THE FORMS
// ===========================================================================

/** Visiting the web app address in a browser just confirms it's running. */
function doGet() {
  return json_({ ok: true, service: 'Gem Boys State forms', time: new Date().toISOString() });
}

/** The website sends both forms here. */
function doPost(e) {
  let format = 'json';
  let config = null;
  try {
    if (e && e.postData && e.postData.length > LIMITS.maxRequestChars) {
      return respond_({ ok: false, message: 'That submission is too large.' }, format, config);
    }
    const data = parseRequest_(e);
    if (data._format === 'text') format = 'text';
    config = getSiteConfig_(false);

    let result;
    if (data.form === 'application') result = handleApplication_(data, config);
    else if (data.form === 'sponsor_inquiry') result = handleSponsorInquiry_(data, config);
    else result = { ok: false, message: 'Unknown form.' };
    return respond_(result, format, config);
  } catch (err) {
    // Never log form answers: applicants are minors.
    console.error('doPost failed: ' + (err && err.stack ? err.stack : err));
    return respond_({ ok: false, message: 'Something went wrong on our end.' }, format, config);
  }
}

/**
 * Reads the submission. The website's JavaScript sends JSON as plain text
 * (that avoids CORS trouble). A visitor without JavaScript sends an ordinary
 * form post instead.
 */
function parseRequest_(e) {
  if (!e) return {};
  const body = e.postData && e.postData.contents;
  const type = (e.postData && e.postData.type) || '';
  if (body && type.indexOf('application/x-www-form-urlencoded') === -1) {
    try {
      const parsed = JSON.parse(body);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
    } catch (err) {
      // Not JSON: fall through to ordinary form fields.
    }
  }
  const out = {};
  const params = e.parameters || {};
  Object.keys(params).forEach(function (key) {
    const value = params[key];
    out[key] = Array.isArray(value) ? value[0] : value;
  });
  return out;
}

// ----- The delegate application -----

function handleApplication_(data, config) {
  const app = config.application;
  const now = new Date();
  // Say so instead of quietly dropping it, in case it's a real student.
  if (looksLikeSpam_(data)) return { ok: false, message: 'Our spam filter stopped this.' };
  if (!isApplicationOpen_(app, now, LIMITS.graceMinutes)) {
    return { ok: false, closed: true, message: closedMessage_(app, now) };
  }

  const checked = validateAnswers_(app.questions, data, config);
  if (Object.keys(checked.errors).length) {
    return { ok: false, message: 'Some answers need to be fixed.', errors: checked.errors };
  }
  const values = checked.values;

  // A retry of an application we already saved (for example, after a slow
  // connection) gets the same Applicant ID instead of a second row.
  const cache = CacheService.getScriptCache();
  const submissionKey = submissionKey_(data.submission_id);
  const earlierId = submissionKey ? cache.get(submissionKey) : null;
  if (earlierId) return applicationSuccess_(values, earlierId, true);

  if (overLimit_('rate_all', LIMITS.allPerTenMinutes, 600)) return BUSY;
  if (overLimit_('rate_' + values.email, LIMITS.perEmailPerHour, 3600) ||
      overLimit_('rate_parent_' + values.parent_email, LIMITS.perEmailPerHour, 3600)) {
    return { ok: false, wait: 'in an hour', message: 'We\'ve received several applications from this email address in the last hour.' };
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return BUSY;
  const flags = flagsFor_(app.questions, values).concat(parentFlags_(values));
  let id;
  try {
    // The first try may have been saved while this one waited its turn.
    const savedId = submissionKey ? cache.get(submissionKey) : null;
    if (savedId) return applicationSuccess_(values, savedId, true);

    const sheet = getOrCreateTab_(TAB.applications);
    const map = ensureColumns_(sheet, applicationColumns_(config));
    const twin = applicantWithEmail_(sheet, map, values.email);
    if (twin) flags.push('Same email as ' + twin);
    id = nextApplicantId_(columnValues_(sheet, map.applicant_id), app.id_prefix);
    const record = { status: 'New', applicant_id: id, submitted: now, flags: flags.join('; '), fee: 'Pending' };
    app.questions.forEach(function (q) { record[q.id] = toSheetValue_(q, values[q.id]); });
    appendRecord_(sheet, map, record);
    SpreadsheetApp.flush();
    if (submissionKey) cache.put(submissionKey, id, 21600);
  } finally {
    lock.releaseLock();
  }

  // The application is saved. From here on, an email problem is only a note.
  const notSent = sendConfirmations_(values, id, config).map(function (who) { return NOT_EMAILED[who]; });
  if (notSent.length) addFlag_(id, notSent.join('; '));
  alertStaffOfApplication_(values, id, flags.concat(notSent), config);
  return applicationSuccess_(values, id, !notSent.length);
}

function applicationSuccess_(values, id, emailed) {
  return {
    ok: true,
    id: id,
    first_name: values.first_name,
    payment: values.payment_choice === 'self' ? 'self' : 'help',
    emailed: emailed,
    message: 'Thank you, ' + values.first_name + '! We received your application.',
  };
}

/** Notes for the Flags column, from the flag_if and flag_unless settings. */
function flagsFor_(questions, values) {
  const flags = [];
  questions.forEach(function (q) {
    const value = values[q.id];
    if (!value) return;
    const wanted = q.flag_if && q.flag_if.indexOf(value) !== -1;
    const unexpected = q.flag_unless && q.flag_unless.indexOf(value) === -1;
    if (wanted || unexpected) flags.push(q.column + ': ' + value);
  });
  return flags;
}

/**
 * Signs that the parent or guardian may not have signed it themselves. These
 * are only flags, because real families do share an email address, or have one
 * parent listed and the other one sign.
 */
function parentFlags_(values) {
  const flags = [];
  if (!sameName_(values.parent_signature, values.parent_name)) flags.push('Signature isn\'t the parent\'s name');
  if (values.parent_email === values.email) flags.push('Parent and student have the same email');
  return flags;
}

/** Compares first and last names. Middle names, accents, capitals, and punctuation don't matter. */
function sameName_(a, b) {
  const firstAndLast = function (name) {
    const words = String(name).normalize('NFD').replace(/[\u0300-\u036f.,'’-]/g, '').toLowerCase().split(/\s+/).filter(Boolean);
    return words[0] + ' ' + words[words.length - 1];
  };
  return firstAndLast(a) === firstAndLast(b);
}

/** The Applicant ID of an earlier application with this email, if there is one. */
function applicantWithEmail_(sheet, map, email) {
  const emails = columnValues_(sheet, map.email).map(function (v) { return String(v).trim().toLowerCase(); });
  const i = emails.indexOf(email);
  return i === -1 ? '' : String(sheet.getRange(i + 2, map.applicant_id).getValue());
}

function addFlag_(id, text) {
  try {
    const sheet = requireTab_(TAB.applications);
    const map = columnMap_(sheet);
    const row = columnValues_(sheet, map.applicant_id).map(String).lastIndexOf(id) + 2;
    if (row < 2) return;
    const cell = sheet.getRange(row, map.flags);
    const current = String(cell.getValue() || '');
    cell.setValue(current ? current + '; ' + text : text);
  } catch (err) {
    console.error('Could not add a flag to ' + id + ': ' + err);
  }
}

// ----- Emails about applications -----

/**
 * Tells the student we have their application. Separately, asks the parent or
 * guardian to say so if they didn't give permission: a student could check the
 * parent's boxes, but the parent still gets this email. To send only one of
 * them, pass ['student'] or ['parent']. Returns whoever couldn't be emailed.
 */
function sendConfirmations_(record, id, config, people) {
  const templates = config.application.emails;
  const tokens = familyTokens_(record, id, config);
  const emails = {
    student: { to: record.email, subject: templates.confirmation_subject, body: templates.confirmation_body },
    parent: { to: record.parent_email, subject: templates.parent_subject, body: templates.parent_body },
  };
  return (people || Object.keys(emails)).filter(function (who) {
    const email = emails[who];
    try {
      emailFamily_(String(email.to).trim(), '', fillTemplate_(email.subject, tokens), fillTemplate_(email.body, tokens), config);
      return false;
    } catch (err) {
      console.error('The ' + who + ' email failed for ' + id + ': ' + err);
      return true;
    }
  });
}

/**
 * What the {placeholders} in an email become for one family. Works with an
 * application that just came in, or with its row in the Sheet.
 */
function familyTokens_(record, id, config) {
  const tokens = {
    first_name: record.first_name,
    last_name: record.last_name,
    parent_name: record.parent_name,
    parent_signature: record.parent_signature,
    applicant_id: id,
    payment_link: config.payment_url,
  };
  const familyPays = ['self', PAYING.self].indexOf(String(record.payment_choice).trim()) !== -1;
  tokens.next_steps = fillTemplate_(config.application.next_steps[familyPays ? 'self' : 'help'], tokens);
  return tokens;
}

/** Sends one email, with a copy to copyTo if it's given. Replies go to the program's contact email. */
function emailFamily_(to, copyTo, subject, body, config) {
  const copy = Boolean(copyTo) && copyTo !== to;
  if (MailApp.getRemainingDailyQuota() < (copy ? 2 : 1)) throw new Error('Google\'s daily email limit has been reached');
  const message = {
    to: to,
    subject: subject,
    body: body,
    name: config.program_name || 'Gem Boys State',
    replyTo: config.program_email,
  };
  if (copy) message.cc = copyTo;
  MailApp.sendEmail(message);
}

/** A short heads-up to staff. The full application stays in the Sheet. */
function alertStaffOfApplication_(values, id, flags, config) {
  const to = config.staff_email || config.program_email;
  if (!to) return;
  try {
    if (MailApp.getRemainingDailyQuota() < LIMITS.emailsToKeep) return;
    const name = values.first_name + ' ' + values.last_name;
    MailApp.sendEmail({
      to: to,
      subject: 'New application ' + id + ': ' + name,
      body: [
        'A new application came in from the website.',
        '',
        'Applicant ID: ' + id,
        'Name: ' + name,
        'School: ' + values.high_school,
        'County: ' + (values.county || '-'),
        'Paying: ' + PAYING[values.payment_choice],
        'Flags: ' + (flags.length ? flags.join('; ') : 'none'),
        '',
        'To read it, open the Sheet and choose Boys State → Read applications:',
        getSpreadsheet_().getUrl(),
      ].join('\n'),
      name: (config.program_name || 'Gem Boys State') + ' website',
    });
  } catch (err) {
    console.error('Staff alert failed for ' + id + ': ' + err);
  }
}

// ----- The program sponsor inquiry -----

function handleSponsorInquiry_(data, config) {
  const form = config.sponsor_inquiry;
  if (looksLikeSpam_(data)) return { ok: false, message: 'Our spam filter stopped this.' };

  const checked = validateAnswers_(form.questions, data, config);
  if (Object.keys(checked.errors).length) {
    return { ok: false, message: 'Some answers need to be fixed.', errors: checked.errors };
  }
  const values = checked.values;
  const success = { ok: true, message: fillTemplate_(form.success_message, { name: values.name }) };

  const cache = CacheService.getScriptCache();
  const submissionKey = submissionKey_(data.submission_id);
  if (submissionKey && cache.get(submissionKey)) return success;
  if (overLimit_('rate_all', LIMITS.allPerTenMinutes, 600)) return BUSY;
  if (overLimit_('rate_' + values.email, LIMITS.perEmailPerHour, 3600)) {
    return { ok: false, wait: 'in an hour', message: 'We\'ve received several messages from this email address in the last hour.' };
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return BUSY;
  try {
    if (submissionKey && cache.get(submissionKey)) return success;
    const sheet = getOrCreateTab_(TAB.inquiries);
    const map = ensureColumns_(sheet, inquiryColumns_(config));
    const record = { submitted: new Date(), status: 'New' };
    form.questions.forEach(function (q) { record[q.id] = toSheetValue_(q, values[q.id]); });
    appendRecord_(sheet, map, record);
    SpreadsheetApp.flush();
    if (submissionKey) cache.put(submissionKey, 'saved', 21600);
  } finally {
    lock.releaseLock();
  }

  alertStaffOfInquiry_(form, values, config);
  return success;
}

/** Emails staff about a new sponsor inquiry. Replies go to the sponsor. */
function alertStaffOfInquiry_(form, values, config) {
  const to = config.staff_email || config.program_email;
  if (!to) return;
  try {
    const lines = form.questions.map(function (q) { return q.label + ': ' + (values[q.id] || '-'); });
    lines.push('', 'See all inquiries in the "' + TAB.inquiries + '" tab: ' + getSpreadsheet_().getUrl());
    MailApp.sendEmail({
      to: to,
      subject: fillTemplate_(form.email_subject, values),
      body: 'A new program sponsor inquiry came in from the website.\n\n' + lines.join('\n'),
      name: (config.program_name || 'Gem Boys State') + ' website',
      replyTo: values.email,
    });
  } catch (err) {
    console.error('Sponsor inquiry alert failed: ' + err);
  }
}

// ----- Checking answers (the website checks too, but never trust only that) -----

/**
 * Checks every answer against its question. Returns the cleaned-up values and
 * a message for each problem, keyed by question id. Answers to questions that
 * shouldn't have been asked (see show_if) are ignored.
 */
function validateAnswers_(questions, data, config) {
  const values = {};
  const errors = {};
  questions.forEach(function (q) {
    if (q.show_if && q.show_if.is.indexOf(values[q.show_if.question]) === -1) {
      values[q.id] = '';
      return;
    }
    const answer = q.type === 'list' ? checkRows_(q, data) : checkAnswer_(q, data[q.id], config);
    values[q.id] = answer.value;
    if (answer.error) errors[q.id] = answer.error;
  });
  return { values: values, errors: errors };
}

/** Checks one answer. Returns { value, error }; error is '' when it's fine. */
function checkAnswer_(q, raw, config) {
  const value = cleanText_(raw, q.type === 'textarea');
  const ok = function (clean) { return { value: clean, error: '' }; };
  const bad = function (message) { return { value: '', error: message }; };
  const isOneOf = function (list) { return (list || []).indexOf(value) !== -1; };

  if (q.type === 'checkbox') {
    const ticked = /^(yes|true|on|1)$/i.test(value);
    return { value: ticked ? 'Yes' : 'No', error: q.required && !ticked ? 'Please check this box to continue.' : '' };
  }
  if (!value) {
    if (!q.required) return ok('');
    const pickOne = ['select', 'state', 'county', 'choice', 'payment'].indexOf(q.type) !== -1;
    return bad(pickOne ? 'Please choose an option.' : 'Please answer this question.');
  }
  if (q.max_words) {
    const words = value.split(/\s+/).length;
    if (words > q.max_words * LIMITS.wordsOver) return bad('This is ' + words + ' words. Please shorten it to about ' + q.max_words + '.');
  }
  if (q.max && value.length > q.max) {
    return bad(q.max_words ? 'This is too long. Please shorten it.' : 'Please keep this under ' + q.max + ' characters.');
  }

  switch (q.type) {
    case 'name':
      return NOT_A_NAME.test(value) ? bad('Please enter only a name here.') : ok(value);
    case 'email':
      return EMAIL_PATTERN.test(value) ? ok(value.toLowerCase()) : bad('Please enter an email address like name@example.com.');
    case 'phone': {
      let digits = value.replace(/\D/g, '');
      if (digits.length === 11 && digits.charAt(0) === '1') digits = digits.slice(1);
      if (digits.length !== 10) return bad('Please enter a 10-digit phone number, like 208-555-0123.');
      return ok(digits.slice(0, 3) + '-' + digits.slice(3, 6) + '-' + digits.slice(6));
    }
    case 'zip':
      return /^\d{5}$/.test(value) ? ok(value) : bad('Please enter a 5-digit ZIP code.');
    case 'gpa':
      return /^(\d(\.\d{0,3})?|\.\d{1,3})$/.test(value) && Number(value) <= 4
        ? ok(Number(value).toFixed(2)) : bad('Please enter a number from 0.00 to 4.00.');
    case 'number':
      return /^\d{1,6}$/.test(value) ? ok(value) : bad('Please enter a number.');
    case 'date':
      return isPastDate_(value) ? ok(value) : bad('Please enter a real date.');
    case 'state':
      return isOneOf(config.states) ? ok(value) : bad('Please choose a state from the list.');
    case 'county':
      return isOneOf(config.counties) ? ok(value) : bad('Please choose a county from the list.');
    case 'select':
    case 'choice':
    case 'payment':
      return isOneOf(q.options) ? ok(value) : bad('Please choose one of the options.');
    default:
      return ok(value);
  }
}

/** Checks a question answered in rows, like activities. */
function checkRows_(q, data) {
  let rows = data[q.id];
  if (!Array.isArray(rows)) {
    // From a visitor without JavaScript, each box arrives on its own.
    rows = [];
    for (let r = 1; r <= q.max_rows; r += 1) {
      rows.push(q.columns.map(function (column, c) { return data[q.id + '_r' + r + '_c' + (c + 1)]; }));
    }
  }
  rows = rows.slice(0, q.max_rows).map(function (row) {
    return q.columns.map(function (column, c) { return cleanText_(Array.isArray(row) ? row[c] : '', false); });
  }).filter(function (row) { return row.some(Boolean); });

  let error = '';
  if (!rows.length) error = q.required ? 'Please add at least one.' : '';
  else if (rows.some(function (row) { return !row.every(Boolean); })) error = 'Please fill in every box in the rows you\'ve started.';
  else if (rows.some(function (row) { return row.some(function (cell) { return cell.length > q.max; }); })) error = 'Please keep each box under ' + q.max + ' characters.';
  return { value: rows, error: error };
}

/** Plain text with the invisible characters removed. Anything that isn't text becomes blank. */
function cleanText_(raw, keepLines) {
  if (raw === undefined || raw === null || typeof raw === 'object') return '';
  const text = String(raw).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '');
  return (keepLines ? text : text.replace(/\s+/g, ' ')).trim();
}

function isPastDate_(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m || Number(m[1]) < 1990) return false;
  const date = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return date.getUTCMonth() === Number(m[2]) - 1 && date.getUTCDate() === Number(m[3]) && date.getTime() < Date.now();
}

/** Turns a checked answer into what goes in the Sheet cell. */
function toSheetValue_(q, value) {
  if (value === '' || value === null || value === undefined) return '';
  switch (q.type) {
    case 'date': return Utilities.parseDate(value + ' 12:00', TIME_ZONE, 'yyyy-MM-dd HH:mm');
    case 'gpa':
    case 'number': return Number(value);
    case 'payment': return PAYING[value];
    case 'list': return value.map(function (row) { return row.join(' | '); }).join('\n');
    default: return String(value);
  }
}

/**
 * Text that starts with = + - or @ would run as a formula in the Sheet. A
 * leading apostrophe makes Sheets show it as plain text instead.
 */
function escapeForSheet_(value) {
  if (typeof value !== 'string') return value;
  return /^[=+\-@\t]/.test(value) ? "'" + value : value;
}

// ----- Spam, deadlines, and limits -----

/** The hidden spam-trap box was filled in, or the form came back impossibly fast. */
function looksLikeSpam_(data) {
  if (String(data.hp || '').trim() !== '') return true;
  if (data.elapsed_ms === undefined || data.elapsed_ms === '') return false; // no JavaScript, so no timer
  const ms = Number(data.elapsed_ms);
  return isFinite(ms) && ms < (LIMITS.minSeconds[data.form] || 3) * 1000;
}

function pastDeadline_(app, now, graceMinutes) {
  const deadline = Date.parse(app.deadline_iso || '');
  return !isNaN(deadline) && now.getTime() > deadline + (graceMinutes || 0) * 60000;
}

function isApplicationOpen_(app, now, graceMinutes) {
  return app.open === true && !pastDeadline_(app, now, graceMinutes);
}

function closedMessage_(app, now) {
  return pastDeadline_(app, now, 0) ? app.deadline_message : app.closed_message;
}

/** Counts events in the cache; true once there are more than `max`. */
function overLimit_(name, max, seconds) {
  const cache = CacheService.getScriptCache();
  const key = name.slice(0, 200); // Google allows keys up to 250 characters
  const count = Number(cache.get(key) || 0) + 1;
  if (count > max) return true; // leave the clock alone, so trying again doesn't restart the wait
  cache.put(key, String(count), seconds);
  return false;
}

function submissionKey_(id) {
  const text = String(id || '');
  return /^[\w-]{8,64}$/.test(text) ? 'sub_' + text : null;
}

// ----- Applicant IDs and templates -----

/**
 * The next Applicant ID, like GBS27-0004. The last number used is also kept
 * outside the Sheet, so deleting a row never frees its ID to be used again.
 */
function nextApplicantId_(existingIds, prefix) {
  const store = PropertiesService.getScriptProperties();
  const key = 'last_id_' + prefix;
  const next = Math.max(highestNumber_(existingIds, prefix), Number(store.getProperty(key)) || 0) + 1;
  store.setProperty(key, String(next));
  return prefix + pad_(next, 4);
}

function highestNumber_(ids, prefix) {
  let max = 0;
  (ids || []).forEach(function (id) {
    const text = String(id || '').trim();
    if (text.indexOf(prefix) === 0) {
      const n = parseInt(text.slice(prefix.length), 10);
      if (n > max) max = n;
    }
  });
  return max;
}

function pad_(n, width) {
  return String(n).padStart(width, '0');
}

/** Replaces {name} placeholders. Unknown ones are left as they are. */
function fillTemplate_(text, tokens) {
  return String(text || '').replace(/\{(\w+)\}/g, function (match, key) {
    return Object.prototype.hasOwnProperty.call(tokens, key) && tokens[key] !== undefined ? String(tokens[key]) : match;
  });
}

// ----- Settings from the website -----

/**
 * Reads the form settings from the website, keeping a copy for a few minutes.
 * If the website can't be reached, uses the last copy it had.
 */
function getSiteConfig_(forceFresh) {
  const cache = CacheService.getScriptCache();
  if (!forceFresh) {
    const fresh = cache.get('config_fresh');
    if (fresh) return JSON.parse(fresh);
  }
  try {
    const response = UrlFetchApp.fetch(SITE_CONFIG_URL + '?t=' + Date.now(), { muteHttpExceptions: true, followRedirects: true });
    if (response.getResponseCode() !== 200) throw new Error('the website answered ' + response.getResponseCode());
    const text = response.getContentText();
    const config = JSON.parse(text);
    if (!config || !config.application) throw new Error('the settings file looks wrong');
    if (config.version !== 2) throw new Error('the website and this script don\'t match: paste in the newest Code.gs from GitHub');
    cache.put('config_fresh', text, 300); // 5 minutes
    cache.put('config_backup', text, 21600); // 6 hours, in case the website is unreachable
    return config;
  } catch (err) {
    const backup = cache.get('config_backup');
    if (backup && !forceFresh) return JSON.parse(backup);
    throw new Error('Couldn\'t load the form settings from ' + SITE_CONFIG_URL + ' (' + err.message + ').');
  }
}

// ----- Answers back to the website -----

function respond_(result, format, config) {
  if (format !== 'text') return json_(result);
  // A visitor without JavaScript sees this instead. Plain text on purpose:
  // see the safety note at the top of this file.
  const lines = [result.message];
  if (result.ok && result.id) {
    lines.push('', 'Your Applicant ID: ' + result.id, 'Please write it down or take a screenshot.');
    if (!result.emailed) lines.push('We had trouble sending the confirmation emails, but your application is saved.');
    lines.push('', 'What happens next:', fillTemplate_(config.application.next_steps[result.payment], { payment_link: config.payment_url }));
  }
  if (result.errors) {
    const labels = {};
    config.application.questions.concat(config.sponsor_inquiry.questions).forEach(function (q) { labels[q.id] = q.label; });
    Object.keys(result.errors).forEach(function (id) { lines.push('', '- ' + (labels[id] || id), '  ' + result.errors[id]); });
  }
  if (!result.ok && !result.closed) {
    lines.push('', 'Press your browser\'s Back button and try again' + (result.wait ? ' ' + result.wait : '') + '. Your answers should still be there.');
    if (config && config.program_email) lines.push('If it keeps happening, email ' + config.program_email + '.');
  }
  lines.push('', 'Gem Boys State: ' + ((config && config.site) || 'https://gemboysstate.org'));
  return ContentService.createTextOutput(lines.join('\n')).setMimeType(ContentService.MimeType.TEXT);
}

function json_(object) {
  return ContentService.createTextOutput(JSON.stringify(object)).setMimeType(ContentService.MimeType.JSON);
}

// ===========================================================================
// 2. BUILDING AND READING THE SHEET
// ===========================================================================
// Each column the script manages carries a hidden label (Google calls it
// "developer metadata"). That way staff can move columns, rename their titles,
// or add their own columns, and the script still writes to the right place.

/**
 * Creates or repairs every tab: column titles, dropdowns, colors, filters, and
 * the Dashboard. Run it once after pasting in the script. It's safe to run
 * again at any time: it adds what's missing and never deletes rows.
 */
function setup() {
  // Google lets people allow some permissions and skip others. If one was
  // skipped, this stops and asks for it. Otherwise the forms could save
  // applications but never send an email.
  ScriptApp.requireAllScopes(ScriptApp.AuthMode.FULL);
  const ss = getSpreadsheet_();
  PropertiesService.getScriptProperties().setProperty('SPREADSHEET_ID', ss.getId());
  ss.setSpreadsheetTimeZone(TIME_ZONE);
  const config = getSiteConfig_(true);

  const posts = prepareTab_(ss, TAB.posts, postColumns_(config));
  prepareTab_(ss, TAB.schools, schoolColumns_()).sheet.getRange(1, 1)
    .setNote('A copy from the tracker. Boys State → Update Posts from the tracker replaces it, so make changes there.');
  const postNumbers = posts.sheet.getRange(2, posts.map.post_number, posts.sheet.getMaxRows() - 1, 1);
  const applications = prepareTab_(ss, TAB.applications, applicationColumns_(config, postNumbers), { freezeColumns: 2 });
  const sponsorships = prepareTab_(ss, TAB.sponsorships, sponsorshipColumns_(), { freezeColumns: 1 });
  const matches = prepareTab_(ss, TAB.matches, matchColumns_(), { filter: false });
  matches.sheet.getRange(1, 1).setNote('Boys State → Suggest sponsor matches fills this tab. Then select a row (or several) and choose Boys State → Assign selected match.');
  const inquiries = prepareTab_(ss, TAB.inquiries, inquiryColumns_(config));
  buildDashboard_(ss, applications.map, sponsorships.map, inquiries.map, config);

  // Put the tabs in a sensible order and remove the empty starter tab.
  [TAB.dashboard, TAB.applications, TAB.sponsorships, TAB.matches, TAB.inquiries, TAB.posts, TAB.schools].forEach(function (name, i) {
    ss.setActiveSheet(ss.getSheetByName(name));
    ss.moveActiveSheet(i + 1);
  });
  const starter = ss.getSheetByName('Sheet1');
  if (starter && starter.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(starter);
  ss.setActiveSheet(ss.getSheetByName(TAB.applications));

  notify_('All the tabs are ready.\n\nSetting this up for the first time? Next, publish the script as a web app (SETUP.md, step 4).');
}

// ----- Column lists -----
// key = the hidden label; header = the title staff see; staff = a column staff
// fill in themselves (its title is garnet instead of navy).

function applicationColumns_(config, postNumbers) {
  const columns = [
    { key: 'status', header: 'Status', width: 120, list: STATUS.application, colors: true, staff: true },
    { key: 'applicant_id', header: 'Applicant ID', width: 110, format: '@' },
    { key: 'submitted', header: 'Submitted', width: 150, format: 'yyyy-mm-dd h:mm am/pm' },
    { key: 'flags', header: 'Flags', width: 180, format: '@', wrap: true },
    { key: 'fee', header: 'Fee', width: 130, list: STATUS.fee, colors: true, staff: true },
  ];
  config.application.questions.forEach(function (q) {
    const long = q.type === 'textarea' || q.type === 'list';
    const lists = { county: config.counties, state: config.states, payment: [PAYING.help, PAYING.self] };
    columns.push({
      key: q.id,
      header: q.column || q.label,
      width: long ? 420 : q.type === 'checkbox' ? 90 : 150,
      // Plain text (@) keeps Sheets from turning an answer like "3-4" into a date.
      format: q.type === 'date' ? 'yyyy-mm-dd' : q.type === 'gpa' ? '0.00' : q.type === 'number' ? '0' : '@',
      wrap: long,
      list: lists[q.type] || q.options || null,
    });
  });
  return columns.concat([
    { key: 'reviewer', header: 'Reviewer', width: 130, staff: true },
    { key: 'notes', header: 'Notes', width: 280, wrap: true, staff: true },
    { key: 'assigned_post', header: 'Assigned Post', width: 120, listRange: postNumbers || null, staff: true },
    { key: 'interview_date', header: 'Interview date', width: 120, format: 'yyyy-mm-dd', date: true, staff: true },
    { key: 'approval_email', header: 'Approval email', width: 120, format: 'yyyy-mm-dd' },
    { key: 'sponsorship_id', header: 'Sponsorship ID', width: 120 },
    { key: 'sponsor_name', header: 'Sponsor name', width: 180 },
    { key: 'post_emailed', header: 'Post emailed', width: 120, format: 'yyyy-mm-dd' },
  ]);
}

function sponsorshipColumns_() {
  return [
    { key: 'sponsorship_id', header: 'Sponsorship ID', width: 120 },
    { key: 'date', header: 'Date', width: 110, format: 'yyyy-mm-dd', date: true, staff: true },
    { key: 'sponsor_name', header: 'Sponsor name', width: 200, staff: true },
    { key: 'contact', header: 'Contact (email or phone)', width: 220, staff: true },
    { key: 'amount', header: 'Amount', width: 100, format: '$#,##0', staff: true },
    { key: 'delegates', header: 'Number of delegates', width: 130, format: '0' },
    { key: 'designation_type', header: 'Designation type', width: 150, list: STATUS.designation, staff: true },
    { key: 'designation_value', header: 'County or high school', width: 200, staff: true },
    { key: 'status', header: 'Status', width: 120, list: STATUS.sponsorship, colors: true },
    { key: 'assigned_applicants', header: 'Assigned Applicant ID(s)', width: 200 },
    { key: 'delegate_names', header: 'Delegates sponsored', width: 240, wrap: true },
    { key: 'notes', header: 'Notes', width: 240, wrap: true, staff: true },
  ];
}

function inquiryColumns_(config) {
  const columns = [{ key: 'submitted', header: 'Submitted', width: 150, format: 'yyyy-mm-dd h:mm am/pm' }];
  config.sponsor_inquiry.questions.forEach(function (q) {
    columns.push({
      key: q.id,
      header: q.column || q.label,
      width: q.type === 'textarea' ? 320 : 170,
      format: '@',
      wrap: q.type === 'textarea',
    });
  });
  return columns.concat([
    { key: 'status', header: 'Status', width: 140, list: STATUS.inquiry, colors: true, staff: true },
    { key: 'notes', header: 'Notes', width: 260, wrap: true, staff: true },
  ]);
}

function postColumns_(config) {
  return [
    { key: 'post_number', header: 'Post number', width: 110, staff: true },
    { key: 'town', header: 'Town', width: 150, staff: true },
    { key: 'county', header: 'County', width: 140, list: config.counties, staff: true },
    { key: 'contact_name', header: 'Contact name', width: 180, staff: true },
    { key: 'email', header: 'Email', width: 220, staff: true },
    { key: 'phone', header: 'Phone', width: 140, format: '@', staff: true },
    { key: 'notes', header: 'Notes', width: 240, wrap: true, staff: true },
    { key: 'referrals', header: 'Use for referrals', width: 110, list: ['Yes', 'No'], staff: true },
  ];
}

function schoolColumns_() {
  return [
    { key: 'school', header: 'School', width: 260 },
    { key: 'city', header: 'City', width: 150 },
    { key: 'county', header: 'County', width: 140 },
    { key: 'nearest_post', header: 'Nearest Post', width: 480 },
  ];
}

function matchColumns_() {
  return [
    { key: 'applicant_id', header: 'Applicant ID', width: 120 },
    { key: 'applicant_name', header: 'Applicant', width: 180 },
    { key: 'high_school', header: 'High school', width: 180 },
    { key: 'county', header: 'County', width: 120 },
    { key: 'sponsorship_id', header: 'Sponsorship ID', width: 120 },
    { key: 'sponsor_name', header: 'Sponsor', width: 180 },
    { key: 'match_type', header: 'Why this match', width: 200 },
    { key: 'designation', header: 'Sponsor asked for', width: 220 },
    { key: 'result', header: 'Result', width: 200 },
  ];
}

/** Creates or repairs one tab: titles, widths, formats, dropdowns, colors, filter. */
function prepareTab_(ss, name, columns, options) {
  options = options || {};
  const sheet = ss.getSheetByName(name) || ss.insertSheet(name);
  if (sheet.getMaxRows() < MIN_ROWS) sheet.insertRowsAfter(sheet.getMaxRows(), MIN_ROWS - sheet.getMaxRows());
  const map = ensureColumns_(sheet, columns);
  const lastColumn = sheet.getLastColumn();
  const bodyRows = sheet.getMaxRows() - 1;

  sheet.getRange(1, 1, 1, lastColumn)
    .setFontWeight('bold').setFontColor('#ffffff').setBackground('#0a1f3d')
    .setVerticalAlignment('middle').setWrap(true);
  sheet.setRowHeight(1, 42);
  sheet.setFrozenRows(1);
  if (options.freezeColumns) sheet.setFrozenColumns(options.freezeColumns);

  const rules = [];
  columns.forEach(function (c) {
    const column = map[c.key];
    const body = sheet.getRange(2, column, bodyRows, 1);
    if (c.staff) sheet.getRange(1, column).setBackground('#8c1230');
    if (c.width) sheet.setColumnWidth(column, c.width);
    if (c.format) body.setNumberFormat(c.format);
    body.setVerticalAlignment('top')
      .setWrapStrategy(c.wrap ? SpreadsheetApp.WrapStrategy.WRAP : SpreadsheetApp.WrapStrategy.CLIP);
    // Dropdowns suggest, but never refuse. A strict one would make Google throw
    // away an application whose answer isn't on the list yet.
    const rule = SpreadsheetApp.newDataValidation().setAllowInvalid(true);
    if (c.list && c.list.length) body.setDataValidation(rule.requireValueInList(c.list, true).build());
    else if (c.listRange) body.setDataValidation(rule.requireValueInRange(c.listRange, true).build());
    else if (c.date) body.setDataValidation(rule.requireDate().build());
    if (c.colors) {
      c.list.forEach(function (value) {
        if (!STATUS_COLORS[value]) return;
        rules.push(SpreadsheetApp.newConditionalFormatRule()
          .whenTextEqualTo(value).setBackground(STATUS_COLORS[value]).setRanges([body]).build());
      });
    }
  });
  sheet.setConditionalFormatRules(rules);

  // A filter on the whole table lets staff sort and filter with the column titles.
  if (options.filter !== false) {
    const filter = sheet.getFilter();
    if (filter && filter.getRange().getLastColumn() < lastColumn) filter.remove();
    if (!sheet.getFilter()) sheet.getRange(1, 1, sheet.getMaxRows(), lastColumn).createFilter();
  }

  // Ask for confirmation before anyone edits the column titles.
  sheet.getProtections(SpreadsheetApp.ProtectionType.RANGE).forEach(function (p) {
    if (p.getDescription() === HEADER_PROTECTION) p.remove();
  });
  sheet.getRange(1, 1, 1, lastColumn).protect().setDescription(HEADER_PROTECTION).setWarningOnly(true);
  return { sheet: sheet, map: map };
}

/** The Dashboard tab: formulas that count the other tabs. */
function buildDashboard_(ss, appMap, sponsorMap, inquiryMap, config) {
  const sheet = ss.getSheetByName(TAB.dashboard) || ss.insertSheet(TAB.dashboard, 0);
  sheet.getRange(1, 1, sheet.getMaxRows(), sheet.getMaxColumns()).breakApart();
  sheet.clear();
  sheet.getRange('A1').setValue('Gem Boys State dashboard').setFontSize(18).setFontWeight('bold');
  sheet.getRange('A2').setValue('These numbers update by themselves as the other tabs change. Rebuild this tab with Boys State → Set up or repair this Sheet.')
    .setFontColor('#445166');

  const col = function (tab, map, key) {
    const letter = columnLetter_(map[key]);
    return "'" + tab + "'!" + letter + '2:' + letter;
  };
  const app = function (key) { return col(TAB.applications, appMap, key); };
  const section = function (row, column, title) {
    sheet.getRange(row, column, 1, 2).merge().setValue(title)
      .setFontWeight('bold').setBackground('#e6ecf5').setFontColor('#0a1f3d');
  };
  const rowsAt = function (row, column, rows) {
    sheet.getRange(row, column, rows.length, 2).setValues(rows);
  };

  // What needs doing, then applications by status (columns A–B)
  section(4, 1, 'To do');
  const toDo = [
    ['New applications to read', '=COUNTIF(' + app('status') + ',"New")'],
    ['Applications with a flag', '=COUNTIF(' + app('flags') + ',"?*")'],
    ['Approved, not emailed yet', '=COUNTIFS(' + app('status') + ',"Approved",' + app('approval_email') + ',"")'],
    ['Interviewed, fee still pending', '=COUNTIFS(' + app('status') + ',"Interviewed",' + app('fee') + ',"Pending")'],
    ['Approved, needs an Assigned Post', '=COUNTIFS(' + app('status') + ',"Approved",' + app('payment_choice') + ',"' + PAYING.help + '",' +
      app('fee') + ',"Pending",' + app('assigned_post') + ',"")'],
    ['Sent to Post 10+ days ago, no interview yet', '=COUNTIFS(' + app('status') + ',"Sent to Post",' + app('fee') + ',"Pending",' +
      app('post_emailed') + ',"<="&(TODAY()-10))'],
    // Counts from the tab BirthCertificates.gs keeps, which may not exist yet.
    ['Confirmed, birth certificate not verified', '=IFERROR(SUMPRODUCT((' + app('status') + '="Confirmed")*(COUNTIFS(' +
      'INDIRECT("\'Birth Certificates\'!A2:A"),' + app('applicant_id') + ',INDIRECT("\'Birth Certificates\'!D2:D"),"Verified")=0)),"Not set up")'],
  ];
  rowsAt(5, 1, toDo);
  const statusRow = 5 + toDo.length + 1;
  section(statusRow - 1, 1, 'Applications by status');
  rowsAt(statusRow, 1, STATUS.application.map(function (s, i) {
    return [s, '=COUNTIF(' + app('status') + ',A' + (statusRow + i) + ')'];
  }));
  const totalRow = statusRow + STATUS.application.length;
  rowsAt(totalRow, 1, [['All applications', '=COUNTA(' + app('applicant_id') + ')']]);
  sheet.getRange(totalRow, 1, 1, 2).setFontWeight('bold');

  // Applications by county (columns D–E)
  section(4, 4, 'Applications by county');
  rowsAt(5, 4, config.counties.map(function (county, i) {
    return [county, '=COUNTIF(' + app('county') + ',D' + (5 + i) + ')'];
  }));

  // The fee, sponsorships, and inquiries (columns G–H)
  section(4, 7, 'The fee');
  rowsAt(5, 7, STATUS.fee.map(function (s, i) {
    return [s, '=COUNTIF(' + app('fee') + ',G' + (5 + i) + ')'];
  }));
  const sponsorships = function (key) { return col(TAB.sponsorships, sponsorMap, key); };
  section(10, 7, 'Sponsorships');
  rowsAt(11, 7, [
    ['Assigned', '=COUNTIF(' + sponsorships('status') + ',"Assigned")'],
    ['Unassigned', '=COUNTIF(' + sponsorships('status') + ',"Unassigned")'],
    ['Total sponsorship dollars', '=SUM(' + sponsorships('amount') + ')'],
    ['Delegates these can cover', '=SUM(' + sponsorships('delegates') + ')'],
    ['Delegates matched to a sponsor', '=COUNTIF(' + app('fee') + ',"Paid by sponsor")'],
    ['Sponsored spots still open', '=H14-H15'],
  ]);
  sheet.getRange('H13').setNumberFormat('$#,##0');
  section(18, 7, 'Sponsor inquiries');
  const inquiryStatus = col(TAB.inquiries, inquiryMap, 'status');
  rowsAt(19, 7, STATUS.inquiry.map(function (s, i) {
    return [s, '=COUNTIF(' + inquiryStatus + ',G' + (19 + i) + ')'];
  }));

  [270, 80, 30, 150, 80, 30, 250, 100].forEach(function (width, i) { sheet.setColumnWidth(i + 1, width); });
}

// ----- Finding columns and reading or writing rows -----

function getSpreadsheet_() {
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) return active;
  const id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  if (!id) throw new Error('Run setup first (SETUP.md, step 3).');
  return SpreadsheetApp.openById(id);
}

/** The tab with this name, created if someone deleted it. */
function getOrCreateTab_(name) {
  const ss = getSpreadsheet_();
  return ss.getSheetByName(name) || ss.insertSheet(name);
}

function requireTab_(name) {
  const sheet = getSpreadsheet_().getSheetByName(name);
  if (!sheet) throw new Error('There\'s no "' + name + '" tab. Run Boys State → Set up or repair this Sheet.');
  return sheet;
}

/** Stops with a clear message if a newer column hasn't been added yet. */
function requireColumn_(map, key) {
  if (!map[key]) throw new Error('A column is missing. Run Boys State → Set up or repair this Sheet, then try again.');
}

/** { key: column number } for every column the script manages on this tab. */
function columnMap_(sheet) {
  const map = {};
  sheet.createDeveloperMetadataFinder().withKey(META_KEY).find().forEach(function (meta) {
    const location = meta.getLocation();
    if (location.getLocationType() === SpreadsheetApp.DeveloperMetadataLocationType.COLUMN) {
      map[meta.getValue()] = location.getColumn().getColumn();
    }
  });
  return map;
}

/**
 * Makes sure every column in the list exists, and returns the column map. A
 * column without its hidden label (as in a copy of the Sheet) is recognized by
 * its title. Anything still missing is added at the right-hand end. Columns
 * that are already there stay exactly where they are.
 */
function ensureColumns_(sheet, columns) {
  const map = columnMap_(sheet);
  const taken = {};
  Object.keys(map).forEach(function (key) { taken[map[key]] = true; });
  const width = sheet.getLastColumn();
  const titles = width ? sheet.getRange(1, 1, 1, width).getValues()[0].map(function (t) { return String(t).trim().toLowerCase(); }) : [];
  columns.forEach(function (c) {
    if (map[c.key]) return;
    let column = 0;
    titles.forEach(function (title, i) {
      if (!column && !taken[i + 1] && title === c.header.toLowerCase()) column = i + 1;
    });
    if (!column) {
      column = sheet.getLastColumn() + 1;
      if (column > sheet.getMaxColumns()) sheet.insertColumnsAfter(sheet.getMaxColumns(), column - sheet.getMaxColumns());
      sheet.getRange(1, column).setValue(c.header);
    }
    const letter = columnLetter_(column);
    sheet.getRange(letter + ':' + letter).addDeveloperMetadata(META_KEY, c.key);
    map[c.key] = column;
    taken[column] = true;
  });
  return map;
}

/** Adds a row at the bottom. Values go to their columns by key. */
function appendRecord_(sheet, map, record) {
  let width = sheet.getLastColumn();
  Object.keys(map).forEach(function (key) { width = Math.max(width, map[key]); });
  const row = [];
  for (let i = 0; i < width; i += 1) row.push('');
  Object.keys(record).forEach(function (key) {
    if (map[key]) row[map[key] - 1] = escapeForSheet_(record[key]);
  });
  sheet.appendRow(row);
}

/** Every filled-in row of a tab, as objects keyed by column key. */
function readRecords_(sheet) {
  const map = columnMap_(sheet);
  const keys = Object.keys(map);
  if (!keys.length) throw new Error('The "' + sheet.getName() + '" tab needs repairing. Run Boys State → Set up or repair this Sheet.');
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return { map: map, records: [] };
  const values = sheet.getRange(2, 1, lastRow - 1, sheet.getLastColumn()).getValues();
  const records = [];
  values.forEach(function (row, i) {
    const record = { _row: i + 2 };
    let filled = false;
    keys.forEach(function (key) {
      const value = row[map[key] - 1];
      record[key] = value === undefined ? '' : value;
      if (value !== '' && value !== null && value !== undefined) filled = true;
    });
    if (filled) records.push(record);
  });
  return { map: map, records: records };
}

function columnValues_(sheet, column) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  return sheet.getRange(2, column, lastRow - 1, 1).getValues().map(function (row) { return row[0]; });
}

/** 1 → A, 27 → AA. */
function columnLetter_(column) {
  let letters = '';
  let n = column;
  while (n > 0) {
    const r = (n - 1) % 26;
    letters = String.fromCharCode(65 + r) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters;
}

/** A message box when someone is looking, otherwise the log. */
function notify_(message) {
  try {
    const ui = SpreadsheetApp.getUi();
    ui.alert('Gem Boys State', message, ui.ButtonSet.OK);
  } catch (err) {
    console.log(message);
    try { getSpreadsheet_().toast(message.slice(0, 250), 'Gem Boys State', 15); } catch (e) { /* no Sheet open */ }
  }
}

// ===========================================================================
// 3. THE "BOYS STATE" MENU
// ===========================================================================

/** Adds the Boys State menu whenever someone opens the Sheet. */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Boys State')
    .addItem('Read applications', 'readApplications')
    .addItem('Email approved applicants', 'emailApprovedApplicants')
    .addItem('Send missing confirmations', 'sendMissingConfirmations')
    .addSeparator()
    .addItem('Update Posts from the tracker', 'updatePostsFromTracker')
    .addItem('Suggest Posts', 'suggestPosts')
    .addItem('Email Posts about their students', 'emailPostsAboutStudents')
    .addSeparator()
    .addItem('Suggest sponsor matches', 'suggestSponsorMatches')
    .addItem('Assign selected match', 'assignSelectedMatch')
    .addSeparator()
    .addItem('Set up or repair this Sheet', 'setup')
    .addItem('Check the website connection', 'checkWebsiteConnection')
    .addToUi();
}

// ----- Read applications -----

/**
 * Opens a window that shows one application at a time, laid out to read. It
 * starts at the selected row, and the Sheet stays usable behind it, so a
 * reviewer can set the Status while reading.
 */
function readApplications() {
  const sheet = requireTab_(TAB.applications);
  if (!columnMap_(sheet).applicant_id || sheet.getLastRow() < 2) {
    notify_('There are no applications yet.');
    return;
  }
  const active = getSpreadsheet_().getActiveSheet();
  const cell = active.getName() === TAB.applications ? active.getActiveRange() : null;
  const row = cell ? Math.max(2, cell.getRow()) : 2;
  const page = HtmlService.createHtmlOutput(READER_PAGE.replace('START_ROW', String(row))).setWidth(820).setHeight(620);
  SpreadsheetApp.getUi().showModelessDialog(page, 'Read applications');
}

/**
 * The reading window asks for each application through this. step is 0 for the
 * application at (or nearest to) `row`, 1 for the next, and -1 for the one
 * before. Rows hidden by a filter are skipped.
 */
function getApplicationForReader(row, step) {
  // This line fails unless someone has the Sheet itself open, so a visitor to
  // the web app could never use this function to read an application.
  SpreadsheetApp.getUi();

  const config = getSiteConfig_(false);
  const sheet = requireTab_(TAB.applications);
  const map = columnMap_(sheet);
  const last = sheet.getLastRow();
  const ids = [''].concat(columnValues_(sheet, map.applicant_id)); // ids[r - 1] is row r's
  const readable = function (r) {
    return String(ids[r - 1] || '').trim() !== '' && !sheet.isRowHiddenByFilter(r) && !sheet.isRowHiddenByUser(r);
  };
  const look = function (from, direction) {
    for (let r = from; r >= 2 && r <= last; r += direction) if (readable(r)) return r;
    return 0;
  };
  const start = Math.min(Math.max(2, Number(row) || 2), Math.max(2, last));
  const direction = Number(step) || 0;
  const target = direction ? look(start + direction, direction) : (look(start, 1) || look(start, -1));
  if (!target) throw new Error('There are no applications to show. If a filter is on, try turning it off.');

  const cells = sheet.getRange(target, 1, 1, sheet.getLastColumn()).getDisplayValues()[0];
  const cell = function (key) { return map[key] ? String(cells[map[key] - 1] || '').trim() : ''; };
  const sections = [];
  config.application.questions.forEach(function (q) {
    if (q.show_if && !cell(q.id)) return; // this question wasn't asked
    if (!sections.length || sections[sections.length - 1].title !== q.section) sections.push({ title: q.section, items: [] });
    sections[sections.length - 1].items.push({ label: q.label, value: cell(q.id) });
  });
  const staff = applicationColumns_(config).slice(-8)
    .map(function (c) { return { label: c.header, value: cell(c.key) }; })
    .filter(function (item) { return item.value; });
  if (staff.length) sections.push({ title: 'Staff notes', items: staff });

  try { sheet.getRange(target, 1).activate(); } catch (err) { /* only a convenience */ }
  return {
    row: target,
    id: cell('applicant_id'),
    name: (cell('first_name') + ' ' + cell('last_name')).trim(),
    status: 'Status: ' + (cell('status') || 'blank'),
    fee: 'Fee: ' + (cell('fee') || 'blank'),
    submitted: 'Submitted ' + cell('submitted'),
    flags: cell('flags'),
    sections: sections,
    has_previous: look(target - 1, -1) > 0,
    has_next: look(target + 1, 1) > 0,
  };
}

/** The reading window. It only ever adds answers as text, never as HTML. */
const READER_PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<style>
  body { margin: 0; font: 16px/1.55 system-ui, "Segoe UI", Roboto, sans-serif; color: #0d1726; background: #fff; }
  header { position: sticky; top: 0; display: flex; flex-wrap: wrap; gap: 8px 12px; align-items: center; padding: 12px 16px; color: #fff; background: #0a1f3d; }
  h1 { flex: 1 1 240px; margin: 0; font-size: 20px; }
  button { min-height: 38px; padding: 0 16px; font: inherit; font-weight: 600; color: #0a1f3d; background: #fff; border: 0; border-radius: 6px; cursor: pointer; }
  button:disabled { opacity: 0.45; cursor: default; }
  main { padding: 4px 16px 28px; }
  .facts { display: flex; flex-wrap: wrap; gap: 6px 8px; margin: 12px 0 0; }
  .facts span { padding: 2px 10px; font-size: 14px; background: #e6ecf5; border-radius: 12px; }
  .facts .flag { font-weight: 600; background: #ffe599; }
  h2 { margin: 24px 0 0; padding-bottom: 4px; font-size: 17px; color: #8c1230; border-bottom: 2px solid #d8dee8; }
  dl { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 12px 20px; margin: 12px 0 0; }
  .long { grid-column: 1 / -1; }
  dt { font-size: 14px; font-weight: 600; color: #445166; }
  dd { margin: 2px 0 0; white-space: pre-wrap; overflow-wrap: anywhere; }
  dd.blank { color: #5b6779; font-style: italic; }
</style>
</head>
<body>
<header><h1 id="name">Loading…</h1><button id="previous" disabled>Previous</button><button id="next" disabled>Next</button></header>
<main id="application"></main>
<script>
  var row = START_ROW;
  var previous = document.getElementById('previous');
  var next = document.getElementById('next');
  var main = document.getElementById('application');
  function make(tag, text, className) {
    var el = document.createElement(tag);
    el.textContent = text;
    if (className) el.className = className;
    return el;
  }
  function load(step) {
    previous.disabled = next.disabled = true;
    google.script.run.withSuccessHandler(show).withFailureHandler(fail).getApplicationForReader(row, step);
  }
  function fail(error) {
    document.getElementById('name').textContent = 'Something went wrong';
    main.textContent = '';
    main.appendChild(make('p', error.message));
  }
  function show(app) {
    row = app.row;
    document.getElementById('name').textContent = app.name + ' (' + app.id + ')';
    main.textContent = '';
    var facts = make('p', '', 'facts');
    [app.status, app.fee, app.submitted].forEach(function (text) { facts.appendChild(make('span', text)); });
    if (app.flags) facts.appendChild(make('span', 'Flags: ' + app.flags, 'flag'));
    main.appendChild(facts);
    app.sections.forEach(function (section) {
      main.appendChild(make('h2', section.title));
      var list = document.createElement('dl');
      section.items.forEach(function (item) {
        var box = make('div', '', (item.label + item.value).length > 80 ? 'long' : '');
        box.appendChild(make('dt', item.label));
        box.appendChild(make('dd', item.value || 'No answer', item.value ? '' : 'blank'));
        list.appendChild(box);
      });
      main.appendChild(list);
    });
    previous.disabled = !app.has_previous;
    next.disabled = !app.has_next;
    window.scrollTo(0, 0);
  }
  previous.onclick = function () { load(-1); };
  next.onclick = function () { load(1); };
  load(0);
</script>
</body>
</html>`;

// ----- Email approved applicants -----

/**
 * Emails everyone whose Status is "Approved" and whose "Approval email" column
 * is blank, copying their parent or guardian. Asks first, then writes today's
 * date in the column so nobody is emailed twice. Menu items run as the person
 * who clicks them, so the emails come from that person's Google account.
 */
function emailApprovedApplicants() {
  const ui = SpreadsheetApp.getUi();
  const config = getSiteConfig_(true);
  const sheet = requireTab_(TAB.applications);
  const data = readRecords_(sheet);
  const emails = data.records.filter(function (r) {
    return r.applicant_id && String(r.status).trim() === 'Approved' && !r.approval_email;
  }).map(function (r) { return approvalEmail_(r, config); });
  const blocked = emails.filter(function (m) { return m.problem; });
  const ready = emails.filter(function (m) { return !m.problem; });
  const today = ready.slice(0, Math.floor(MailApp.getRemainingDailyQuota() / 2)); // two people each
  const describe = function (m) { return '• ' + m.id + ' ' + m.name + ': ' + (m.problem || m.about); };
  const blockedText = blocked.length ? '\n\nCan\'t be emailed yet:\n' + blocked.slice(0, 15).map(describe).join('\n') : '';

  if (!today.length) {
    ui.alert('Gem Boys State', (ready.length
      ? 'Google\'s daily email limit has been reached. Please try again tomorrow.'
      : 'There\'s nobody to email. This emails applicants whose Status is "Approved" and whose "Approval email" column is blank.') + blockedText, ui.ButtonSet.OK);
    return;
  }
  let question = today.slice(0, 15).map(describe).join('\n');
  if (today.length > 15) question += '\n…and ' + (today.length - 15) + ' more';
  if (today.length < ready.length) question += '\n\nGoogle only allows this many more emails today. Run this again tomorrow for the other ' + (ready.length - today.length) + '.';
  if (!certificateLink_()) question += '\n\nThe birth certificate form isn\'t set up yet, so these emails won\'t ask for a birth certificate (SETUP.md, step 10).';
  question += '\n\nThese come from the Google account you\'re signed in to now. Replies go to ' + config.program_email + '.';
  const title = 'Email ' + (today.length === 1 ? 'this approved applicant and their parent?' : 'these ' + today.length + ' approved applicants and their parents?');
  if (ui.alert(title, question + blockedText, ui.ButtonSet.YES_NO) !== ui.Button.YES) return;

  let sent = 0;
  const failed = [];
  today.forEach(function (m) {
    try {
      emailFamily_(m.to, m.cc, m.subject, m.body, config);
      sheet.getRange(m.row, data.map.approval_email).setValue(new Date());
      sent += 1;
    } catch (err) {
      failed.push('• ' + m.id + ' ' + m.name + ': ' + err.message);
    }
  });
  ui.alert('Gem Boys State', sent + (sent === 1 ? ' applicant' : ' applicants') + ' emailed.' +
    (failed.length ? '\n\nNot sent:\n' + failed.join('\n') : ''), ui.ButtonSet.OK);
}

/** The right approval email for one applicant, or what's stopping it. */
function approvalEmail_(record, config) {
  const templates = config.application.emails;
  const tokens = familyTokens_(record, record.applicant_id, config);
  let body = templates.approval_body_help;
  let about = 'goes to their Post for an interview';
  let problem = '';
  if (String(record.fee).trim() === 'Paid by family') {
    body = templates.approval_body_paid;
    about = 'already paid, so they\'re confirmed';
  } else if (String(record.payment_choice).trim() === PAYING.self) {
    body = templates.approval_body_self_pay;
    about = 'gets the payment link';
    if (!config.payment_url) problem = 'the payment link isn\'t set up yet (site-details.yaml, section 14)';
  }
  const to = String(record.email || '').trim();
  if (!EMAIL_PATTERN.test(to)) problem = 'their email address doesn\'t look right';
  return {
    row: record._row,
    id: String(record.applicant_id),
    name: (record.first_name + ' ' + record.last_name).trim(),
    about: about,
    problem: problem,
    to: to,
    cc: EMAIL_PATTERN.test(String(record.parent_email || '').trim()) ? String(record.parent_email).trim() : '',
    subject: fillTemplate_(templates.approval_subject, tokens),
    body: fillTemplate_(addCertificateSection_(body, templates, tokens), tokens),
  };
}

/**
 * The private birth certificate form's address, or '' if it isn't set. It's
 * kept in Script Properties, never on the website or GitHub, which are public.
 */
function certificateLink_() {
  const link = String(PropertiesService.getScriptProperties().getProperty('BC_FORM_LINK') || '').trim();
  return /^https:\/\/(forms\.gle|docs\.google\.com\/forms)\/\S+$/.test(link) ? link : '';
}

/** Fills in {birth_certificate_section}, or takes it out if there's no link to send. */
function addCertificateSection_(body, templates, tokens) {
  const link = certificateLink_();
  let section = '';
  if (link && templates.birth_certificate_section) {
    section = fillTemplate_(templates.birth_certificate_section, Object.assign({ birth_certificate_link: link }, tokens)) + '\n\n';
  }
  return String(body).replace(/\{birth_certificate_section\}\s*/, function () { return section; });
}

// ----- Send missing confirmations -----

/**
 * Sends the confirmation emails that didn't go out, usually because Google's
 * daily limit had been reached. The Flags column says whose they are: the
 * student's, the parent's, or both.
 */
function sendMissingConfirmations() {
  const config = getSiteConfig_(true);
  const sheet = requireTab_(TAB.applications);
  const data = readRecords_(sheet);
  let sent = 0;
  let left = 0;
  data.records.forEach(function (r) {
    const flags = String(r.flags).split('; ');
    const missed = Object.keys(NOT_EMAILED).filter(function (who) { return flags.indexOf(NOT_EMAILED[who]) !== -1; });
    if (!r.applicant_id || !missed.length) return;
    const failed = sendConfirmations_(r, r.applicant_id, config, missed);
    const done = missed.filter(function (who) { return failed.indexOf(who) === -1; }).map(function (who) { return NOT_EMAILED[who]; });
    if (done.length) {
      sheet.getRange(r._row, data.map.flags).setValue(flags.filter(function (flag) { return done.indexOf(flag) === -1; }).join('; '));
    }
    sent += done.length;
    left += failed.length;
  });
  notify_(!sent && !left ? 'Every confirmation email has been sent.'
    : sent + (sent === 1 ? ' email' : ' emails') + ' sent.' +
      (left ? '\n\n' + left + ' couldn\'t be sent. If Google\'s daily email limit has been reached, try again tomorrow. Otherwise, check the email address.' : ''));
}

// ----- Posts: copy the list from the tracker -----
// Staff keep the list of Posts and schools in a separate tracker Sheet. Its
// address is private, so it's saved in Script Properties, never in this file.
// Nothing about a student is ever written to the tracker.

const TRACKER = { property: 'TRACKER_ID', posts: 'Legion Posts', schools: 'Schools' };

/**
 * Copies every Post, and each school's nearest Post, from the tracker. Posts
 * are matched by number: the tracker's details replace what's here, new Posts
 * are added, and the Notes column and any other Posts are left alone.
 */
function updatePostsFromTracker() {
  const postSheet = requireTab_(TAB.posts);
  const schoolSheet = requireTab_(TAB.schools);
  const tracker = openTracker_();
  if (!tracker) return;
  let posts;
  let schools;
  try {
    posts = readTracker_(tracker, TRACKER.posts, {
      name: 'post', town: 'town', county: 'county', commander: 'commander', other: 'other contact',
      phone: 'phone', email: 'email', referrals: 'use for referrals',
    });
    schools = readTracker_(tracker, TRACKER.schools, {
      school: 'school', city: 'city', county: 'county', nearest_post: 'nearest legion post',
    });
  } catch (err) {
    notify_('Nothing was changed.\n\n' + err.message);
    return;
  }
  const numbered = posts.filter(function (p) { return /\d+\s*$/.test(p.name); }).map(function (p) {
    const commander = p.commander && p.commander.indexOf('(') === -1 ? p.commander + ' (Commander)' : p.commander;
    return {
      post_number: String(Number(p.name.match(/(\d+)\s*$/)[1])),
      town: p.town, county: p.county, phone: p.phone, email: p.email, referrals: p.referrals,
      contact_name: [commander, p.other].filter(Boolean).join('; '),
    };
  });
  if (!numbered.length || !schools.length) {
    notify_('Nothing was changed. The tracker\'s "' + (numbered.length ? TRACKER.schools : TRACKER.posts) + '" tab looks empty.');
    return;
  }

  const current = readRecords_(postSheet);
  requireColumn_(current.map, 'referrals');
  const rowOf = {};
  let lastRow = 1;
  current.records.forEach(function (p) {
    const number = postNumber_(p.post_number);
    if (number && !rowOf[number]) rowOf[number] = p._row;
    lastRow = Math.max(lastRow, p._row);
  });
  const inTracker = {};
  let added = 0;
  numbered.forEach(function (p) {
    inTracker[p.post_number] = true;
    if (rowOf[p.post_number]) return;
    lastRow += 1;
    rowOf[p.post_number] = lastRow;
    added += 1;
  });
  Object.keys(numbered[0]).forEach(function (key) {
    const range = postSheet.getRange(2, current.map[key], lastRow - 1, 1);
    const values = range.getValues();
    numbered.forEach(function (p) { values[rowOf[p.post_number] - 2][0] = escapeForSheet_(p[key]); });
    range.setValues(values);
  });

  // The Schools tab is only a copy, so it's replaced each time.
  const schoolMap = columnMap_(schoolSheet);
  const oldRows = schoolSheet.getLastRow() - 1;
  Object.keys(schools[0]).forEach(function (key) {
    requireColumn_(schoolMap, key);
    if (oldRows > 0) schoolSheet.getRange(2, schoolMap[key], oldRows, 1).clearContent();
    schoolSheet.getRange(2, schoolMap[key], schools.length, 1).setValues(schools.map(function (s) { return [escapeForSheet_(s[key])]; }));
  });

  const useful = numbered.filter(takesReferrals_);
  const noEmail = useful.filter(function (p) { return !postEmails_(p).length; });
  const extra = Object.keys(rowOf).filter(function (number) { return !inTracker[number]; });
  notify_(numbered.length + ' Posts (' + added + ' new) and ' + schools.length + ' schools copied from the tracker.\n\n' +
    useful.length + ' Posts take referrals. ' + noEmail.length + ' of those have no email address' +
    (noEmail.length ? ': ' + noEmail.map(describePost_).join(', ') : '') + '.' +
    (extra.length ? '\n\nOn the Posts tab but not in the tracker, and left alone: Post ' + extra.join(', Post ') + '.' : '') +
    '\n\nTo change a Post\'s details, edit the tracker and run this again.');
}

/** Opens the tracker, asking for its address the first time or if it won't open. */
function openTracker_() {
  const properties = PropertiesService.getScriptProperties();
  const open = function (id) {
    try { return id ? SpreadsheetApp.openById(id) : null; } catch (err) { return null; }
  };
  const saved = properties.getProperty(TRACKER.property);
  const tracker = open(saved);
  if (tracker) return tracker;

  const ui = SpreadsheetApp.getUi();
  const answer = ui.prompt('Connect the tracker of Posts and schools',
    (saved ? 'The saved tracker won\'t open. ' : '') + 'Paste the tracker Sheet\'s web address. It has to be shared with the Google account you\'re using now.',
    ui.ButtonSet.OK_CANCEL);
  if (answer.getSelectedButton() !== ui.Button.OK) return null;
  const match = String(answer.getResponseText()).match(/\/spreadsheets\/(?:u\/\d+\/)?d\/([\w-]+)/);
  const found = match ? open(match[1]) : null;
  if (!found) {
    notify_('That tracker didn\'t open. Check that you pasted the whole address, and that the tracker is shared with this Google account as a Viewer.');
    return null;
  }
  properties.setProperty(TRACKER.property, match[1]);
  return found;
}

/** Rows of a tracker tab, with its columns found by how their titles begin. */
function readTracker_(tracker, tabName, columns) {
  const sheet = tracker.getSheetByName(tabName);
  if (!sheet) throw new Error('The tracker has no "' + tabName + '" tab.');
  const rows = sheet.getDataRange().getDisplayValues();
  const titles = rows[0].map(function (t) { return t.trim().toLowerCase(); });
  const at = {};
  Object.keys(columns).forEach(function (key) {
    at[key] = titles.indexOf(columns[key]);
    if (at[key] === -1) at[key] = titles.findIndex(function (t) { return t.indexOf(columns[key]) === 0; });
    if (at[key] === -1) throw new Error('The tracker\'s "' + tabName + '" tab has no "' + columns[key] + '" column.');
  });
  const first = Object.keys(columns)[0];
  return rows.slice(1).map(function (row) {
    const record = {};
    Object.keys(at).forEach(function (key) { record[key] = row[at[key]].trim(); });
    return record;
  }).filter(function (record) { return record[first]; });
}

// ----- Posts: suggest one for each approved student -----

/**
 * Fills in "Assigned Post" where it's blank, for approved applicants who asked
 * for help with the fee. When it can't tell which Post is right, it leaves the
 * cell blank with a note listing the choices.
 */
function suggestPosts() {
  const posts = readRecords_(requireTab_(TAB.posts)).records.filter(function (p) { return postNumber_(p.post_number); });
  if (!posts.length) {
    notify_('The Posts tab is empty. Choose Boys State → Update Posts from the tracker first.');
    return;
  }
  const schools = readRecords_(requireTab_(TAB.schools)).records;
  const sheet = requireTab_(TAB.applications);
  const apps = readRecords_(sheet);
  let filled = 0;
  let needChoice = 0;
  apps.records.filter(needsPost_).forEach(function (a) {
    if (postNumber_(a.assigned_post)) return;
    const choice = choosePost_(a, posts, schools);
    const cell = sheet.getRange(a._row, apps.map.assigned_post);
    if (choice.post) {
      cell.setValue(postNumber_(choice.post.post_number)).setNote('Suggested: ' + choice.why);
      filled += 1;
    } else {
      cell.setNote(choice.why);
      needChoice += 1;
    }
  });
  notify_(filled || needChoice
    ? filled + ' filled in. Check them, and change any that aren\'t right.\n' +
      needChoice + ' need you to choose. The note on each blank Assigned Post cell says why.'
    : 'Nobody needs a Post right now. This looks for applicants whose Status is "Approved", who asked for help with the fee, whose Fee is "Pending", and whose Assigned Post is blank.');
}

/** Approved, asked for help, and still counting on a Post to pay. */
function needsPost_(a) {
  return Boolean(a.applicant_id) && String(a.status).trim() === 'Approved' &&
    String(a.payment_choice).trim() === PAYING.help && ['', 'Pending'].indexOf(String(a.fee).trim()) !== -1;
}

/**
 * Which Post fits this applicant? Tries the Post they named, then their
 * school's nearest Post, then the only Post in their town, then the only one
 * in their county. Returns { post, why }, with no post if staff should choose.
 */
function choosePost_(applicant, allPosts, schools) {
  const posts = allPosts.filter(takesReferrals_);
  const reachable = function (p) { return postEmails_(p).length > 0; };
  const list = function (options) {
    return options.map(function (p) { return describePost_(p) + (reachable(p) ? '' : ', no email'); }).join('; ');
  };
  // A Post without an email address is left for staff, who may want to phone it.
  const settle = function (post, why) {
    return reachable(post) ? { post: post, why: why } : { post: null, why: why + ' It has no email address, so phone them or pick another Post.' };
  };

  const wanted = String(applicant.preferred_post || '').trim();
  if (wanted) {
    const number = postNumber_(wanted);
    const wantedText = ' ' + normalizeTown_(wanted) + ' ';
    const named = posts.filter(function (p) {
      const town = normalizeTown_(p.town);
      return number ? postNumber_(p.post_number) === number : town && wantedText.indexOf(' ' + town + ' ') !== -1;
    });
    if (named.length === 1) return settle(named[0], 'they asked for ' + describePost_(named[0]) + '.');
  }

  const school = findSchool_(applicant, schools);
  if (school) {
    // Like "Boise Post 136 (~4 mi); also Boise Post 2 (same distance)", or
    // "... No contacts on file for it; nearest Post with contacts: ..."
    const parts = String(school.nearest_post).split(/nearest Post with contacts:/i);
    const find = function (text) {
      return (String(text || '').match(/\bPost \d+/g) || []).map(function (name) {
        return posts.filter(function (p) { return postNumber_(p.post_number) === postNumber_(name); })[0];
      }).filter(Boolean);
    };
    const nearest = find(parts[0]);
    const withEmail = nearest.filter(reachable);
    if (withEmail.length === 1) return { post: withEmail[0], why: describePost_(withEmail[0]) + ' is the nearest Post to ' + school.school + '.' };
    const options = withEmail.length ? withEmail : nearest.concat(find(parts[1]));
    if (options.length) {
      return { post: null, why: (withEmail.length ? 'These Posts are equally near ' + school.school : 'The nearest Post to ' + school.school + ' has no email address. Choices') + ': ' + list(options) + '. Pick one.' };
    }
  }

  const town = normalizeTown_(applicant.city);
  const inTown = town ? posts.filter(function (p) { return normalizeTown_(p.town) === town; }) : [];
  if (inTown.length === 1) return settle(inTown[0], describePost_(inTown[0]) + ' is the only Post in ' + applicant.city + '.');
  const county = normalizeCounty_(applicant.county);
  const inCounty = county ? posts.filter(function (p) { return normalizeCounty_(p.county) === county; }) : [];
  if (inCounty.length === 1) return settle(inCounty[0], describePost_(inCounty[0]) + ' is the only Post in ' + applicant.county + ' County.');
  const options = inTown.length ? inTown : inCounty;
  const unknown = school ? '' : 'Their school isn\'t in the tracker. ';
  return { post: null, why: unknown + (options.length
    ? 'Posts in ' + (inTown.length ? applicant.city : applicant.county + ' County') + ': ' + list(options) + '. Pick one.'
    : 'No Posts are listed for ' + (county ? applicant.county + ' County' : 'this address') + '. Pick the nearest one.') };
}

/**
 * The applicant's school on the Schools tab. Some names there end with a town,
 * like "Timberline High School (Boise)". If two schools share a name, the
 * applicant's county decides, and if that doesn't settle it, neither is used.
 */
function findSchool_(applicant, schools) {
  const simple = function (name) { return normalizeSchool_(name).replace(/\b(jr|junior)\b/g, ' ').replace(/\s+/g, ' ').trim(); };
  const wanted = simple(applicant.high_school);
  if (!wanted) return null;
  const same = schools.filter(function (s) {
    return simple(s.school) === wanted || simple(String(s.school).replace(/\(.*$/, '')) === wanted;
  });
  if (same.length < 2) return same[0] || null;
  const near = same.filter(function (s) { return normalizeCounty_(s.county) === normalizeCounty_(applicant.county); });
  return near.length === 1 ? near[0] : null;
}

function takesReferrals_(post) {
  return String(post.referrals || '').trim().toLowerCase() !== 'no';
}

/** Every address in a Post's Email cell, like "a@x.com; b@y.com (Post)". */
function postEmails_(post) {
  const seen = {};
  return String(post.email || '').split(/[\s;,]+/).filter(function (address) {
    const key = address.toLowerCase();
    if (!EMAIL_PATTERN.test(address) || seen[key]) return false;
    seen[key] = true;
    return true;
  });
}

// ----- Posts: email them about their students -----

/**
 * Emails each Post about the approved students assigned to it, all in one
 * message. Asks first. Then each student's Status becomes "Sent to Post" and
 * "Post emailed" gets the date, so nobody is sent twice. The email has contact
 * details only: never health answers, birth dates, or essays.
 */
function emailPostsAboutStudents() {
  const ui = SpreadsheetApp.getUi();
  const config = getSiteConfig_(true);
  const templates = config.application.emails;
  if (!templates.post_subject || !templates.post_body) {
    notify_('The website doesn\'t have the wording for this email yet. Publish the newest version of the website, then try again.');
    return;
  }
  const sheet = requireTab_(TAB.applications);
  const data = readRecords_(sheet);
  requireColumn_(data.map, 'post_emailed');
  const posts = {};
  readRecords_(requireTab_(TAB.posts)).records.forEach(function (p) {
    const number = postNumber_(p.post_number);
    if (number && !posts[number]) posts[number] = p;
  });

  const blocked = [];
  const groups = {};
  data.records.filter(function (a) { return needsPost_(a) && !a.post_emailed; }).forEach(function (a) {
    const number = postNumber_(a.assigned_post);
    const post = posts[number];
    let problem = '';
    if (String(a.parent_post_ok).trim() !== 'Yes') problem = 'their parent hasn\'t agreed to share their information with a Post';
    else if (!number) problem = 'no Assigned Post yet';
    else if (!post) problem = 'Post ' + number + ' isn\'t on the Posts tab';
    else if (!takesReferrals_(post)) problem = describePost_(post) + ' doesn\'t take referrals';
    else if (!postEmails_(post).length) problem = describePost_(post) + ' has no email address';
    else if (!a.approval_email) problem = 'email the family first (Email approved applicants)';
    if (problem) {
      blocked.push('• ' + a.applicant_id + ' ' + applicantName_(a) + ': ' + problem);
      return;
    }
    if (!groups[number]) groups[number] = { post: post, to: postEmails_(post), students: [] };
    groups[number].students.push(a);
  });
  const more = function (lines) { return lines.slice(0, 15).join('\n') + (lines.length > 15 ? '\n…and ' + (lines.length - 15) + ' more' : ''); };
  const blockedText = blocked.length ? '\n\nCan\'t be sent yet:\n' + more(blocked) : '';

  // Google counts every address toward the daily limit.
  const ready = Object.keys(groups).map(function (number) { return groups[number]; });
  let room = MailApp.getRemainingDailyQuota();
  const today = ready.filter(function (g) {
    if (g.to.length > room) return false;
    room -= g.to.length;
    return true;
  });
  if (!today.length) {
    ui.alert('Gem Boys State', (ready.length
      ? 'Google\'s daily email limit has been reached. Please try again tomorrow.'
      : 'There are no Posts to email. This looks for approved students with an Assigned Post who asked for help with the fee.') + blockedText, ui.ButtonSet.OK);
    return;
  }
  let question = more(today.map(function (g) { return '• ' + describePost_(g.post) + ', ' + g.to.join(', ') + ': ' + g.students.map(applicantName_).join(', '); }));
  if (today.length < ready.length) question += '\n\nGoogle\'s daily email limit leaves out ' + (ready.length - today.length) + ' more. Run this again tomorrow.';
  question += '\n\nEach email has the student\'s name, school, phone, and email, and their parent\'s. It comes from the Google account you\'re signed in to now. Replies go to ' + config.program_email + '.';
  if (ui.alert(today.length === 1 ? 'Email this Post?' : 'Email these ' + today.length + ' Posts?', question + blockedText, ui.ButtonSet.YES_NO) !== ui.Button.YES) return;

  let sent = 0;
  const failed = [];
  today.forEach(function (g) {
    try {
      const tokens = { post_name: describePost_(g.post), students: g.students.map(studentForPost_).join('\n\n') };
      MailApp.sendEmail({
        to: g.to.join(','),
        subject: fillTemplate_(templates.post_subject, tokens),
        body: fillTemplate_(templates.post_body, tokens),
        name: config.program_name || 'Gem Boys State',
        replyTo: config.program_email,
      });
    } catch (err) {
      failed.push('• ' + describePost_(g.post) + ': ' + err.message);
      return;
    }
    sent += 1;
    g.students.forEach(function (a) {
      sheet.getRange(a._row, data.map.post_emailed).setValue(new Date());
      sheet.getRange(a._row, data.map.status).setValue('Sent to Post');
    });
  });
  ui.alert('Gem Boys State', sent + (sent === 1 ? ' Post' : ' Posts') + ' emailed.' +
    (failed.length ? '\n\nNot sent:\n' + more(failed) : ''), ui.ButtonSet.OK);
}

/** What a Post is told about one student. Add nothing private here. */
function studentForPost_(a) {
  return [
    applicantName_(a) + ' (' + a.applicant_id + ')',
    '  School: ' + a.high_school,
    '  Phone: ' + a.phone,
    '  Email: ' + a.email,
    '  Parent or guardian: ' + a.parent_name,
    '  Their phone: ' + a.parent_phone,
    '  Their email: ' + a.parent_email,
  ].join('\n');
}

// ----- Suggest sponsor matches -----
// Nothing here assigns a sponsor on its own. "Suggest sponsor matches" only
// writes suggestions, and staff choose which ones to assign.

/**
 * For approved applicants whose Fee is "Needs sponsor" (their Post can't or
 * won't pay) and who asked for help, finds an unassigned sponsorship: same high school first, then
 * same county, then "Anywhere". Oldest applications and sponsorships go first.
 */
function suggestSponsorMatches() {
  const config = getSiteConfig_(false);
  const appsSheet = requireTab_(TAB.applications);
  const sponsorSheet = requireTab_(TAB.sponsorships);
  const matchSheet = requireTab_(TAB.matches);

  const prepared = prepareSponsorships_(sponsorSheet, config);
  const applicants = readRecords_(appsSheet).records.filter(function (a) {
    const fee = String(a.fee || '').trim();
    return a.applicant_id && ['Approved', 'Sent to Post', 'Interviewed'].indexOf(String(a.status).trim()) !== -1 && fee === 'Needs sponsor' &&
      String(a.payment_choice).trim() !== PAYING.self;
  });
  const sponsorships = readRecords_(sponsorSheet).records.filter(function (s) { return s.sponsorship_id; });
  const suggestions = computeMatches_(applicants, sponsorships);

  const map = columnMap_(matchSheet);
  if (matchSheet.getLastRow() > 1) {
    matchSheet.getRange(2, 1, matchSheet.getLastRow() - 1, matchSheet.getLastColumn()).clearContent();
  }
  if (suggestions.length) {
    const width = matchSheet.getLastColumn();
    const rows = suggestions.map(function (s) {
      const row = [];
      for (let i = 0; i < width; i += 1) row.push('');
      Object.keys(s).forEach(function (key) { if (map[key]) row[map[key] - 1] = escapeForSheet_(s[key]); });
      return row;
    });
    matchSheet.getRange(2, 1, rows.length, width).setValues(rows);
  }

  const matched = suggestions.filter(function (s) { return s.sponsorship_id; }).length;
  const unmatched = suggestions.length - matched;
  const lines = [
    matched + (matched === 1 ? ' suggested match is' : ' suggested matches are') + ' on the "' + TAB.matches + '" tab.',
    unmatched + (unmatched === 1 ? ' applicant has' : ' applicants have') + ' no matching sponsorship yet.',
  ];
  if (prepared.changes.length) lines.push('', 'I also filled in missing IDs and details on ' + prepared.changes.length + ' Sponsorships cell(s).');
  if (prepared.problems.length) lines.push('', 'Please check these sponsorships:', prepared.problems.join('\n'));
  lines.push('', 'To assign one, select its row on the Match suggestions tab, then choose Boys State → Assign selected match.');
  matchSheet.activate();
  notify_(lines.join('\n'));
}

/**
 * Fills in what staff usually leave blank when copying from Zeffy: the
 * Sponsorship ID, the number of delegates, a clean designation type, and the
 * status. Returns what changed and anything that needs a person to look at it.
 */
function prepareSponsorships_(sheet, config) {
  const data = readRecords_(sheet);
  const result = fillSponsorshipDefaults_(data.records, config.sponsorship.id_prefix, Number(config.sponsorship.delegate_price) || 500);
  result.changes.forEach(function (change) {
    sheet.getRange(change.row, data.map[change.key]).setValue(change.value);
  });
  return result;
}

/** The part of prepareSponsorships_ that doesn't touch the Sheet. */
function fillSponsorshipDefaults_(records, prefix, price) {
  const changes = [];
  const problems = [];
  let highest = highestNumber_(records.map(function (r) { return r.sponsorship_id; }), prefix);
  records.forEach(function (r) {
    const hasData = String(r.sponsor_name || '').trim() !== '' || parseAmount_(r.amount) > 0;
    if (!hasData) return;
    const label = r.sponsorship_id || r.sponsor_name || ('row ' + r._row);
    if (!String(r.sponsorship_id || '').trim()) {
      highest += 1;
      r.sponsorship_id = prefix + pad_(highest, 3);
      changes.push({ row: r._row, key: 'sponsorship_id', value: r.sponsorship_id });
    }
    if (!(Number(r.delegates) > 0)) {
      r.delegates = Math.max(1, Math.floor(parseAmount_(r.amount) / price));
      changes.push({ row: r._row, key: 'delegates', value: r.delegates });
    }
    const type = classifyDesignation_(r.designation_type);
    if (!type) {
      problems.push('• ' + label + ': "' + r.designation_type + '" isn\'t County, High school, or Anywhere.');
    } else if (type !== r.designation_type) {
      r.designation_type = type;
      changes.push({ row: r._row, key: 'designation_type', value: type });
    }
    if ((type === 'County' || type === 'High school') && !String(r.designation_value || '').trim()) {
      problems.push('• ' + label + ' is for a specific ' + type.toLowerCase() + ', but doesn\'t say which one.');
    }
    if (!String(r.status || '').trim()) {
      r.status = remainingCapacity_(r) === 0 ? 'Assigned' : 'Unassigned';
      changes.push({ row: r._row, key: 'status', value: r.status });
    }
  });
  return { changes: changes, problems: problems };
}

/** Pairs each applicant with the best available sponsorship. */
function computeMatches_(applicants, sponsorships) {
  const pool = sponsorships
    .filter(function (s) { return String(s.status || '').trim() !== 'Assigned' && remainingCapacity_(s) > 0; })
    .map(function (s) {
      return {
        s: s,
        left: remainingCapacity_(s),
        type: classifyDesignation_(s.designation_type),
        school: normalizeSchool_(s.designation_value),
        county: normalizeCounty_(s.designation_value),
      };
    })
    .sort(function (a, b) { return oldestFirst_(a.s.date, a.s._row, b.s.date, b.s._row); });

  return applicants.slice()
    .sort(function (a, b) { return oldestFirst_(a.submitted, a._row, b.submitted, b._row); })
    .map(function (a) {
      const school = normalizeSchool_(a.high_school);
      const county = normalizeCounty_(a.county);
      const find = function (test) { return pool.filter(function (p) { return p.left > 0 && test(p); })[0] || null; };
      let pick = school ? find(function (p) { return p.type === 'High school' && p.school === school; }) : null;
      let why = 'Same high school';
      if (!pick && county) { pick = find(function (p) { return p.type === 'County' && p.county === county; }); why = 'Same county'; }
      if (!pick) { pick = find(function (p) { return p.type === 'Anywhere'; }); why = 'Wherever needed most'; }
      if (pick) pick.left -= 1;
      return {
        applicant_id: a.applicant_id,
        applicant_name: applicantName_(a),
        high_school: a.high_school || '',
        county: a.county || '',
        sponsorship_id: pick ? pick.s.sponsorship_id : '',
        sponsor_name: pick ? (pick.s.sponsor_name || '') : '',
        match_type: pick ? why : 'No sponsorship available yet',
        designation: pick ? describeDesignation_(pick.s) : '',
        result: '',
      };
    });
}

/**
 * Assigns the suggestion(s) selected on the Match suggestions tab. The
 * applicant's row gets the sponsor's name and "Paid by sponsor"; the
 * sponsor's row gets the delegate's name and ID. Asks first.
 */
function assignSelectedMatch() {
  const ss = getSpreadsheet_();
  const ui = SpreadsheetApp.getUi();
  const sheet = ss.getActiveSheet();
  if (sheet.getName() !== TAB.matches) {
    ui.alert('Gem Boys State', 'First go to the "' + TAB.matches + '" tab and click the row (or rows) you want to assign.', ui.ButtonSet.OK);
    return;
  }
  const selection = sheet.getActiveRange();
  const first = Math.max(2, selection.getRow());
  const last = selection.getLastRow();
  const matchMap = columnMap_(sheet);
  const picks = [];
  if (last >= first) {
    const values = sheet.getRange(first, 1, last - first + 1, sheet.getLastColumn()).getValues();
    values.forEach(function (row, i) {
      const get = function (key) { return matchMap[key] ? String(row[matchMap[key] - 1] || '').trim() : ''; };
      if (get('applicant_id') && get('sponsorship_id') && get('result').indexOf('Assigned') !== 0) {
        picks.push({
          row: first + i,
          applicant_id: get('applicant_id'),
          sponsorship_id: get('sponsorship_id'),
          applicant_name: get('applicant_name'),
          sponsor_name: get('sponsor_name'),
        });
      }
    });
  }
  if (!picks.length) {
    ui.alert('Gem Boys State', 'There\'s nothing to assign in the selected rows. Pick rows that have a Sponsorship ID and haven\'t been assigned yet.', ui.ButtonSet.OK);
    return;
  }
  const list = picks.map(function (p) {
    return '• ' + p.applicant_id + ' (' + p.applicant_name + ')  ←  ' + p.sponsorship_id + ' (' + p.sponsor_name + ')';
  }).join('\n');
  if (ui.alert('Assign ' + (picks.length === 1 ? 'this sponsorship' : 'these sponsorships') + '?', list, ui.ButtonSet.YES_NO) !== ui.Button.YES) return;

  const lock = LockService.getDocumentLock();
  if (!lock.tryLock(30000)) {
    ui.alert('Gem Boys State', 'Someone else is updating the Sheet. Please try again in a minute.', ui.ButtonSet.OK);
    return;
  }
  let outcomes;
  try {
    const appsSheet = requireTab_(TAB.applications);
    const sponsorSheet = requireTab_(TAB.sponsorships);
    const apps = readRecords_(appsSheet);
    const sponsors = readRecords_(sponsorSheet);
    outcomes = applyAssignments_(picks, indexBy_(apps.records, 'applicant_id'), indexBy_(sponsors.records, 'sponsorship_id'));
    const stamp = Utilities.formatDate(new Date(), TIME_ZONE, 'MMM d, yyyy');
    outcomes.forEach(function (o) {
      if (o.ok) {
        ['sponsorship_id', 'sponsor_name', 'fee'].forEach(function (key) {
          appsSheet.getRange(o.applicant._row, apps.map[key]).setValue(escapeForSheet_(o.applicant[key]));
        });
        ['assigned_applicants', 'delegate_names', 'status'].forEach(function (key) {
          sponsorSheet.getRange(o.sponsorship._row, sponsors.map[key]).setValue(escapeForSheet_(o.sponsorship[key]));
        });
      }
      sheet.getRange(o.pick.row, matchMap.result).setValue(o.ok ? 'Assigned ' + stamp : 'Not assigned: ' + o.reason);
    });
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
  const done = outcomes.filter(function (o) { return o.ok; }).length;
  const skipped = outcomes.filter(function (o) { return !o.ok; });
  let message = done + ' assigned.';
  if (skipped.length) {
    message += '\n\nNot assigned:\n' + skipped.map(function (o) { return '• ' + o.pick.applicant_id + ': ' + o.reason; }).join('\n');
  }
  ui.alert('Gem Boys State', message, ui.ButtonSet.OK);
}

/**
 * The part of assignSelectedMatch that doesn't touch the Sheet: checks each
 * pick is still valid and updates the applicant and sponsorship records.
 */
function applyAssignments_(picks, appsById, sponsorsById) {
  return picks.map(function (pick) {
    const applicant = appsById[pick.applicant_id];
    const sponsorship = sponsorsById[pick.sponsorship_id];
    if (!applicant) return { pick: pick, ok: false, reason: 'that Applicant ID isn\'t on the Applications tab' };
    if (!sponsorship) return { pick: pick, ok: false, reason: 'that Sponsorship ID isn\'t on the Sponsorships tab' };
    const fee = String(applicant.fee || '').trim();
    if (!fee || fee === 'Pending') return { pick: pick, ok: false, reason: 'their Post may still pay. If it can\'t, set Fee to "Needs sponsor" first' };
    if (fee !== 'Needs sponsor') return { pick: pick, ok: false, reason: 'the fee is already covered (' + fee + ')' };
    if (remainingCapacity_(sponsorship) < 1) return { pick: pick, ok: false, reason: 'that sponsorship is already fully assigned' };

    const ids = assignedList_(sponsorship);
    ids.push(applicant.applicant_id);
    sponsorship.assigned_applicants = ids.join(', ');
    sponsorship.delegate_names = [sponsorship.delegate_names, applicantName_(applicant)].filter(Boolean).join(', ');
    sponsorship.status = remainingCapacity_(sponsorship) === 0 ? 'Assigned' : 'Unassigned';
    applicant.sponsorship_id = sponsorship.sponsorship_id;
    applicant.sponsor_name = sponsorship.sponsor_name || '';
    applicant.fee = 'Paid by sponsor';
    return { pick: pick, ok: true, applicant: applicant, sponsorship: sponsorship };
  });
}

// ----- Check the website connection -----

function checkWebsiteConnection() {
  try {
    const config = getSiteConfig_(true);
    const app = config.application;
    notify_('Connected to ' + config.site + '.\n\n' +
      'The application is ' + (isApplicationOpen_(app, new Date(), 0) ? 'OPEN' : 'CLOSED') + ' and has ' + app.questions.length + ' questions.\n' +
      'Applicant IDs look like ' + app.id_prefix + '0001.\n' +
      'Alerts about new applications go to ' + (config.staff_email || config.program_email) + '.\n' +
      'When families reply to an email, it goes to ' + config.program_email + '.\n' +
      'The link for families to pay the fee is ' + (config.payment_url ? 'set up' : 'not set up yet') + '.\n' +
      'The link to the birth certificate form is ' + (certificateLink_() ? 'set up' : 'not set up yet') + '.\n' +
      'The tracker of Posts and schools is ' + (PropertiesService.getScriptProperties().getProperty(TRACKER.property) ? 'connected' : 'not connected yet') + '.\n' +
      'Emails go out from this Google account. It can email ' + MailApp.getRemainingDailyQuota() + ' more people today.');
  } catch (err) {
    notify_('Couldn\'t reach the website.\n\n' + err.message);
  }
}

// ----- Small helpers -----

function applicantName_(record) {
  return [record.first_name, record.last_name].filter(Boolean).join(' ');
}

/** "Boise High School", "Boise HS", and "Boise High" all become "boise". */
function normalizeSchool_(name) {
  return String(name || '').toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\b(the|senior|high|school|hs|sr)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** "Ada County" and "ada" both become "ada". */
function normalizeCounty_(name) {
  return String(name || '').toLowerCase().replace(/\bcounty\b/g, ' ').replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
}

function normalizeTown_(name) {
  return String(name || '').toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Turns whatever was copied from Zeffy into County, High school, or Anywhere. */
function classifyDesignation_(value) {
  const text = String(value || '').trim().toLowerCase();
  if (!text || text.indexOf('anywhere') >= 0 || text.indexOf('needed') >= 0) return 'Anywhere';
  if (text.indexOf('school') >= 0) return 'High school';
  if (text.indexOf('county') >= 0) return 'County';
  return null;
}

function describeDesignation_(s) {
  const type = classifyDesignation_(s.designation_type) || s.designation_type;
  return type === 'Anywhere' ? 'Wherever needed most' : type + ': ' + (s.designation_value || '?');
}

function assignedList_(sponsorship) {
  return String(sponsorship.assigned_applicants || '').split(/[\s,;]+/).filter(Boolean);
}

/** How many more delegates this sponsorship can cover. */
function remainingCapacity_(sponsorship) {
  const total = Number(sponsorship.delegates) > 0 ? Math.floor(Number(sponsorship.delegates)) : 1;
  return Math.max(0, total - assignedList_(sponsorship).length);
}

function parseAmount_(value) {
  if (typeof value === 'number') return value;
  return parseFloat(String(value || '').replace(/[^0-9.]/g, '')) || 0;
}

function postNumber_(value) {
  const m = String(value === null || value === undefined ? '' : value).match(/\d+/);
  return m ? String(Number(m[0])) : '';
}

function describePost_(post) {
  return 'Post ' + post.post_number + (post.town ? ' (' + post.town + ')' : '');
}

function indexBy_(records, key) {
  const index = {};
  records.forEach(function (r) { if (r[key]) index[String(r[key]).trim()] = r; });
  return index;
}

/** Sort comparison: oldest date first, blank dates last, then by row. */
function oldestFirst_(dateA, rowA, dateB, rowB) {
  const time = function (d) {
    const t = d instanceof Date ? d.getTime() : Date.parse(d);
    return isNaN(t) ? Infinity : t;
  };
  const a = time(dateA);
  const b = time(dateB);
  if (a !== b) return a < b ? -1 : 1;
  return (rowA || 0) - (rowB || 0);
}
