// Stand-ins for the Google services the Apps Script uses (Sheets, email,
// cache, locks, and web fetches), so apps-script/*.gs can run on this
// computer. Used by scripts/test-apps-script.js and scripts/mock-apps-script.js.

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import assert from "node:assert/strict";
import { ROOT } from "../../lib/site-details.js";

export const colLetter = (n) => { let s = ""; while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); } return s; };
const colNumber = (letters) => [...letters].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);

class FakeRange {
	constructor(sheet, row, col, rows = 1, cols = 1, wholeColumn = false) {
		Object.assign(this, { sheet, row, col, rows, cols, wholeColumn });
	}
	getRow() { return this.row; }
	getColumn() { return this.col; }
	getLastRow() { return this.row + this.rows - 1; }
	getLastColumn() { return this.col + this.cols - 1; }
	getA1Notation() { return `${colLetter(this.col)}${this.row}`; }
	getValue() { return this.sheet.get(this.row, this.col); }
	setValue(v) { this.sheet.set(this.row, this.col, v); return this; }
	getValues() {
		return Array.from({ length: this.rows }, (_, r) => Array.from({ length: this.cols }, (_, c) => this.sheet.get(this.row + r, this.col + c)));
	}
	setValues(values) {
		assert.equal(values.length, this.rows, "setValues: row count must match the range");
		values.forEach((line, r) => { assert.equal(line.length, this.cols, "setValues: column count must match"); line.forEach((v, c) => this.sheet.set(this.row + r, this.col + c, v)); });
		return this;
	}
	clearContent() { for (let r = 0; r < this.rows; r++) for (let c = 0; c < this.cols; c++) this.sheet.set(this.row + r, this.col + c, ""); return this; }
	setNote(note) { this.sheet.notes[`${this.row},${this.col}`] = note; return this; }
	getNote() { return this.sheet.notes[`${this.row},${this.col}`] || ""; }
	addDeveloperMetadata(key, value) {
		assert.ok(this.wholeColumn, "metadata must be added to a whole column");
		this.sheet.meta.push({ key, value, col: this.col });
		return this;
	}
	createFilter() { this.sheet.filter = { getRange: () => this, remove: () => { this.sheet.filter = null; } }; return this.sheet.filter; }
	protect() { const p = { description: "", setDescription(d) { this.description = d; return this; }, setWarningOnly() { return this; }, getDescription() { return this.description; }, remove() {} }; return p; }
	merge() { return this; }
	setDataValidation(rule) { this.sheet.validations.push({ col: this.col, rule }); return this; }
}
for (const name of ["setFontWeight", "setFontColor", "setBackground", "setVerticalAlignment", "setWrap", "setNumberFormat", "setWrapStrategy", "setFontSize"]) {
	FakeRange.prototype[name] = function () { return this; };
}

class FakeSheet {
	constructor(ss, name) {
		Object.assign(this, { ss, name, cells: new Map(), maxRows: 1000, maxCols: 26, meta: [], notes: {}, filter: null, validations: [], activeRange: null });
	}
	getName() { return this.name; }
	get(r, c) { return this.cells.has(`${r},${c}`) ? this.cells.get(`${r},${c}`) : ""; }
	set(r, c, v) {
		if (r > this.maxRows) this.maxRows = r;
		if (c > this.maxCols) this.maxCols = c;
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
	appendRow(values) { const r = this.getLastRow() + 1; values.forEach((v, i) => this.set(r, i + 1, v)); }
	createDeveloperMetadataFinder() {
		return { withKey: (key) => ({ find: () => this.meta.filter((m) => m.key === key).map((m) => ({
			getValue: () => m.value,
			getLocation: () => ({ getLocationType: () => "COLUMN", getColumn: () => ({ getColumn: () => m.col }) }),
		})) }) };
	}
	getActiveRange() { return this.activeRange; }
	activate() { this.ss.active = this; }
	clear() { this.cells.clear(); }
	getFilter() { return this.filter; }
	getProtections() { return []; }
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
	setActiveSheet(s) { this.active = s; return s; }
	getActiveSheet() { return this.active; }
	moveActiveSheet(pos) { this.sheets = this.sheets.filter((s) => s !== this.active); this.sheets.splice(pos - 1, 0, this.active); }
	getId() { return "test-sheet-id"; }
	getUrl() { return "https://docs.google.com/spreadsheets/d/test-sheet-id/edit"; }
	setSpreadsheetTimeZone() {}
	toast() {}
}

export function makeServices(siteConfig) {
	const store = new Map();
	const sent = [];
	const alerts = [];
	const ss = new FakeSpreadsheet();
	const chain = () => new Proxy({}, { get: (t, prop) => (prop === "build" ? () => ({}) : () => chain()) });
	const ui = {
		ButtonSet: { OK: "OK", YES_NO: "YES_NO" },
		Button: { YES: "YES", NO: "NO" },
		alert: (...args) => { alerts.push(args.join(" | ")); return "YES"; },
		createMenu: () => ({ addItem() { return this; }, addSeparator() { return this; }, addToUi() {} }),
	};
	return {
		ss, sent, alerts, siteConfig,
		context: {
			console: { log() {}, warn() {}, error() {} },
			SpreadsheetApp: {
				getActiveSpreadsheet: () => ss,
				openById: () => ss,
				flush: () => {},
				getUi: () => ui,
				newDataValidation: chain,
				newConditionalFormatRule: chain,
				DeveloperMetadataLocationType: { COLUMN: "COLUMN" },
				WrapStrategy: { CLIP: "CLIP", WRAP: "WRAP" },
				ProtectionType: { RANGE: "RANGE" },
			},
			CacheService: { getScriptCache: () => ({ get: (k) => (store.has(k) ? store.get(k) : null), put: (k, v) => { store.set(k, String(v)); } }) },
			PropertiesService: { getScriptProperties: () => ({ setProperty() {}, getProperty: () => "test-sheet-id" }) },
			LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }), getDocumentLock: () => ({ tryLock: () => true, releaseLock() {} }) },
			MailApp: { getRemainingDailyQuota: () => 100, sendEmail: (m) => { sent.push(m); } },
			UrlFetchApp: { fetch: () => ({ getResponseCode: () => 200, getContentText: () => JSON.stringify(siteConfig.current) }) },
			ContentService: { MimeType: { JSON: "json" }, createTextOutput: (text) => ({ text, setMimeType() { return this; } }) },
			HtmlService: { createHtmlOutput: (html) => ({ html, setTitle() { return this; } }) },
			Utilities: { formatDate: (d) => d.toISOString().slice(0, 10) },
		},
	};
}

export function loadScript(services) {
	const ctx = vm.createContext({ ...services.context });
	for (const file of ["Code.gs", "Sheet.gs", "Matching.gs"]) {
		vm.runInContext(fs.readFileSync(path.join(ROOT, "apps-script", file), "utf8"), ctx, { filename: file });
	}
	return ctx;
}
