// Stand-ins for the Google services the Apps Script uses (Sheets, email,
// cache, locks, and web fetches), so apps-script/Code.gs can run on this
// computer. Used by scripts/test-apps-script.js and scripts/try-forms.js.

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import assert from "node:assert/strict";
import { ROOT } from "../../lib/site-details.js";

export const colLetter = (n) => { let s = ""; while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); } return s; };
const colNumber = (letters) => [...letters].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
// Dates made inside the sandbox aren't "instanceof Date" out here.
export const isDate = (value) => Object.prototype.toString.call(value) === "[object Date]";
const dayInBoise = (date) => date.toLocaleDateString("en-CA", { timeZone: "America/Boise" }); // YYYY-MM-DD

class FakeRange {
	constructor(sheet, row, col, rows = 1, cols = 1, wholeColumn = false) {
		assert.ok(row >= 1 && col >= 1 && rows >= 1 && cols >= 1, `no such range: row ${row}, column ${col}, ${rows} x ${cols}`);
		Object.assign(this, { sheet, row, col, rows, cols, wholeColumn });
	}
	getRow() { return this.row; }
	getColumn() { return this.col; }
	getLastRow() { return this.row + this.rows - 1; }
	getLastColumn() { return this.col + this.cols - 1; }
	getValue() { return this.sheet.get(this.row, this.col); }
	setValue(v) { for (let r = 0; r < this.rows; r++) for (let c = 0; c < this.cols; c++) this.sheet.set(this.row + r, this.col + c, v); return this; }
	getValues() {
		return Array.from({ length: this.rows }, (_, r) => Array.from({ length: this.cols }, (_, c) => this.sheet.get(this.row + r, this.col + c)));
	}
	getDisplayValues() {
		return this.getValues().map((row) => row.map((v) => (isDate(v) ? dayInBoise(v) : String(v).replace(/^'/, ""))));
	}
	setValues(values) {
		assert.equal(values.length, this.rows, "setValues: row count must match the range");
		values.forEach((line, r) => { assert.equal(line.length, this.cols, "setValues: column count must match"); line.forEach((v, c) => this.sheet.set(this.row + r, this.col + c, v)); });
		return this;
	}
	clearContent() { return this.setValue(""); }
	setNote(note) { this.sheet.notes[`${this.row},${this.col}`] = note; return this; }
	getNote() { return this.sheet.notes[`${this.row},${this.col}`] || ""; }
	addDeveloperMetadata(key, value) {
		assert.ok(this.wholeColumn, "metadata must be added to a whole column");
		this.sheet.meta.push({ key, value, col: this.col });
		return this;
	}
	createFilter() {
		assert.equal(this.sheet.filter, null, "a sheet can only have one filter");
		this.sheet.filter = { getRange: () => this, remove: () => { this.sheet.filter = null; } };
		return this.sheet.filter;
	}
	protect() { const p = { description: "", setDescription(d) { this.description = d; return this; }, setWarningOnly() { return this; }, getDescription() { return this.description; }, remove() {} }; return p; }
	setDataValidation(rule) { this.sheet.validations.set(this.col, rule); return this; }
	setNumberFormat(format) { this.sheet.formats.set(this.col, format); return this; }
	activate() { this.sheet.ss.active = this.sheet; this.sheet.activeRange = this; return this; }
}
for (const name of ["setFontWeight", "setFontColor", "setBackground", "setVerticalAlignment", "setWrap", "setWrapStrategy", "setFontSize", "merge", "breakApart"]) {
	FakeRange.prototype[name] = function () { return this; };
}

class FakeSheet {
	constructor(ss, name) {
		Object.assign(this, {
			ss, name, cells: new Map(), maxRows: 1000, maxCols: 26, meta: [], notes: {}, filter: null,
			validations: new Map(), formats: new Map(), activeRange: null, hiddenRows: new Set(),
		});
	}
	getName() { return this.name; }
	get(r, c) { return this.cells.has(`${r},${c}`) ? this.cells.get(`${r},${c}`) : ""; }
	set(r, c, v) {
		assert.ok(r <= this.maxRows && c <= this.maxCols, `cell outside the sheet: row ${r}, column ${c}`);
		// Like Google, refuse a value a strict dropdown doesn't list.
		const rule = this.validations.get(c);
		if (r > 1 && v !== "" && rule && rule.strict && rule.list) assert.ok(rule.list.includes(v), `the dropdown in column ${c} refused "${v}"`);
		if (v === "" || v === null || v === undefined) this.cells.delete(`${r},${c}`); else this.cells.set(`${r},${c}`, v);
	}
	getLastRow() { let m = 0; for (const k of this.cells.keys()) m = Math.max(m, Number(k.split(",")[0])); return m; }
	getLastColumn() { let m = 0; for (const k of this.cells.keys()) m = Math.max(m, Number(k.split(",")[1])); return m; }
	getMaxRows() { return this.maxRows; }
	getMaxColumns() { return this.maxCols; }
	insertRowsAfter(after, n) { this.maxRows += n; }
	insertColumnsAfter(after, n) { this.maxCols += n; }
	getRange(a, b, rows, cols) {
		if (typeof a === "string") {
			const whole = /^([A-Z]+):\1$/.exec(a);
			if (whole) return new FakeRange(this, 1, colNumber(whole[1]), this.maxRows, 1, true);
			const cell = /^([A-Z]+)(\d+)$/.exec(a);
			return new FakeRange(this, Number(cell[2]), colNumber(cell[1]));
		}
		return new FakeRange(this, a, b, rows ?? 1, cols ?? 1);
	}
	appendRow(values) {
		const r = this.getLastRow() + 1;
		this.maxRows = Math.max(this.maxRows, r);
		values.forEach((v, i) => this.set(r, i + 1, v));
	}
	// Deletes a row the way staff would, moving the rows below it up.
	deleteRow(row) {
		const moved = new Map();
		for (const [key, value] of this.cells) {
			const [r, c] = key.split(",").map(Number);
			if (r !== row) moved.set(`${r > row ? r - 1 : r},${c}`, value);
		}
		this.cells = moved;
	}
	createDeveloperMetadataFinder() {
		return { withKey: (key) => ({ find: () => this.meta.filter((m) => m.key === key).map((m) => ({
			getValue: () => m.value,
			getLocation: () => ({ getLocationType: () => "COLUMN", getColumn: () => ({ getColumn: () => m.col }) }),
		})) }) };
	}
	getActiveRange() { return this.activeRange; }
	activate() { this.ss.active = this; return this; }
	clear() { this.cells.clear(); return this; }
	getFilter() { return this.filter; }
	getProtections() { return []; }
	isRowHiddenByFilter(row) { return this.hiddenRows.has(row); }
	isRowHiddenByUser() { return false; }
}
for (const name of ["setFrozenRows", "setFrozenColumns", "setColumnWidth", "setRowHeight", "setConditionalFormatRules"]) {
	FakeSheet.prototype[name] = function () { return this; };
}

class FakeSpreadsheet {
	constructor() { this.sheets = [new FakeSheet(this, "Sheet1")]; this.active = this.sheets[0]; }
	getSheetByName(name) { return this.sheets.find((s) => s.name === name) || null; }
	insertSheet(name, index) { const s = new FakeSheet(this, name); if (index === undefined) this.sheets.push(s); else this.sheets.splice(index, 0, s); return s; }
	getSheets() { return this.sheets; }
	deleteSheet(s) { this.sheets = this.sheets.filter((x) => x !== s); }
	setActiveSheet(s) { assert.ok(s, "that tab doesn't exist"); this.active = s; return s; }
	getActiveSheet() { return this.active; }
	moveActiveSheet(pos) { this.sheets = this.sheets.filter((s) => s !== this.active); this.sheets.splice(pos - 1, 0, this.active); }
	getId() { return "test-sheet-id"; }
	getUrl() { return "https://docs.google.com/spreadsheets/d/test-sheet-id/edit"; }
	setSpreadsheetTimeZone() {}
	toast() {}
}

// Dropdown rules. Like Google's, they refuse unlisted values unless told not to.
function validationBuilder() {
	const rule = { strict: true, list: null };
	const builder = {
		setAllowInvalid(allow) { rule.strict = !allow; return builder; },
		requireValueInList(list) { rule.list = [...list]; return builder; },
		requireValueInRange() { return builder; },
		requireDate() { return builder; },
		build: () => ({ ...rule }),
	};
	return builder;
}
const conditionalFormatBuilder = () => new Proxy({}, { get: (t, prop) => (prop === "build" ? () => ({}) : () => conditionalFormatBuilder()) });

/**
 * A fresh set of pretend services. Change these to test problems:
 *   mail.quota  how many more people can be emailed today
 *   mail.broken true = sending email fails
 *   answer      what the person clicks in a yes/no box ("YES" or "NO")
 *   sheetOpen   false = nobody has the Sheet open (the website is calling)
 *   allowedAll  false = a permission was skipped on Google's permission screen
 */
export function makeServices(siteConfig) {
	const services = {
		ss: new FakeSpreadsheet(), siteConfig,
		sent: [], alerts: [], errors: [], dialogs: [], cache: new Map(), properties: new Map(),
		mail: { quota: 100, broken: false }, answer: "YES", sheetOpen: true, allowedAll: true, siteDown: false,
	};
	const ui = {
		ButtonSet: { OK: "OK", YES_NO: "YES_NO" },
		Button: { YES: "YES", NO: "NO" },
		alert: (...args) => { services.alerts.push(args.join(" | ")); return args[2] === "YES_NO" ? services.answer : "OK"; },
		showModelessDialog: (page, title) => { services.dialogs.push({ html: page.html, title }); },
		createMenu: (name) => { services.menu = { name, items: [] }; return ui.menu; },
		menu: {
			addItem(label, fn) { services.menu.items.push({ label, fn }); return this; },
			addSeparator() { return this; },
			addToUi() {},
		},
	};
	const page = (html) => ({ html, setWidth() { return this; }, setHeight() { return this; } });
	const lock = { tryLock: () => true, releaseLock() {} };
	services.context = {
		console: { log() {}, warn() {}, error: (message) => { services.errors.push(String(message)); } },
		SpreadsheetApp: {
			getActiveSpreadsheet: () => services.ss,
			openById: () => services.ss,
			flush() {},
			getUi() {
				if (!services.sheetOpen) throw new Error("Cannot call SpreadsheetApp.getUi() from this context.");
				return ui;
			},
			newDataValidation: validationBuilder,
			newConditionalFormatRule: conditionalFormatBuilder,
			DeveloperMetadataLocationType: { COLUMN: "COLUMN" },
			WrapStrategy: { CLIP: "CLIP", WRAP: "WRAP" },
			ProtectionType: { RANGE: "RANGE" },
		},
		CacheService: {
			getScriptCache: () => ({
				get: (k) => (services.cache.has(k) ? services.cache.get(k) : null),
				put(k, v) { assert.ok(k.length <= 250, "cache keys can't be longer than 250 characters"); services.cache.set(k, String(v)); },
			}),
		},
		PropertiesService: {
			getScriptProperties: () => ({
				getProperty: (k) => (services.properties.has(k) ? services.properties.get(k) : null),
				setProperty(k, v) { services.properties.set(k, String(v)); },
			}),
		},
		LockService: { getScriptLock: () => lock, getDocumentLock: () => lock },
		MailApp: {
			getRemainingDailyQuota: () => services.mail.quota,
			sendEmail(message) {
				const people = message.cc ? 2 : 1;
				if (services.mail.broken) throw new Error("Mail service is down");
				if (services.mail.quota < people) throw new Error("Service invoked too many times for one day: email.");
				services.mail.quota -= people;
				services.sent.push({ ...message });
			},
		},
		ScriptApp: {
			AuthMode: { FULL: "FULL" },
			requireAllScopes() { if (!services.allowedAll) throw new Error("Authorization is required to perform that action."); },
		},
		UrlFetchApp: {
			fetch: () => ({ getResponseCode: () => (services.siteDown ? 503 : 200), getContentText: () => JSON.stringify(siteConfig.current) }),
		},
		ContentService: { MimeType: { JSON: "json", TEXT: "text" }, createTextOutput: (text) => ({ text, setMimeType(type) { this.type = type; return this; } }) },
		HtmlService: { createHtmlOutput: page },
		Utilities: {
			formatDate: dayInBoise,
			parseDate: (text) => new Date(`${text.replace(" ", "T")}:00-07:00`),
		},
	};
	return services;
}

/** Runs Code.gs with the pretend services, and returns its functions. */
export function loadScript(services) {
	const context = vm.createContext({ ...services.context });
	vm.runInContext(fs.readFileSync(path.join(ROOT, "apps-script", "Code.gs"), "utf8"), context, { filename: "Code.gs" });
	return context;
}
