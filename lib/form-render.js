// Builds the HTML for the Apply and Sponsor page forms from the questions
// in site-details.yaml. Used by the shortcodes in lib/shortcodes.js.
//
// The forms work without JavaScript (a normal form post to the Apps
// Script). src/assets/js/forms.js upgrades them: it checks answers in the
// browser, saves the application on the device, sends it in the background,
// and shows questions only when they're needed.
//
// Like the other shortcodes, everything returned here has no blank lines,
// so Markdown keeps treating it as HTML.

import { md } from "./markdown.js";

const esc = (value) => String(value ?? "")
	.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
// Words people read get curly apostrophes, like the rest of the site.
const text = (value) => esc(value).replace(/(\w)'(\w)/g, "$1’$2");
const icon = (name) => `<svg class="icon" aria-hidden="true" focusable="false"><use href="#i-${name}"></use></svg>`;

// How long answers are saved on the device, in days.
const DRAFT_DAYS = 30;

const INPUT_TYPES = { email: "email", phone: "tel", date: "date" };
const INPUT_MODES = { zip: "numeric", number: "numeric", gpa: "decimal" };
const WIDE_TYPES = new Set(["choice", "payment", "textarea", "list", "checkbox"]);

// "Aim for 150 to 300 words."
function wordGoal(q) {
	if (q.min_words && q.max_words) return `Aim for ${q.min_words} to ${q.max_words} words.`;
	if (q.max_words) return `Up to ${q.max_words} words.`;
	if (q.min_words) return `At least ${q.min_words} words.`;
	return "";
}

// The (optional) and "only if…" notes after a question. The "only if" note
// is for browsers without JavaScript, which see every question at once.
function labelNotes(q) {
	const optional = q.required ? "" : ' <span class="field__optional">(optional)</span>';
	const condition = q.condition ? ` <span class="field__condition">(${text(q.condition)})</span>` : "";
	return optional + condition;
}

function renderQuestion(q, formId) {
	const fid = `${formId}-${q.id}`;
	const name = esc(q.id);
	const helpText = [q.help, wordGoal(q)].filter(Boolean).join(" ");
	const helpId = `${fid}-help`;
	const errorId = `${fid}-error`;
	const describedBy = [helpText ? helpId : "", errorId].filter(Boolean).join(" ");
	const help = helpText ? `<p class="field__help" id="${helpId}">${md.renderInline(helpText)}</p>` : "";
	const error = `<p class="field__error" id="${errorId}" hidden></p>`;
	const label = `${text(q.label)}${labelNotes(q)}`;

	// Questions that aren't always asked are checked by forms.js and the Apps
	// Script, not by the browser, which would insist on an answer every time.
	const required = q.required && !q.show_if ? " required" : "";
	const attrs = `id="${fid}" name="${name}" aria-describedby="${describedBy}"${required}` +
		(q.autocomplete ? ` autocomplete="${esc(q.autocomplete)}"` : "");
	const data = [
		`data-field="${name}"`,
		`data-type="${esc(q.type)}"`,
		`data-question="${text(q.label)}"`,
		q.required ? "data-required" : "",
		q.show_if ? `data-show-if="${esc(q.show_if.question)}" data-show-is="${esc(JSON.stringify(q.show_if.is))}"` : "",
		q.min_words ? `data-min-words="${q.min_words}"` : "",
		q.max_words ? `data-max-words="${q.max_words}"` : "",
		q.max ? `data-max="${q.max}"` : "",
	].filter(Boolean).join(" ");
	const wide = WIDE_TYPES.has(q.type) ? " field--wide" : "";

	switch (q.type) {
		case "checkbox":
			return `<div class="field field--check${wide}" ${data}><input type="checkbox" value="yes" ${attrs}><label for="${fid}">${label}</label>${help}${error}</div>`;

		case "textarea": {
			const counter = q.max_words || q.min_words
				? `<p class="field__count" data-words-shown aria-hidden="true"></p><p class="visually-hidden" role="status" data-words-spoken></p>`
				: `<p class="field__count" aria-hidden="true"><span data-count>0</span> / ${q.max}</p>`;
			// Word-counted answers have no maxlength: browsers would silently cut
			// off the end of a pasted answer. forms.js asks to shorten it instead.
			const limit = q.max_words || q.min_words ? "" : ` maxlength="${q.max}"`;
			return `<div class="field${wide}" ${data}><label for="${fid}">${label}</label>${help}<textarea ${attrs}${limit} rows="${q.required && q.max_words ? 9 : 6}"></textarea>${counter}${error}</div>`;
		}

		case "select":
		case "state":
		case "county": {
			const options = (q.options || []).map((o) => `<option${o === q.default ? " selected" : ""}>${esc(o)}</option>`).join("");
			const blank = q.default ? "" : '<option value="">Choose one</option>';
			return `<div class="field" ${data}><label for="${fid}">${label}</label>${help}<select ${attrs}>${blank}${options}</select>${error}</div>`;
		}

		case "choice": {
			const options = (q.options || []).map((o, i) => {
				const oid = `${fid}-${i + 1}`;
				return `<label class="choice" for="${oid}"><input type="radio" id="${oid}" name="${name}" value="${esc(o)}"${o === q.default ? " checked" : ""}${required}><span>${text(o)}</span></label>`;
			}).join("");
			return `<fieldset class="field field--group${wide}" role="radiogroup" aria-describedby="${describedBy}"${q.required ? ' aria-required="true"' : ""} ${data}><legend>${label}</legend>${help}<div class="choices">${options}</div>${error}</fieldset>`;
		}

		case "payment": {
			const card = (value, main) => {
				const option = q.payment[value];
				const oid = `${fid}-${value}`;
				const badge = option.badge ? ` <span class="pay-option__badge">${text(option.badge)}</span>` : "";
				const details = option.details ? `<span class="pay-option__details">${text(option.details)}</span>` : "";
				return `<label class="pay-option${main ? " pay-option--main" : ""}" for="${oid}"><input type="radio" id="${oid}" name="${name}" value="${value}"${value === q.default ? " checked" : ""}${required}><span class="pay-option__text"><span class="pay-option__label">${text(option.label)}</span>${badge}${details}</span></label>`;
			};
			return `<fieldset class="field field--group${wide}" role="radiogroup" aria-describedby="${describedBy}"${q.required ? ' aria-required="true"' : ""} ${data}><legend>${label}</legend>${help}<div class="pay-options">${card("help", true)}${card("self", false)}</div>${error}</fieldset>`;
		}

		case "list": {
			// Every row is in the page, so this works without JavaScript. forms.js
			// shows one row to start with and adds more when asked.
			const rows = Array.from({ length: q.max_rows }, (_, r) => {
				const cells = q.columns.map((column, c) => {
					const cid = `${fid}-${r + 1}-${c + 1}`;
					return `<div class="row__cell"><label for="${cid}">${text(column)}<span class="visually-hidden"> (number ${r + 1})</span></label><input type="text" id="${cid}" name="${name}_r${r + 1}_c${c + 1}" maxlength="${q.max}" autocomplete="off" aria-describedby="${errorId}"></div>`;
				}).join("");
				return `<li class="row" data-row><span class="row__number" aria-hidden="true">${r + 1}</span><div class="row__cells">${cells}</div><button type="button" class="row__remove" data-remove-row hidden>Remove<span class="visually-hidden"> number ${r + 1}</span></button></li>`;
			}).join("");
			return `<fieldset class="field field--group${wide}" aria-describedby="${describedBy}" ${data}><legend>${label}</legend>${help}<ol class="rows" role="list" data-rows>${rows}</ol><button type="button" class="btn btn--ghost-dark btn--sm" data-add-row hidden>Add another</button>${error}</fieldset>`;
		}

		default: {
			const type = INPUT_TYPES[q.type] || "text";
			const mode = INPUT_MODES[q.type] ? ` inputmode="${INPUT_MODES[q.type]}"` : "";
			const limit = type === "date" ? "" : ` maxlength="${q.max}"`;
			return `<div class="field" ${data}><label for="${fid}">${label}</label>${help}<input type="${type}" ${attrs}${limit}${mode}>${error}</div>`;
		}
	}
}

// The <form> itself, shared by both forms.
function renderForm({ kind, formId, sections, endpoint, submitLabel, programEmail, deadlineIso, deadlineMessage, successTitle, draftKey, thanksUrl }) {
	const action = endpoint ? ` action="${esc(endpoint)}" method="post"` : "";
	const fieldsets = sections.map((section, i) => {
		const fields = section.questions.map((q) => renderQuestion(q, formId)).join("");
		if (!section.title) return `<div class="form-grid">${fields}</div>`;
		const part = sections.length > 2 ? `<span class="form-section__part">Part ${i + 1} of ${sections.length}</span>` : "";
		const introId = `${formId}-part-${i + 1}-intro`;
		const open = section.intro ? `<fieldset class="form-section form-section--handoff" aria-describedby="${introId}">` : '<fieldset class="form-section">';
		const intro = section.intro ? `<p class="form-section__intro" id="${introId}">${text(section.intro)}</p>` : "";
		return `${open}<legend class="form-section__title">${part}${text(section.title)}</legend>${intro}<div class="form-grid">${fields}</div></fieldset>`;
	}).join("");
	const disabled = endpoint ? "" : " disabled";
	const dataAttrs = [
		`data-gbs-form="${esc(kind)}"`,
		endpoint ? `data-endpoint="${esc(endpoint)}"` : "",
		`data-program-email="${esc(programEmail)}"`,
		deadlineIso ? `data-deadline="${esc(deadlineIso)}"` : "",
		deadlineMessage ? `data-deadline-message="${esc(deadlineMessage)}"` : "",
		draftKey ? `data-draft-key="${esc(draftKey)}" data-draft-days="${DRAFT_DAYS}"` : "",
		successTitle ? `data-success-title="${esc(successTitle)}"` : "",
	].filter(Boolean).join(" ");
	// forms.js shows these two notes, and the buttons in them, when they apply.
	const restored = draftKey
		? `<div class="form-restored" data-draft-restored hidden><p><strong>Welcome back.</strong> We filled in the answers you saved on this device.</p><button type="button" class="btn btn--ghost-dark btn--sm" data-clear>Start over</button></div>`
		: "";
	const saved = draftKey
		? `<div class="form-saved" data-draft-note hidden><p><span data-draft-text>Your answers are saved on this device.</span> Using a shared computer? Clear them if you stop before you’re done.</p><button type="button" class="btn btn--ghost-dark btn--sm" data-clear>Clear my answers</button></div>`
		: "";
	return `<div class="gbs-form-wrap">` +
		`<form class="gbs-form" id="${formId}"${action} ${dataAttrs}>` +
		`<div class="form-errors" tabindex="-1" data-form-errors hidden></div>` +
		restored +
		`<p class="form-note">All questions are required unless they’re marked (optional).</p>` +
		`<input type="hidden" name="form" value="${esc(kind)}">` +
		`<input type="hidden" name="_format" value="text">` +
		`<div class="form-hp" aria-hidden="true"><label for="${formId}-hp">Leave this box empty</label><input type="text" id="${formId}-hp" name="hp" tabindex="-1" autocomplete="off"></div>` +
		fieldsets +
		saved +
		`<div class="form-submit"><button type="submit" class="btn btn--${kind === "application" ? "gold" : "garnet"} btn--lg" data-submit${disabled}>${esc(submitLabel)}</button>` +
		`<p class="form-status" role="status" data-form-status></p>` +
		(thanksUrl ? `<a href="${esc(thanksUrl)}" data-thanks-link hidden>Continue</a>` : "") +
		`</div>` +
		`</form>` +
		`<div class="form-result" tabindex="-1" data-form-result hidden></div>` +
		`</div>`;
}

function notConnectedNotice(what) {
	return `<div class="callout callout--garnet" role="note"><p class="callout__title">${icon("star")}Not connected yet</p><div class="callout__body"><p>The ${what} can’t be sent yet. [TODO: Add the Apps Script address to site-details.yaml, section 14. See SETUP.md.]</p></div></div>`;
}

// Follow-ups like "If other, what?" aren't worth listing ahead of time.
const askedByDefault = (q, questions) => !q.show_if || q.show_if.is.includes(questions.find((other) => other.id === q.show_if.question)?.default);

// One question in the list people see before the application opens.
function describeQuestion(q) {
	const goal = wordGoal(q);
	const length = goal && q.min_words && q.max_words ? ` <span class="field__optional">(${q.min_words} to ${q.max_words} words)</span>`
		: goal ? ` <span class="field__optional">(${esc(goal.replace(/\.$/, "").toLowerCase())})</span>` : "";
	const condition = q.condition ? ` <span class="field__optional">(${text(q.condition)})</span>` : "";
	const optional = q.required ? "" : ' <span class="field__optional">(optional)</span>';
	return `<li>${text(q.label)}${length}${optional}${condition}</li>`;
}

// The Apply page body.
export function renderApplication(site) {
	const app = site.application;
	if (!app.open_now) {
		const list = app.sections.map((section) =>
			`<h3>${text(section.title)}</h3><ul role="list" class="question-list">${section.questions.filter((q) => askedByDefault(q, app.questions)).map(describeQuestion).join("")}</ul>`).join("");
		return `<div class="callout callout--garnet" role="note"><p class="callout__title">${icon("star")}${text(app.closed_title)}</p><div class="callout__body"><p>${md.renderInline(app.closed_text)}</p></div></div>` +
			`<h2>What the application asks</h2><p>Here are the questions, so you can get ready.</p>${list}`;
	}
	const before = app.before_you_start.length
		? `<div class="callout" role="note"><p class="callout__title">${icon("star")}Before you start</p><div class="callout__body"><ul role="list">${app.before_you_start.map((item) => `<li>${md.renderInline(item)}</li>`).join("")}</ul></div></div>`
		: "";
	const deadline = site.session.iso_deadline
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
		deadlineMessage: app.deadline_message,
		draftKey: `gbs-application-${site.session.year}`,
		thanksUrl: "/apply/thank-you/",
	});
}

// The thank-you page. forms.js fills in the Applicant ID and hides the steps
// for the other way of paying. Opened on its own, the page still makes sense.
export function renderApplicationThanks(site) {
	const app = site.application;
	const payButton = `<span class="steps__action"><a class="btn btn--garnet" href="${esc(app.payment_url)}">Pay online${icon("external")}</a></span>`;
	const steps = (path) => `<div class="steps">${md.render(app.next_steps[path]).replace(/\n/g, "").replace(/<ol>/g, '<ol role="list">').replace(/\{payment_link\}/g, () => payButton)}</div>`;
	return `<div data-thanks>` +
		`<div class="form-result" data-thanks-result hidden><p><strong data-thanks-hello></strong></p>` +
		`<p>Your Applicant ID: <strong class="applicant-id" data-thanks-id></strong></p>` +
		`<p data-thanks-emailed>We emailed you a confirmation, and we emailed your parent or guardian to make sure they gave permission. If you don’t see yours in a few minutes, check your spam folder.</p>` +
		`<p data-thanks-not-emailed hidden>Your application is saved, but we had trouble sending the confirmation emails. Please write down your Applicant ID or take a screenshot.</p></div>` +
		`<p data-thanks-plain>Just applied? Your Applicant ID is in the confirmation email we sent you.</p>` +
		`<h2>What happens next</h2>` +
		`<div data-thanks-path="help"><h3>If you asked for help with the fee</h3>${steps("help")}</div>` +
		`<div data-thanks-path="self"><h3>If your family is paying the fee</h3>${steps("self")}</div>` +
		`</div>`;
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
		return `<li class="level${level.sold_out ? " level--sold-out" : ""}"><h3 class="level__name">${esc(level.name)}</h3><p class="level__amount${level.amount_in_words ? " level__amount--words" : ""}">${esc(level.amount_text)}</p>${availability}<ul class="level__benefits" role="list">${benefits}</ul></li>`;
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
		`<p class="zeffy__fallback">Trouble seeing the form? <a href="${esc(site.online.zeffy_page_url)}">Open the giving form on its own page</a>.</p>` +
		`<p>Zeffy is free for us to use. It suggests an optional contribution to Zeffy at checkout, which you can change to $0. That contribution doesn’t go to Gem Boys State.</p>`;
}

// Mailing address for sponsor checks.
export function renderCheckAddress(site) {
	const lines = site.sponsors.check_mailing_address;
	const address = lines.length
		? `<address class="mail-address">${lines.map(esc).join("<br>")}</address>`
		: `<p>[TODO: Mailing address for sponsor checks, set in site-details.yaml, section 16.]</p>`;
	return `${address}<p><strong>Make checks payable to:</strong> ${esc(site.cost.check_payable_to_text)}</p>`;
}

// "Thank you to our sponsors", only when there are sponsors to thank. Says
// how many delegates someone sponsored, but never which ones.
export function renderSponsorThanks(site) {
	const list = site.sponsors.thank_you;
	if (!list.length) return "";
	const group = (title, names) => (names ? `<h3>${esc(title)}</h3><ul role="list" class="sponsor-names">${names}</ul>` : "");
	// "Star Garnet (Presenting Sponsor)" becomes "Star Garnet sponsors", and "In-Kind Partner" becomes "In-Kind Partners".
	const plural = (name) => { const short = name.replace(/\s*\(.*\)$/, ""); return short + (/(partner|sponsor)$/i.test(short) ? "s" : " sponsors"); };
	const groups = site.sponsors.levels.map((level) =>
		group(plural(level.name), list.filter((t) => t.level === level.name).map((t) => `<li>${esc(t.name)}</li>`).join(""))).join("");
	const delegates = group("Delegate sponsors", list.filter((t) => t.delegates).map((t) =>
		`<li>${esc(t.name)} <span class="sponsor-names__note">sponsored ${t.delegates === 1 ? "a delegate" : `${t.delegates} delegates`}</span></li>`).join(""));
	return `<h2 id="thank-you">Thank you to our sponsors</h2>${groups}${delegates}`;
}
