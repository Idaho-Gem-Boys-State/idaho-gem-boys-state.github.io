/**
 * GEM BOYS STATE: WEBSITE FORMS → GOOGLE SHEET
 * =============================================
 * This file receives the two forms on gemboysstate.org (the delegate
 * application and the program sponsor inquiry), checks them, saves them to
 * this Google Sheet, and sends emails.
 *
 * The other files in this project:
 *   Sheet.gs     builds and repairs the tabs ("setup"), plus Sheet helpers.
 *   Matching.gs  the "Boys State" menu: sponsor matching, Post suggestions,
 *                and a website connection check.
 *
 * The form QUESTIONS are not written here. They live in site-details.yaml in
 * the website, which publishes them at SITE_CONFIG_URL below. This script
 * reads them from there, so a question is only ever edited in one place.
 *
 * After changing ANY code in this project, redeploy it (SETUP.md, "Changing
 * the script later"), or the website keeps using the old version.
 */

/** Where the website publishes the form questions and settings. */
const SITE_CONFIG_URL = 'https://gemboysstate.org/forms/config.json';

/** Limits that keep out spam and runaway email. */
const LIMITS = {
  maxRequestChars: 40000, // a real application is far smaller than this
  minSecondsOnPage: 3, // nobody can fill in a form faster than this
  perEmailPerHour: 3, // submissions from the same email address
  allPerTenMinutes: 30, // all submissions together
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// ---------------------------------------------------------------------------
// Web app entry points
// ---------------------------------------------------------------------------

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
    format = data._format === 'html' ? 'html' : 'json';
    config = getSiteConfig_(false);

    let result;
    if (data.form === 'application') result = handleApplication_(data, config);
    else if (data.form === 'sponsor_inquiry') result = handleSponsorInquiry_(data, config);
    else result = { ok: false, message: 'Unknown form.' };
    return respond_(result, format, config);
  } catch (err) {
    // Never log form answers: applicants are minors.
    console.error('doPost failed: ' + (err && err.stack ? err.stack : err));
    return respond_({
      ok: false,
      message: 'Something went wrong on our end. Please try again in a few minutes.',
    }, format, config);
  }
}

/**
 * Reads the submission. The website's JavaScript sends JSON as plain text
 * (that avoids CORS trouble). A visitor without JavaScript sends an
 * ordinary form post instead.
 */
function parseRequest_(e) {
  if (!e) return {};
  const body = e.postData && e.postData.contents;
  const type = (e.postData && e.postData.type) || '';
  if (body && type.indexOf('application/x-www-form-urlencoded') === -1) {
    try {
      const parsed = JSON.parse(body);
      if (parsed && typeof parsed === 'object') return parsed;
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

// ---------------------------------------------------------------------------
// The delegate application
// ---------------------------------------------------------------------------

function handleApplication_(data, config) {
  const app = config.application;
  if (looksLikeSpam_(data)) return { ok: true, message: 'Thank you! We received your application.' };
  if (!isApplicationOpen_(app, new Date())) return { ok: false, message: app.closed_message };

  const checked = validateAnswers_(app.questions, data, config.counties);
  if (Object.keys(checked.errors).length) {
    return { ok: false, message: 'Please fix the answers marked below.', errors: checked.errors };
  }

  // A retry of a submission we already saved (for example after a slow
  // connection) gets the same Applicant ID instead of a duplicate row.
  const cache = CacheService.getScriptCache();
  const submissionKey = submissionKey_(data.submission_id);
  if (submissionKey) {
    const earlierId = cache.get(submissionKey);
    if (earlierId) return applicationSuccess_(app, checked.values, earlierId, true);
  }

  if (overLimit_('rate_all', LIMITS.allPerTenMinutes, 600) ||
      overLimit_('rate_' + checked.values.email, LIMITS.perEmailPerHour, 3600)) {
    return { ok: false, message: 'We\'ve received several submissions from this address. Please wait an hour and try again, or email us.' };
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return { ok: false, message: 'We\'re very busy right now. Please try again in a minute.' };
  let id;
  try {
    const sheet = getOrCreateTab_(TAB.applications);
    const map = ensureColumns_(sheet, applicationColumns_(config)).map;
    id = nextApplicantId_(columnValues_(sheet, map.applicant_id), app.id_prefix);
    const record = { applicant_id: id, submitted: new Date(), status: 'Applied', funding_source: 'Pending' };
    app.questions.forEach(function (q) { record[q.id] = toSheetValue_(q, checked.values[q.id]); });
    appendRecord_(sheet, map, record);
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
  if (submissionKey) cache.put(submissionKey, id, 21600);

  const emailed = sendApplicationEmail_(checked.values, id, config);
  return applicationSuccess_(app, checked.values, id, emailed);
}

function applicationSuccess_(app, values, id, emailed) {
  return {
    ok: true,
    id: id,
    emailed: emailed,
    message: fillTemplate_(app.success_message, { first_name: values.first_name, applicant_id: id }),
  };
}

/** Confirmation email to the student, with the parent or guardian copied. */
function sendApplicationEmail_(values, id, config) {
  try {
    if (MailApp.getRemainingDailyQuota() < 2) {
      console.warn('Daily email limit reached; no confirmation sent for ' + id);
      return false;
    }
    const tokens = { first_name: values.first_name, last_name: values.last_name, applicant_id: id };
    const message = {
      to: values.email,
      subject: fillTemplate_(config.application.email_subject, tokens),
      body: fillTemplate_(config.application.email_body, tokens),
      name: config.program_name || 'Gem Boys State',
    };
    if (values.parent_email && values.parent_email !== values.email) message.cc = values.parent_email;
    const replyTo = config.staff_email || config.program_email;
    if (replyTo) message.replyTo = replyTo;
    MailApp.sendEmail(message);
    return true;
  } catch (err) {
    console.error('Confirmation email failed for ' + id + ': ' + err);
    return false;
  }
}

// ---------------------------------------------------------------------------
// The program sponsor inquiry
// ---------------------------------------------------------------------------

function handleSponsorInquiry_(data, config) {
  const form = config.sponsor_inquiry;
  if (looksLikeSpam_(data)) return { ok: true, message: 'Thank you! We received your message.' };

  const checked = validateAnswers_(form.questions, data, config.counties);
  if (Object.keys(checked.errors).length) {
    return { ok: false, message: 'Please fix the answers marked below.', errors: checked.errors };
  }
  const success = { ok: true, message: fillTemplate_(form.success_message, { name: checked.values.name }) };

  const cache = CacheService.getScriptCache();
  const submissionKey = submissionKey_(data.submission_id);
  if (submissionKey && cache.get(submissionKey)) return success;
  if (overLimit_('rate_all', LIMITS.allPerTenMinutes, 600) ||
      overLimit_('rate_' + checked.values.email, LIMITS.perEmailPerHour, 3600)) {
    return { ok: false, message: 'We\'ve received several messages from this address. Please wait an hour and try again, or email us.' };
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return { ok: false, message: 'We\'re very busy right now. Please try again in a minute.' };
  try {
    const sheet = getOrCreateTab_(TAB.inquiries);
    const map = ensureColumns_(sheet, inquiryColumns_(config)).map;
    const record = { submitted: new Date(), status: 'New' };
    form.questions.forEach(function (q) { record[q.id] = toSheetValue_(q, checked.values[q.id]); });
    appendRecord_(sheet, map, record);
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
  if (submissionKey) cache.put(submissionKey, 'saved', 21600);

  notifyStaffOfInquiry_(form, checked.values, config);
  return success;
}

/** Emails staff about a new sponsor inquiry. Replies go to the sponsor. */
function notifyStaffOfInquiry_(form, values, config) {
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

// ---------------------------------------------------------------------------
// Checking answers (the website checks too, but never trust only that)
// ---------------------------------------------------------------------------

/**
 * Checks every answer against its question. Returns the cleaned-up values
 * and a message for each problem, keyed by question id.
 */
function validateAnswers_(questions, data, counties) {
  const values = {};
  const errors = {};
  questions.forEach(function (q) {
    let raw = data[q.id];
    if (Array.isArray(raw)) raw = raw[0];
    let value = raw === undefined || raw === null ? '' : String(raw);
    value = value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();

    if (q.type === 'checkbox') {
      const checked = /^(yes|true|on|1)$/i.test(value);
      if (q.required && !checked) errors[q.id] = 'Please check this box to continue.';
      values[q.id] = checked ? 'Yes' : 'No';
      return;
    }
    if (!value) {
      if (q.required) {
        errors[q.id] = (q.type === 'select' || q.type === 'county') ? 'Please choose an option.' : 'Please answer this question.';
      }
      values[q.id] = '';
      return;
    }
    if (q.max && value.length > q.max) {
      errors[q.id] = 'Please keep this under ' + q.max + ' characters.';
      return;
    }
    switch (q.type) {
      case 'email':
        if (!EMAIL_PATTERN.test(value)) errors[q.id] = 'Please enter an email address like name@example.com.';
        value = value.toLowerCase();
        break;
      case 'phone': {
        let digits = value.replace(/\D/g, '');
        if (digits.length === 11 && digits.charAt(0) === '1') digits = digits.slice(1);
        if (digits.length !== 10) errors[q.id] = 'Please enter a 10-digit phone number.';
        else value = digits.slice(0, 3) + '-' + digits.slice(3, 6) + '-' + digits.slice(6);
        break;
      }
      case 'zip':
        if (!/^\d{5}(-\d{4})?$/.test(value)) errors[q.id] = 'Please enter a 5-digit ZIP code.';
        break;
      case 'date': {
        const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
        const date = m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : null;
        const real = date && date.getUTCMonth() === Number(m[2]) - 1 && date.getUTCDate() === Number(m[3]);
        if (!real || Number(m[1]) < 1990 || date.getTime() > Date.now()) errors[q.id] = 'Please enter a real date.';
        break;
      }
      case 'number':
        if (!/^\d{1,6}$/.test(value)) errors[q.id] = 'Please enter a number.';
        else value = Number(value);
        break;
      case 'county':
        if ((counties || []).indexOf(value) === -1) errors[q.id] = 'Please choose a county from the list.';
        break;
      case 'select':
        if ((q.options || []).indexOf(value) === -1) errors[q.id] = 'Please choose one of the options.';
        break;
      default:
        break;
    }
    values[q.id] = value;
  });
  return { values: values, errors: errors };
}

/** Turns a checked answer into what goes in the Sheet cell. */
function toSheetValue_(question, value) {
  if (value === '' || value === null || value === undefined) return '';
  if (question.type === 'date') {
    const parts = String(value).split('-').map(Number);
    return new Date(parts[0], parts[1] - 1, parts[2], 12); // noon avoids time-zone surprises
  }
  if (question.type === 'number') return Number(value);
  return String(value);
}

/**
 * Text that starts with = + - or @ would run as a formula in the Sheet. A
 * leading apostrophe makes Sheets show it as plain text instead.
 */
function escapeForSheet_(value) {
  if (typeof value !== 'string') return value;
  return /^[=+\-@\t\r]/.test(value) ? "'" + value : value;
}

function looksLikeSpam_(data) {
  if (String(data.hp || '').trim() !== '') return true; // the hidden spam-trap box was filled in
  if (data.elapsed_ms !== undefined && data.elapsed_ms !== '') {
    const ms = Number(data.elapsed_ms);
    if (isFinite(ms) && ms < LIMITS.minSecondsOnPage * 1000) return true;
  }
  return false;
}

function isApplicationOpen_(app, now) {
  if (!app || app.open !== true) return false;
  if (app.deadline_iso) {
    const deadline = Date.parse(app.deadline_iso);
    if (!isNaN(deadline) && now.getTime() > deadline) return false;
  }
  return true;
}

/** Counts events in the cache; true once there are more than `max`. */
function overLimit_(key, max, seconds) {
  const cache = CacheService.getScriptCache();
  const count = Number(cache.get(key) || 0) + 1;
  cache.put(key, String(count), seconds);
  return count > max;
}

function submissionKey_(id) {
  const text = String(id || '');
  return /^[\w-]{8,64}$/.test(text) ? 'sub_' + text : null;
}

/** Replaces {name} placeholders. Unknown ones are left as they are. */
function fillTemplate_(text, tokens) {
  return String(text || '').replace(/\{(\w+)\}/g, function (match, key) {
    return Object.prototype.hasOwnProperty.call(tokens, key) && tokens[key] !== undefined ? String(tokens[key]) : match;
  });
}

/** The next ID after the highest one already in use, like GBS27-0004. */
function nextApplicantId_(existingIds, prefix) {
  return prefix + pad_(highestNumber_(existingIds, prefix) + 1, 4);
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

// ---------------------------------------------------------------------------
// Settings from the website
// ---------------------------------------------------------------------------

/**
 * Reads the form settings from the website, keeping a copy for a few
 * minutes. If the website can't be reached, uses the last copy it had.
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
    if (!config || config.version !== 1 || !config.application) throw new Error('the settings file looks wrong');
    cache.put('config_fresh', text, 300); // 5 minutes
    cache.put('config_backup', text, 21600); // 6 hours, in case the website is unreachable
    return config;
  } catch (err) {
    const backup = cache.get('config_backup');
    if (backup && !forceFresh) return JSON.parse(backup);
    throw new Error('Couldn\'t load the form settings from ' + SITE_CONFIG_URL + ' (' + err.message + ').');
  }
}

// ---------------------------------------------------------------------------
// Answers back to the website
// ---------------------------------------------------------------------------

function respond_(result, format, config) {
  if (format !== 'html') return json_(result);
  // A visitor without JavaScript sees this page instead.
  const site = (config && config.site) || 'https://gemboysstate.org';
  const title = result.ok ? 'Thank you!' : 'Something needs fixing';
  let detail = result.message || '';
  if (result.errors) {
    const labels = {};
    if (config) {
      (config.application.questions.concat(config.sponsor_inquiry.questions)).forEach(function (q) { labels[q.id] = q.label; });
    }
    detail += ' ' + Object.keys(result.errors).map(function (id) {
      return (labels[id] || id) + ': ' + result.errors[id];
    }).join(' ') + ' Please go back and try again.';
  }
  const html = '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1"><title>' + escapeHtml_(title) + '</title></head>' +
    '<body style="font-family: system-ui, sans-serif; max-width: 40rem; margin: 3rem auto; padding: 0 1rem; line-height: 1.5">' +
    '<h1>' + escapeHtml_(title) + '</h1><p>' + escapeHtml_(detail) + '</p>' +
    '<p><a href="' + escapeHtml_(site) + '" target="_top">Back to Gem Boys State</a></p></body></html>';
  return HtmlService.createHtmlOutput(html).setTitle(title);
}

function json_(object) {
  return ContentService.createTextOutput(JSON.stringify(object)).setMimeType(ContentService.MimeType.JSON);
}

function escapeHtml_(text) {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
