/**
 * GEM BOYS STATE: THE "BOYS STATE" MENU
 * ======================================
 * Sponsor matching, Post suggestions, and a website connection check.
 * Nothing here assigns a sponsor on its own: "Suggest sponsor matches" only
 * writes suggestions, and staff choose which ones to assign.
 */

/** Adds the Boys State menu whenever someone opens the Sheet. */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Boys State')
    .addItem('Suggest sponsor matches', 'suggestSponsorMatches')
    .addItem('Assign selected match', 'assignSelectedMatch')
    .addItem('Suggest post by county', 'suggestPostByCounty')
    .addSeparator()
    .addItem('Set up or repair this Sheet', 'setup')
    .addItem('Check the website connection', 'checkWebsiteConnection')
    .addToUi();
}

// ---------------------------------------------------------------------------
// Suggest sponsor matches
// ---------------------------------------------------------------------------

/**
 * For applicants whose Status is "Post interview complete" and whose Funding
 * source is "Pending", finds an unassigned sponsorship: same high school
 * first, then same county, then "Anywhere". Writes the suggestions to the
 * Match suggestions tab. Oldest applications and oldest sponsorships go first.
 */
function suggestSponsorMatches() {
  const config = getSiteConfig_(false);
  const appsSheet = requireTab_(TAB.applications);
  const sponsorSheet = requireTab_(TAB.sponsorships);
  const matchSheet = requireTab_(TAB.matches);

  const prepared = prepareSponsorships_(sponsorSheet, config);
  const applicants = readRecords_(appsSheet).records.filter(function (a) {
    const funding = String(a.funding_source || '').trim();
    return a.applicant_id && String(a.status).trim() === 'Post interview complete' && (funding === 'Pending' || funding === '');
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
  const lines = [
    matched + ' suggested match' + (matched === 1 ? '' : 'es') + ' are on the "' + TAB.matches + '" tab.',
    (suggestions.length - matched) + ' applicant' + (suggestions.length - matched === 1 ? ' has' : 's have') + ' no matching sponsorship yet.',
  ];
  if (prepared.changes.length) lines.push('', 'I also filled in missing IDs and details on ' + prepared.changes.length + ' Sponsorships cell(s).');
  if (prepared.problems.length) lines.push('', 'Please check these sponsorships:', prepared.problems.join('\n'));
  lines.push('', 'To assign one, select its row on the Match suggestions tab, then choose Boys State → Assign selected match.');
  matchSheet.activate();
  notify_(lines.join('\n'));
}

/**
 * Fills in what staff usually leave blank when pasting from Zeffy: the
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

/**
 * Pairs each applicant with the best available sponsorship. Pure logic, no
 * Sheet access, so it can be tested on its own.
 */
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
        applicant_name: [a.first_name, a.last_name].filter(Boolean).join(' '),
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

// ---------------------------------------------------------------------------
// Assign selected match
// ---------------------------------------------------------------------------

/**
 * Assigns the suggestion(s) selected on the Match suggestions tab: writes the
 * Sponsorship ID on the applicant and the Applicant ID on the sponsorship,
 * and updates both statuses. Asks first.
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
    const stamp = Utilities.formatDate(new Date(), 'America/Boise', 'MMM d, yyyy');
    outcomes.forEach(function (o) {
      if (o.ok) {
        ['sponsorship_id', 'funding_source', 'status'].forEach(function (key) {
          appsSheet.getRange(o.applicant._row, apps.map[key]).setValue(o.applicant[key]);
        });
        ['assigned_applicants', 'status'].forEach(function (key) {
          sponsorSheet.getRange(o.sponsorship._row, sponsors.map[key]).setValue(o.sponsorship[key]);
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
    const funding = String(applicant.funding_source || '').trim();
    if (funding && funding !== 'Pending') return { pick: pick, ok: false, reason: 'the applicant is already funded (' + funding + ')' };
    if (remainingCapacity_(sponsorship) < 1) return { pick: pick, ok: false, reason: 'that sponsorship is already fully assigned' };

    const ids = assignedList_(sponsorship);
    ids.push(applicant.applicant_id);
    sponsorship.assigned_applicants = ids.join(', ');
    sponsorship.status = remainingCapacity_(sponsorship) === 0 ? 'Assigned' : 'Unassigned';
    applicant.sponsorship_id = sponsorship.sponsorship_id;
    applicant.funding_source = 'Sponsor';
    applicant.status = 'Funded';
    return { pick: pick, ok: true, applicant: applicant, sponsorship: sponsorship };
  });
}

// ---------------------------------------------------------------------------
// Suggest post by county
// ---------------------------------------------------------------------------

/**
 * Fills in "Assigned post" where it's blank, using the Posts tab: the
 * applicant's preferred Post if it's listed, otherwise the only Post in their
 * county. When a county has several Posts, it leaves a note listing them.
 */
function suggestPostByCounty() {
  const postsSheet = requireTab_(TAB.posts);
  const appsSheet = requireTab_(TAB.applications);
  const posts = readRecords_(postsSheet).records.filter(function (p) { return String(p.post_number).trim() !== ''; });
  if (!posts.length) {
    notify_('The Posts tab is empty. Add each Post\'s number, town, and county first.');
    return;
  }
  const apps = readRecords_(appsSheet);
  if (!apps.map.assigned_post) {
    notify_('The Applications tab has no "Assigned post" column. Run Boys State → Set up or repair this Sheet.');
    return;
  }
  let filled = 0;
  let needChoice = 0;
  let noPost = 0;
  apps.records.forEach(function (a) {
    if (!a.applicant_id || String(a.assigned_post || '').trim()) return;
    const choice = choosePost_(a, posts);
    const cell = appsSheet.getRange(a._row, apps.map.assigned_post);
    if (choice.post) {
      cell.setValue(String(choice.post.post_number)).setNote('');
      filled += 1;
    } else if (choice.options.length) {
      cell.setNote('Posts in ' + a.county + ' County: ' + choice.options.map(describePost_).join('; ') + '. Pick one.');
      needChoice += 1;
    } else {
      cell.setNote('No Posts are listed for ' + (a.county ? a.county + ' County' : 'this county') + ' on the Posts tab.');
      noPost += 1;
    }
  });
  notify_(filled + ' filled in.\n' +
    needChoice + ' need a choice: their county has several Posts (see the note on the cell).\n' +
    noPost + ' have no Post listed for their county.');
}

/** Pure logic for suggestPostByCounty: which Post fits this applicant? */
function choosePost_(applicant, posts) {
  const wanted = String(applicant.preferred_post || '').trim();
  if (wanted) {
    const number = postNumber_(wanted);
    if (number) {
      const byNumber = posts.filter(function (p) { return postNumber_(p.post_number) === number; });
      if (byNumber.length === 1) return { post: byNumber[0], reason: 'preferred', options: byNumber };
    }
    const wantedText = normalizeTown_(wanted);
    const byTown = posts.filter(function (p) {
      const town = normalizeTown_(p.town);
      return town && (' ' + wantedText + ' ').indexOf(' ' + town + ' ') >= 0;
    });
    if (byTown.length === 1) return { post: byTown[0], reason: 'preferred', options: byTown };
  }
  const county = normalizeCounty_(applicant.county);
  const inCounty = county ? posts.filter(function (p) { return normalizeCounty_(p.county) === county; }) : [];
  if (inCounty.length === 1) return { post: inCounty[0], reason: 'only Post in the county', options: inCounty };
  return { post: null, reason: inCounty.length ? 'several Posts' : 'no Posts', options: inCounty };
}

// ---------------------------------------------------------------------------
// Check the website connection
// ---------------------------------------------------------------------------

function checkWebsiteConnection() {
  try {
    const config = getSiteConfig_(true);
    const open = isApplicationOpen_(config.application, new Date());
    notify_('Connected to ' + config.site + '.\n\n' +
      'The application is ' + (open ? 'OPEN' : 'CLOSED') + ' and has ' + config.application.questions.length + ' questions.\n' +
      'New Applicant IDs will look like ' + config.application.id_prefix + '0001.\n' +
      'Confirmation emails go out from this Google account. Emails left today: ' + MailApp.getRemainingDailyQuota() + '.');
  } catch (err) {
    notify_('Couldn\'t reach the website.\n\n' + err.message);
  }
}

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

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

/** Turns whatever was pasted from Zeffy into County, High school, or Anywhere. */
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
