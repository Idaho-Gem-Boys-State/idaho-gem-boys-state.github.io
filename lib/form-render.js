// Builds the HTML for the Apply and Sponsor page forms from the questions
// in site-details.yaml. Used by the shortcodes in lib/shortcodes.js.
//
// The forms work without JavaScript (a normal form post to the Apps
// Script). src/assets/js/forms.js upgrades them: it checks answers in the
// browser, sends them in the background, and shows the result on the page.
//
// Like the other shortcodes, everything returned here has no blank lines,
// so Markdown keeps treating it as HTML.

import { md } from "./markdown.js";

const esc = (value) => String(value ?? "")
	.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const icon = (name) => `<svg class="icon" aria-hidden="true" focusable="false"><use href="#i-${name}"></use></svg>`;

const INPUT_TYPES = { text: "text", email: "email", phone: "tel", date: "date", zip: "text", number: "text" };

function renderQuestion(q, formId) {
	const fid = `${formId}-${q.id}`;
	const helpId = q.help ? `${fid}-help` : "";
	const errorId = `${fid}-error`;
	const describedBy = [helpId, errorId].filter(Boolean).join(" ");
	const optional = q.required ? "" : ' <span class="field__optional">(optional)</span>';
	const help = q.help ? `<p class="field__help" id="${helpId}">${md.renderInline(q.help)}</p>` : "";
	const error = `<p class="field__error" id="${errorId}" hidden></p>`;
	const attrs = [
		`id="${fid}"`,
		`name="${esc(q.id)}"`,
		`aria-describedby="${describedBy}"`,
		q.required ? "required" : "",
		q.autocomplete ? `autocomplete="${esc(q.autocomplete)}"` : "",
	].filter(Boolean).join(" ");
	const data = `data-field="${esc(q.id)}" data-type="${esc(q.type)}" data-label="${esc(q.column || q.label)}"`;

	if (q.type === "checkbox") {
		return `<div class="field field--check field--wide" ${data}><input type="checkbox" value="yes" ${attrs}><label for="${fid}">${esc(q.label)}${optional}</label>${help}${error}</div>`;
	}
	if (q.type === "textarea") {
		return `<div class="field field--wide" ${data}><label for="${fid}">${esc(q.label)}${optional}</label>${help}<textarea ${attrs} maxlength="${q.max}" rows="6"></textarea><p class="field__count" aria-hidden="true"><span data-count>0</span> / ${q.max}</p>${error}</div>`;
	}
	if (q.type === "select" || q.type === "county") {
		const options = (q.options || []).map((o) => `<option>${esc(o)}</option>`).join("");
		return `<div class="field" ${data}><label for="${fid}">${esc(q.label)}${optional}</label>${help}<select ${attrs}><option value="">Choose one</option>${options}</select>${error}</div>`;
	}
	const type = INPUT_TYPES[q.type] || "text";
	const extra = (q.type === "zip" || q.type === "number") ? ' inputmode="numeric"' : "";
	return `<div class="field" ${data}><label for="${fid}">${esc(q.label)}${optional}</label>${help}<input type="${type}" ${attrs} maxlength="${q.max}"${extra}>${error}</div>`;
}

// The <form> itself, shared by both forms.
function renderForm({ kind, formId, sections, endpoint, submitLabel, programEmail, deadlineIso, closedMessage, successTitle }) {
	const action = endpoint ? ` action="${esc(endpoint)}" method="post"` : "";
	const fieldsets = sections.map((section) => {
		const fields = section.questions.map((q) => renderQuestion(q, formId)).join("");
		return section.title
			? `<fieldset class="form-section"><legend class="form-section__title">${esc(section.title)}</legend><div class="form-grid">${fields}</div></fieldset>`
			: `<div class="form-grid">${fields}</div>`;
	}).join("");
	const disabled = endpoint ? "" : " disabled";
	const dataAttrs = [
		`data-gbs-form="${esc(kind)}"`,
		endpoint ? `data-endpoint="${esc(endpoint)}"` : "",
		`data-program-email="${esc(programEmail)}"`,
		deadlineIso ? `data-deadline="${esc(deadlineIso)}"` : "",
		closedMessage ? `data-closed-message="${esc(closedMessage)}"` : "",
		`data-success-title="${esc(successTitle)}"`,
	].filter(Boolean).join(" ");
	return `<div class="gbs-form-wrap">` +
		`<form class="gbs-form" id="${formId}"${action} ${dataAttrs}>` +
		`<div class="form-errors" tabindex="-1" data-form-errors hidden></div>` +
		`<p class="form-note">All questions are required unless they're marked (optional).</p>` +
		`<input type="hidden" name="form" value="${esc(kind)}">` +
		`<input type="hidden" name="_format" value="html">` +
		`<div class="form-hp" aria-hidden="true"><label for="${formId}-hp">Leave this box empty</label><input type="text" id="${formId}-hp" name="hp" tabindex="-1" autocomplete="off"></div>` +
		fieldsets +
		`<div class="form-submit"><button type="submit" class="btn btn--garnet btn--lg" data-submit${disabled}>${esc(submitLabel)}</button>` +
		`<p class="form-status" role="status" data-form-status></p></div>` +
		`</form>` +
		`<div class="form-result" tabindex="-1" data-form-result hidden></div>` +
		`</div>`;
}

function notConnectedNotice(what) {
	return `<div class="callout callout--gold" role="note"><p class="callout__title">${icon("star")}Not connected yet</p><div class="callout__body"><p>The ${what} can't be sent yet. [TODO: Add the Apps Script address to site-details.yaml, section 14. See SETUP.md.]</p></div></div>`;
}

// The Apply page body.
export function renderApplication(site) {
	const app = site.application;
	if (!app.open_now) {
		const list = app.sections.map((section) =>
			`<h3>${esc(section.title)}</h3><ul role="list" class="question-list">${section.questions.map((q) =>
				`<li>${esc(q.label)}${q.required ? "" : ' <span class="field__optional">(optional)</span>'}</li>`).join("")}</ul>`).join("");
		return `<div class="callout callout--gold" role="note"><p class="callout__title">${icon("star")}The application is closed right now</p><div class="callout__body"><p>${esc(app.closed_message)}</p></div></div>` +
			`<h2>What the application asks</h2><p>Here are the questions, so you can get ready.</p>${list}`;
	}
	const before = app.before_you_start.length
		? `<div class="callout" role="note"><p class="callout__title">${icon("star")}Before you start</p><div class="callout__body"><ul role="list">${app.before_you_start.map((item) => `<li>${md.renderInline(item)}</li>`).join("")}</ul></div></div>`
		: "";
	const deadline = site.session.announced
		? `<p class="form-deadline">${icon("clock")}<span>Applications are due <strong>${esc(site.session.deadline_text)}</strong>.</span></p>`
		: "";
	return (app.connected ? "" : notConnectedNotice("application")) + deadline + before + renderForm({
		kind: "application",
		formId: "application",
		sections: app.sections,
		endpoint: site.online.apps_script_url,
		submitLabel: "Submit application",
		programEmail: site.contact.email,
		deadlineIso: app.deadline_iso,
		closedMessage: app.closed_message,
		successTitle: "Application received",
	});
}

// The program sponsor inquiry form on the Sponsor page.
export function renderSponsorInquiry(site) {
	return (site.online.apps_script_url ? "" : notConnectedNotice("sponsor inquiry form")) + renderForm({
		kind: "sponsor_inquiry",
		formId: "sponsor-inquiry",
		sections: [{ title: "", questions: site.sponsors.inquiry.questions }],
		endpoint: site.online.apps_script_url,
		submitLabel: "Send inquiry",
		programEmail: site.contact.email,
		successTitle: "Message sent",
	});
}

// Program sponsor level cards.
export function renderSponsorLevels(site) {
	const cards = site.sponsors.levels.map((level) => {
		const benefits = level.benefits.map((b) => `<li>${icon("check")}<span>${esc(b)}</span></li>`).join("");
		const availability = level.sold_out
			? '<p class="level__spots"><span class="badge badge--sold-out">Sold out</span></p>'
			: `<p class="level__spots">${esc(level.spots_text)}</p>`;
		return `<li class="level${level.sold_out ? " level--sold-out" : ""}"><h3 class="level__name">${esc(level.name)}</h3><p class="level__amount">${esc(level.amount_text)}</p>${availability}<ul class="level__benefits" role="list">${benefits}</ul></li>`;
	}).join("");
	return `<ul class="levels" role="list">${cards}</ul>`;
}

// The embedded Zeffy giving form, or a "coming soon" note.
export function renderZeffy(site) {
	const url = site.online.zeffy_url;
	if (!url) {
		return `<div class="callout" role="note"><p class="callout__title">${icon("star")}Online giving is coming soon</p><div class="callout__body"><p>In the meantime, you can give by check (see below) or email <a href="mailto:${esc(site.contact.email)}">${esc(site.contact.email)}</a>.</p></div></div>`;
	}
	return `<div class="zeffy"><iframe class="zeffy__frame" title="Online giving form, powered by Zeffy" src="${esc(url)}" loading="lazy" allow="payment"></iframe></div>` +
		`<p class="zeffy__fallback">Trouble seeing the form? <a href="${esc(url)}">Open the giving form on its own page</a>.</p>`;
}

// Mailing address for sponsor checks.
export function renderCheckAddress(site) {
	const lines = site.sponsors.check_mailing_address;
	const address = lines.length
		? `<address class="mail-address">${lines.map(esc).join("<br>")}</address>`
		: `<p>[TODO: Mailing address for sponsor checks, set in site-details.yaml, section 16.]</p>`;
	return `${address}<p><strong>Make checks payable to:</strong> ${esc(site.cost.check_payable_to_text)}</p>`;
}

// "Thank you to our sponsors", only when there are sponsors to thank.
export function renderSponsorThanks(site) {
	const list = site.sponsors.thank_you;
	if (!list.length) return "";
	const groups = site.sponsors.levels.map((level) => {
		const names = list.filter((t) => t.level === level.name).map((t) => `<li>${esc(t.name)}</li>`).join("");
		return names ? `<h3>${esc(level.name)}s</h3><ul role="list" class="sponsor-names">${names}</ul>` : "";
	}).join("");
	return `<h2 id="thank-you">Thank you to our sponsors</h2>${groups}`;
}
