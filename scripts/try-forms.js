// Try the application on this computer, without Google.
//
//   npm run try-forms
//
// Then open http://localhost:8090/apply/
//
// This serves a copy of the website with the application open. The form sends
// to the real apps-script/Code.gs, running here with a pretend Sheet and
// pretend email, and answering the way Google does (a redirect, then JSON
// that any site may read). Nothing is saved or emailed for real, and it's all
// forgotten when you stop it with Ctrl+C.
//
// What was saved and emailed:  http://localhost:8090/practice-sheet
// The same as raw data:        /rows?tab=Applications and /emails
//
// To see problems, apply with one of these first names:
//   Netfail (the connection drops), Servererror (the server breaks), or
//   Noemail (saved, but the confirmation email can't be sent).

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { loadSiteDetails, DETAILS_FILE, ROOT } from "../lib/site-details.js";
import { makeServices, loadScript } from "./lib/apps-script-sandbox.js";

const PORT = Number(process.env.PORT || 8090);
const HOME = `http://localhost:${PORT}`;

const { data: site, errors } = loadSiteDetails();
if (errors?.length) {
	console.log("site-details.yaml has mistakes. Run `npm run check` first.");
	process.exit(1);
}

// Open, whatever the real settings say, so it can be tried any time of year.
const config = structuredClone(site.forms_config);
const deadlinePassed = Date.parse(config.application.deadline_iso || "") < Date.now();
config.application.open = true;
if (deadlinePassed) config.application.deadline_iso = "";

const services = makeServices({ current: config });
const script = loadScript(services);
script.setup();
services.alerts.length = 0;

// ---------------------------------------------------------------------------
// The website
// ---------------------------------------------------------------------------

/** Builds a copy of the website whose forms send to this server. */
function buildSite() {
	const folder = fs.mkdtempSync(path.join(os.tmpdir(), "gem-boys-state-"));
	process.on("exit", () => fs.rmSync(folder, { recursive: true, force: true }));
	process.on("SIGINT", () => process.exit());
	process.on("SIGTERM", () => process.exit());
	const settings = path.join(folder, "site-details.yaml");
	let yaml = fs.readFileSync(DETAILS_FILE, "utf8")
		.replace(/^( {2}apps_script_url:).*$/m, `$1 "${HOME}/exec"`)
		.replace(/^( {2}open:).*$/m, "$1 true");
	if (deadlinePassed) yaml = yaml.replace(/^( {2}application_deadline:).*$/m, '$1 ""');
	fs.writeFileSync(settings, yaml);
	const output = path.join(folder, "site");
	execFileSync(process.execPath, [path.join(ROOT, "node_modules", "@11ty", "eleventy", "cmd.cjs"), "--quiet", `--output=${output}`], {
		cwd: ROOT, env: { ...process.env, SITE_DETAILS_FILE: settings }, stdio: ["ignore", "ignore", "inherit"],
	});
	return output;
}

const siteFolder = buildSite();
const TYPES = {
	".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
	".json": "application/json; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2",
	".xml": "application/xml; charset=utf-8", ".txt": "text/plain; charset=utf-8", ".pdf": "application/pdf",
};

function sendPage(res, pathname) {
	let file;
	try { file = path.join(siteFolder, decodeURIComponent(pathname)); } catch { file = ""; }
	if (file.startsWith(siteFolder) && fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
	const found = file.startsWith(siteFolder) && fs.existsSync(file);
	if (!found) file = path.join(siteFolder, "404.html");
	res.writeHead(found ? 200 : 404, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
	fs.createReadStream(file).pipe(res);
}

// ---------------------------------------------------------------------------
// The pretend Google
// ---------------------------------------------------------------------------

const answers = new Map();
let counter = 0;

function send(res, status, type, body) {
	res.writeHead(status, { "Content-Type": `${type}; charset=utf-8`, "Access-Control-Allow-Origin": "*" });
	res.end(body);
}

const escapeHtml = (text) => String(text ?? "").replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** A page showing the pretend Sheet's rows and the emails that would go out. */
function practiceSheet() {
	const tabs = ["Applications", "Sponsor inquiries"].map((name) => {
		const sheet = services.ss.getSheetByName(name);
		const [titles, ...rows] = sheet.getRange(1, 1, sheet.getLastRow(), sheet.getLastColumn()).getDisplayValues();
		const cells = (row, tag) => `<tr>${row.map((cell) => `<${tag}><div${cell.length > 120 ? ' class="long"' : ""}>${escapeHtml(cell)}</div></${tag}>`).join("")}</tr>`;
		return `<h2>${name}</h2>${rows.length ? `<div class="scroll" tabindex="0"><table>${cells(titles, "th")}${rows.map((row) => cells(row, "td")).join("")}</table></div>` : "<p>Nothing yet.</p>"}`;
	});
	const emails = services.sent.map((email) => `<article><p><b>To:</b> ${escapeHtml(email.to)}${email.cc ? `<br><b>Copy to:</b> ${escapeHtml(email.cc)}` : ""}<br><b>Subject:</b> ${escapeHtml(email.subject)}</p><pre>${escapeHtml(email.body)}</pre></article>`);
	return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Practice Sheet</title>
<style>
	body { max-width: 1200px; margin: 0 auto; padding: 24px 20px 48px; font: 16px/1.55 system-ui, "Segoe UI", Roboto, sans-serif; color: #0d1726; background: #fff; }
	h1 { margin: 0 0 8px; font-size: 26px; }
	h2 { margin: 32px 0 8px; font-size: 19px; color: #8c1230; }
	a { color: #8c1230; }
	.scroll { overflow-x: auto; border: 1px solid #d8dee8; }
	table { border-collapse: collapse; font-size: 14px; }
	th { color: #fff; background: #0a1f3d; text-align: left; white-space: nowrap; }
	th, td { padding: 6px 10px; border: 1px solid #d8dee8; vertical-align: top; }
	td div { min-width: 70px; max-height: 7.5em; overflow-y: auto; white-space: pre-wrap; }
	td .long { width: 340px; }
	article { margin: 12px 0; padding: 4px 16px 12px; border: 1px solid #d8dee8; border-radius: 8px; }
	pre { margin: 0; font: inherit; white-space: pre-wrap; overflow-wrap: anywhere; }
</style>
</head>
<body>
<h1>Practice Sheet</h1>
<p>This stands in for the Google Sheet and the emails. Nothing here is real, and it's forgotten when you stop the practice site. <a href="/apply/">Apply</a> · <a href="/reader">Open the reading window</a></p>
${tabs.join("\n")}
<h2>Emails that would be sent</h2>
${emails.length ? emails.join("\n") : "<p>Nothing yet.</p>"}
</body>
</html>`;
}

// Stands in for google.script.run, which only exists inside Google Sheets.
const GOOGLE_STUB = `<script>
	const run = (ok, failed) => ({
		withSuccessHandler: (fn) => run(fn, failed),
		withFailureHandler: (fn) => run(ok, fn),
		getApplicationForReader: (row, step) => fetch("/read?row=" + row + "&step=" + step).then((r) => r.json())
			.then((answer) => (answer.error ? failed({ message: answer.error }) : ok(answer))),
	});
	const google = { script: { run: run() } };
</script>`;

const GET = {
	"/exec": (res) => send(res, 200, "application/json", script.doGet().text),
	"/echo": (res, query) => {
		const out = answers.get(query.get("id"));
		if (!out) return send(res, 404, "text/plain", "Not found");
		return send(res, 200, out.type === "text" ? "text/plain" : "application/json", out.text);
	},
	"/practice-sheet": (res) => send(res, 200, "text/html", practiceSheet()),
	"/rows": (res, query) => {
		const sheet = services.ss.getSheetByName(query.get("tab") || "Applications");
		send(res, 200, "application/json", JSON.stringify(sheet ? script.readRecords_(sheet).records : [], null, 2));
	},
	"/emails": (res) => send(res, 200, "application/json", JSON.stringify(services.sent, null, 2)),
	"/reader": (res) => {
		script.readApplications();
		const dialog = services.dialogs.at(-1);
		if (!dialog) return send(res, 200, "text/plain", services.alerts.at(-1));
		return send(res, 200, "text/html", dialog.html.replace("<head>", () => `<head>${GOOGLE_STUB}`));
	},
	"/read": (res, query) => {
		let answer;
		try { answer = script.getApplicationForReader(query.get("row"), query.get("step")); } catch (err) { answer = { error: err.message }; }
		send(res, 200, "application/json", JSON.stringify(answer));
	},
};

function receive(req, res) {
	let body = "";
	req.on("data", (chunk) => { body += chunk; });
	req.on("end", () => {
		const type = req.headers["content-type"] || "";
		const event = { postData: { contents: body, type, length: body.length }, parameters: {} };
		if (type.includes("application/x-www-form-urlencoded")) {
			for (const [k, v] of new URLSearchParams(body)) event.parameters[k] = [v];
		}
		let parsed = {};
		try { parsed = JSON.parse(body); } catch { /* an ordinary form post */ }
		if (parsed.first_name === "Netfail") return req.socket.destroy();
		if (parsed.first_name === "Servererror") return send(res, 500, "text/plain", "Server error");
		services.mail.broken = parsed.first_name === "Noemail";
		services.mail.quota = 100;
		const out = script.doPost(event);
		const id = String(++counter);
		answers.set(id, out);
		console.log(`POST ${parsed.form || event.parameters.form?.[0] || "?"} (content-type: ${type}) -> ${out.text.slice(0, 200)}`);
		services.errors.splice(0).forEach((message) => console.log(`  script error: ${message}`));
		// Google answers a web app POST with a redirect to the result. The
		// redirect itself must allow any origin, or browsers stop there.
		res.writeHead(302, { Location: `${HOME}/echo?id=${id}`, "Access-Control-Allow-Origin": "*" });
		return res.end();
	});
}

http.createServer((req, res) => {
	const url = new URL(req.url, HOME);
	if (req.method === "OPTIONS") {
		console.log("!! Preflight request received. The website should never need one.");
		return send(res, 405, "text/plain", "No preflight support (just like Apps Script)");
	}
	if (req.method === "POST" && url.pathname === "/exec") return receive(req, res);
	if (req.method !== "GET") return send(res, 405, "text/plain", "Not allowed");
	if (Object.hasOwn(GET, url.pathname)) return GET[url.pathname](res, url.searchParams);
	return sendPage(res, url.pathname);
}).listen(PORT, () => {
	console.log(`The practice site is running at ${HOME}/apply/`);
	console.log(`See what was saved and emailed at ${HOME}/practice-sheet`);
});
