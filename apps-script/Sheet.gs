/**
 * GEM BOYS STATE: BUILDING AND READING THE SHEET
 * ===============================================
 * setup() creates every tab with its column titles, dropdowns, colors,
 * filters, and the Dashboard. It's safe to run again at any time (menu:
 * Boys State → Set up or repair this Sheet): it adds anything missing and
 * never deletes rows.
 *
 * How the script finds its columns: each column it manages carries a hidden
 * label (Google calls it "developer metadata"). That means staff can move
 * columns around, rename the titles, or add their own columns, and the
 * script still writes to the right place.
 */

/** Tab names. Renaming a tab here renames what the script looks for. */
const TAB = {
  dashboard: 'Dashboard',
  applications: 'Applications',
  sponsorships: 'Sponsorships',
  matches: 'Match suggestions',
  inquiries: 'Sponsor inquiries',
  posts: 'Posts',
};

/** Dropdown choices in the staff columns. */
const STATUS = {
  application: ['Applied', 'Accepted', 'Referred to post', 'Post interview complete', 'Funded', 'Confirmed', 'Waitlisted', 'Declined', 'Withdrawn'],
  funding: ['Post', 'Sponsor', 'Pending'],
  sponsorship: ['Unassigned', 'Assigned'],
  designation: ['County', 'High school', 'Anywhere'],
  inquiry: ['New', 'Contacted', 'Committed', 'Not interested'],
};

/** Background colors for each dropdown choice. */
const STATUS_COLORS = {
  'Applied': '#e8eaed',
  'Accepted': '#d2e3fc',
  'Referred to post': '#e4d7f5',
  'Post interview complete': '#c9e7f2',
  'Funded': '#d9ead3',
  'Confirmed': '#b7e1cd',
  'Waitlisted': '#fff2cc',
  'Declined': '#f4cccc',
  'Withdrawn': '#d9d9d9',
  'Post': '#d9ead3',
  'Sponsor': '#d2e3fc',
  'Pending': '#fff2cc',
  'Unassigned': '#fff2cc',
  'Assigned': '#d9ead3',
  'New': '#fff2cc',
  'Contacted': '#d2e3fc',
  'Committed': '#d9ead3',
  'Not interested': '#d9d9d9',
};

const META_KEY = 'gbs_column';
const MIN_ROWS = 2000;
const HEADER_PROTECTION = 'Column titles (used by the Boys State script)';

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

/** Creates or repairs every tab. Run this once after pasting in the script. */
function setup() {
  const ss = getSpreadsheet_();
  PropertiesService.getScriptProperties().setProperty('SPREADSHEET_ID', ss.getId());
  ss.setSpreadsheetTimeZone('America/Boise');
  const config = getSiteConfig_(true);

  const posts = prepareTab_(ss, TAB.posts, postColumns_(config));
  const postNumbers = posts.sheet.getRange(2, posts.map.post_number, posts.sheet.getMaxRows() - 1, 1);
  const applications = prepareTab_(ss, TAB.applications, applicationColumns_(config, postNumbers), { freezeColumns: 1 });
  const sponsorships = prepareTab_(ss, TAB.sponsorships, sponsorshipColumns_(), { freezeColumns: 1 });
  const matches = prepareTab_(ss, TAB.matches, matchColumns_(), { filter: false });
  matches.sheet.getRange(1, 1).setNote('Boys State → Suggest sponsor matches fills this tab. Then select a row (or several) and choose Boys State → Assign selected match.');
  const inquiries = prepareTab_(ss, TAB.inquiries, inquiryColumns_(config));
  buildDashboard_(ss, applications.map, sponsorships.map, inquiries.map, config);

  // Put the tabs in a sensible order and remove the empty starter tab.
  [TAB.dashboard, TAB.applications, TAB.sponsorships, TAB.matches, TAB.inquiries, TAB.posts].forEach(function (name, i) {
    ss.setActiveSheet(ss.getSheetByName(name));
    ss.moveActiveSheet(i + 1);
  });
  const starter = ss.getSheetByName('Sheet1');
  if (starter && starter.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(starter);
  ss.setActiveSheet(ss.getSheetByName(TAB.dashboard));

  notify_('Setup is complete. All the tabs are ready.\n\nNext: deploy the script as a web app (SETUP.md, step 4).');
}

// Column lists. key = the hidden label; header = the title staff see.

function applicationColumns_(config, postNumbers) {
  const columns = [
    { key: 'applicant_id', header: 'Applicant ID', width: 120 },
    { key: 'submitted', header: 'Submitted', width: 160, format: 'yyyy-mm-dd h:mm am/pm' },
  ];
  config.application.questions.forEach(function (q) {
    columns.push({
      key: q.id,
      header: q.column || q.label,
      width: q.type === 'textarea' ? 320 : q.type === 'checkbox' ? 110 : 160,
      format: q.type === 'date' ? 'yyyy-mm-dd' : (q.type === 'zip' || q.type === 'phone') ? '@' : null,
      list: q.options || null,
    });
  });
  return columns.concat([
    { key: 'status', header: 'Status', width: 200, list: STATUS.application, colors: true },
    { key: 'assigned_post', header: 'Assigned post', width: 130, listRange: postNumbers || null },
    { key: 'funding_source', header: 'Funding source', width: 130, list: STATUS.funding, colors: true },
    { key: 'sponsorship_id', header: 'Sponsorship ID', width: 130 },
    { key: 'notes', header: 'Notes', width: 280 },
  ]);
}

function sponsorshipColumns_() {
  return [
    { key: 'sponsorship_id', header: 'Sponsorship ID', width: 120 },
    { key: 'date', header: 'Date', width: 110, format: 'yyyy-mm-dd' },
    { key: 'sponsor_name', header: 'Sponsor name', width: 200 },
    { key: 'contact', header: 'Contact (email or phone)', width: 220 },
    { key: 'amount', header: 'Amount', width: 100, format: '$#,##0' },
    { key: 'delegates', header: 'Number of delegates', width: 130, format: '0' },
    { key: 'designation_type', header: 'Designation type', width: 150, list: STATUS.designation, allowInvalid: true },
    { key: 'designation_value', header: 'County or high school', width: 200 },
    { key: 'status', header: 'Status', width: 120, list: STATUS.sponsorship, colors: true },
    { key: 'assigned_applicants', header: 'Assigned Applicant ID(s)', width: 200 },
    { key: 'notes', header: 'Notes', width: 240 },
  ];
}

function inquiryColumns_(config) {
  const columns = [{ key: 'submitted', header: 'Submitted', width: 160, format: 'yyyy-mm-dd h:mm am/pm' }];
  config.sponsor_inquiry.questions.forEach(function (q) {
    columns.push({
      key: q.id,
      header: q.column || q.label,
      width: q.type === 'textarea' ? 320 : 170,
      format: q.type === 'phone' ? '@' : null,
    });
  });
  return columns.concat([
    { key: 'status', header: 'Status', width: 140, list: STATUS.inquiry, colors: true },
    { key: 'notes', header: 'Notes', width: 260 },
  ]);
}

function postColumns_(config) {
  return [
    { key: 'post_number', header: 'Post number', width: 110 },
    { key: 'town', header: 'Town', width: 150 },
    { key: 'county', header: 'County', width: 140, list: config.counties, allowInvalid: true },
    { key: 'contact_name', header: 'Contact name', width: 180 },
    { key: 'email', header: 'Email', width: 220 },
    { key: 'phone', header: 'Phone', width: 140, format: '@' },
    { key: 'notes', header: 'Notes', width: 240 },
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
  const map = ensureColumns_(sheet, columns).map;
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
    if (c.width) sheet.setColumnWidth(column, c.width);
    if (c.format) body.setNumberFormat(c.format);
    body.setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
    if (c.list && c.list.length) {
      body.setDataValidation(SpreadsheetApp.newDataValidation()
        .requireValueInList(c.list, true).setAllowInvalid(c.allowInvalid === true).build());
    } else if (c.listRange) {
      body.setDataValidation(SpreadsheetApp.newDataValidation()
        .requireValueInRange(c.listRange, true).setAllowInvalid(true).build());
    }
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
  sheet.clear();
  sheet.getRange('A1').setValue('Gem Boys State dashboard').setFontSize(18).setFontWeight('bold');
  sheet.getRange('A2').setValue('These numbers update by themselves as the other tabs change. Rebuild this tab with Boys State → Set up or repair this Sheet.')
    .setFontColor('#445166');

  const col = function (tab, map, key) {
    const letter = columnLetter_(map[key]);
    return "'" + tab + "'!" + letter + '2:' + letter;
  };
  const appStatus = col(TAB.applications, appMap, 'status');
  const appFunding = col(TAB.applications, appMap, 'funding_source');
  const appCounty = col(TAB.applications, appMap, 'county');
  const appIds = col(TAB.applications, appMap, 'applicant_id');

  const section = function (row, column, title) {
    sheet.getRange(row, column, 1, 2).merge().setValue(title)
      .setFontWeight('bold').setBackground('#e6ecf5').setFontColor('#0a1f3d');
  };
  const rowsAt = function (row, column, rows) {
    sheet.getRange(row, column, rows.length, 2).setValues(rows);
  };

  // Applications by status (columns A–B)
  section(4, 1, 'Applications by status');
  rowsAt(5, 1, STATUS.application.map(function (s, i) {
    return [s, '=COUNTIF(' + appStatus + ',A' + (5 + i) + ')'];
  }));
  const totalRow = 5 + STATUS.application.length;
  rowsAt(totalRow, 1, [['All applications', '=COUNTA(' + appIds + ')']]);
  sheet.getRange(totalRow, 1, 1, 2).setFontWeight('bold');

  // Applications by county (columns D–E)
  section(4, 4, 'Applications by county');
  rowsAt(5, 4, config.counties.map(function (county, i) {
    return [county, '=COUNTIF(' + appCounty + ',D' + (5 + i) + ')'];
  }));

  // Funding, sponsorships, inquiries (columns G–H)
  const sponsorStatus = col(TAB.sponsorships, sponsorMap, 'status');
  const sponsorAmount = col(TAB.sponsorships, sponsorMap, 'amount');
  const sponsorDelegates = col(TAB.sponsorships, sponsorMap, 'delegates');
  section(4, 7, 'Who pays');
  rowsAt(5, 7, [
    ['Paid by a Post', '=COUNTIF(' + appFunding + ',"Post")'],
    ['Paid by a sponsor', '=COUNTIF(' + appFunding + ',"Sponsor")'],
    ['Still pending', '=COUNTIF(' + appFunding + ',"Pending")'],
  ]);
  section(9, 7, 'Sponsorships');
  rowsAt(10, 7, [
    ['Assigned', '=COUNTIF(' + sponsorStatus + ',"Assigned")'],
    ['Unassigned', '=COUNTIF(' + sponsorStatus + ',"Unassigned")'],
    ['Total sponsorship dollars', '=SUM(' + sponsorAmount + ')'],
    ['Delegates sponsored', '=SUM(' + sponsorDelegates + ')'],
    ['Delegates matched to a sponsor', '=COUNTIF(' + appFunding + ',"Sponsor")'],
    ['Sponsored spots still open', '=H13-H14'],
  ]);
  sheet.getRange('H12').setNumberFormat('$#,##0');
  section(17, 7, 'Sponsor inquiries');
  const inquiryStatus = col(TAB.inquiries, inquiryMap, 'status');
  rowsAt(18, 7, STATUS.inquiry.map(function (s, i) {
    return [s, '=COUNTIF(' + inquiryStatus + ',G' + (18 + i) + ')'];
  }));

  sheet.setColumnWidth(1, 220);
  sheet.setColumnWidth(2, 80);
  sheet.setColumnWidth(3, 30);
  sheet.setColumnWidth(4, 150);
  sheet.setColumnWidth(5, 80);
  sheet.setColumnWidth(6, 30);
  sheet.setColumnWidth(7, 250);
  sheet.setColumnWidth(8, 100);
}

// ---------------------------------------------------------------------------
// Finding columns and reading or writing rows
// ---------------------------------------------------------------------------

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
 * Adds any missing columns at the right-hand end, with their title and
 * hidden label. Existing columns are left exactly where they are.
 */
function ensureColumns_(sheet, columns) {
  const map = columnMap_(sheet);
  let added = 0;
  columns.forEach(function (c) {
    if (map[c.key]) return;
    const column = sheet.getLastColumn() + 1;
    if (column > sheet.getMaxColumns()) sheet.insertColumnsAfter(sheet.getMaxColumns(), column - sheet.getMaxColumns());
    sheet.getRange(1, column).setValue(c.header);
    const letter = columnLetter_(column);
    sheet.getRange(letter + ':' + letter).addDeveloperMetadata(META_KEY, c.key);
    map[c.key] = column;
    added += 1;
  });
  return { map: map, added: added };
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
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return { map: map, records: [] };
  const values = sheet.getRange(2, 1, lastRow - 1, sheet.getLastColumn()).getValues();
  const keys = Object.keys(map);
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
