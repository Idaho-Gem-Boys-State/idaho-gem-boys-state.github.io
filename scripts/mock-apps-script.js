// A pretend Apps Script web app for trying the forms on this computer.
// It runs the real apps-script/*.gs code with an in-memory Sheet, and
// answers the way Google does (a redirect, then JSON anyone may read).
//
// 1. Run:  npm run mock-forms
// 2. Copy site-details.yaml somewhere outside the project, set
//      online:  apps_script_url: "http://localhost:8090/exec"
//      application:  open: true
//    and preview with SITE_DETAILS_FILE pointing at the copy
//    (see docs/FOR-DEVELOPERS.md).
// Saved rows: http://localhost:8090/rows?tab=Applications
// Sent email: http://localhost:8090/emails

import http from "node:http";
import { loadSiteDetails } from "../lib/site-details.js";
import { makeServices, loadScript } from "./lib/apps-script-sandbox.js";

const PORT = Number(process.env.PORT || 8090);
const config = structuredClone(loadSiteDetails().data.forms_config);
config.application.open = true; // so the form can be tried any time of year
config.application.deadline_iso = "";
const services = makeServices({ current: config });
const script = loadScript(services);
const answers = new Map();
let counter = 0;

const send = (res, status, type, body, extra = {}) => {
	res.writeHead(status, { "Content-Type": type, "Access-Control-Allow-Origin": "*", ...extra });
	res.end(body);
};

http.createServer((req, res) => {
	const url = new URL(req.url, `http://localhost:${PORT}`);
	if (req.method === "OPTIONS") {
		console.log("!! Preflight request received. The website should never need one.");
		return send(res, 405, "text/plain", "No preflight support (just like Apps Script)");
	}
	if (req.method === "GET" && url.pathname === "/exec") {
		return send(res, 200, "application/json", script.doGet().text);
	}
	if (req.method === "GET" && url.pathname === "/echo") {
		const out = answers.get(url.searchParams.get("id"));
		if (!out) return send(res, 404, "text/plain", "Not found");
		return out.html
			? send(res, 200, "text/html; charset=utf-8", out.html)
			: send(res, 200, "application/json; charset=utf-8", out.text);
	}
	if (req.method === "GET" && url.pathname === "/rows") {
		const sheet = services.ss.getSheetByName(url.searchParams.get("tab") || "Applications");
		const rows = sheet ? script.readRecords_(sheet).records : [];
		return send(res, 200, "application/json", JSON.stringify(rows, null, 2));
	}
	if (req.method === "GET" && url.pathname === "/emails") {
		return send(res, 200, "application/json", JSON.stringify(services.sent, null, 2));
	}
	if (req.method === "POST" && url.pathname === "/exec") {
		let body = "";
		req.on("data", (chunk) => { body += chunk; });
		req.on("end", () => {
			const type = req.headers["content-type"] || "";
			const event = { postData: { contents: body, type, length: body.length }, parameters: {} };
			if (type.includes("application/x-www-form-urlencoded")) {
				for (const [k, v] of new URLSearchParams(body)) event.parameters[k] = [v];
			}
			let parsed = {};
			try { parsed = JSON.parse(body); } catch { /* form post */ }
			// Test hooks: a first name of "Netfail" drops the connection; "Servererror" returns HTTP 500.
			if (parsed.first_name === "Netfail") return req.socket.destroy();
			if (parsed.first_name === "Servererror") return send(res, 500, "text/plain", "Server error");
			const out = script.doPost(event);
			const id = String(++counter);
			answers.set(id, out);
			console.log(`POST ${parsed.form || event.parameters.form?.[0] || "?"} (content-type: ${type}) -> ${out.text || "HTML page"}`);
			// Google answers a web app POST with a redirect to the result. The
			// redirect itself must allow any origin, or browsers stop there.
			res.writeHead(302, { Location: `http://localhost:${PORT}/echo?id=${id}`, "Access-Control-Allow-Origin": "*" });
			res.end();
		});
		return undefined;
	}
	return send(res, 404, "text/plain", "Not found");
}).listen(PORT, () => {
	console.log(`Pretend Apps Script running at http://localhost:${PORT}/exec`);
});
