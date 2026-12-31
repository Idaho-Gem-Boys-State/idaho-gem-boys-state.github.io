// Reads the application and sponsor sections of site-details.yaml
// (sections 14–16), checks them for mistakes, and prepares:
//   - what the Apply and Sponsor pages need, and
//   - forms_config: the settings published at /forms/config.json, which
//     the Google Apps Script reads so the website and the Sheet always
//     agree on the questions and on whether the application is open.

export const IDAHO_COUNTIES = [
	"Ada", "Adams", "Bannock", "Bear Lake", "Benewah", "Bingham", "Blaine", "Boise", "Bonner",
	"Bonneville", "Boundary", "Butte", "Camas", "Canyon", "Caribou", "Cassia", "Clark",
	"Clearwater", "Custer", "Elmore", "Franklin", "Fremont", "Gem", "Gooding", "Idaho",
	"Jefferson", "Jerome", "Kootenai", "Latah", "Lemhi", "Lewis", "Lincoln", "Madison",
	"Minidoka", "Nez Perce", "Oneida", "Owyhee", "Payette", "Power", "Shoshone", "Teton",
	"Twin Falls", "Valley", "Washington",
];

const US_STATES = [
	"Alabama", "Alaska", "Arizona", "Arkansas", "California", "Colorado", "Connecticut", "Delaware",
	"District of Columbia", "Florida", "Georgia", "Hawaii", "Idaho", "Illinois", "Indiana", "Iowa",
	"Kansas", "Kentucky", "Louisiana", "Maine", "Maryland", "Massachusetts", "Michigan", "Minnesota",
	"Mississippi", "Missouri", "Montana", "Nebraska", "Nevada", "New Hampshire", "New Jersey",
	"New Mexico", "New York", "North Carolina", "North Dakota", "Ohio", "Oklahoma", "Oregon",
	"Pennsylvania", "Rhode Island", "South Carolina", "South Dakota", "Tennessee", "Texas", "Utah",
	"Vermont", "Virginia", "Washington", "West Virginia", "Wisconsin", "Wyoming",
];

const QUESTION_TYPES = [
	"text", "name", "email", "phone", "date", "zip", "number", "gpa", "state", "county",
	"select", "choice", "payment", "textarea", "list", "checkbox",
];
// Questions whose answer can decide whether another question is asked.
const CHOICE_TYPES = new Set(["select", "choice", "payment", "state", "county"]);

// Names the Google Sheet and the script use for themselves, so questions can't.
const RESERVED_IDS = new Set([
	"applicant_id", "submitted", "status", "flags", "fee", "reviewer", "notes", "assigned_post",
	"interview_date", "approval_email", "sponsorship_id", "sponsor_name", "post_emailed",
	"form", "hp", "submission_id", "elapsed_ms", "_format",
]);
const RESERVED_COLUMNS = new Set([
	"applicant id", "submitted", "status", "flags", "fee", "reviewer", "notes", "assigned post",
	"interview date", "approval email", "sponsorship id", "sponsor name", "post emailed",
]);

// Questions the Apps Script depends on (emails, matching, Post suggestions).
const APPLICATION_CORE = {
	first_name: "the confirmation email", last_name: "the Sheet", email: "the confirmation email",
	parent_name: "the Sheet", parent_email: "the confirmation email", county: "sponsor and Post matching",
	high_school: "sponsor matching", payment_choice: "sending families the right steps and emails",
	parent_signature: "checking with the parent or guardian",
	parent_post_ok: "sharing a student's information with their Post",
	parent_phone: "the email to their Post", phone: "the email to their Post",
};
const INQUIRY_CORE = { name: "the staff alert", email: "replying to the sponsor", level: "the staff alert" };
const DEFAULT_MAX = {
	text: 120, name: 80, email: 254, phone: 30, zip: 5, number: 10, gpa: 5, date: 10, textarea: 1500,
	select: 200, choice: 200, payment: 10, state: 40, county: 40, checkbox: 3, list: 200,
};
// The longest answer accepted is this many characters for each word asked for.
const CHARACTERS_PER_WORD = 15;

// Placeholders the Apps Script fills in for each person.
const APPLICATION_TOKENS = ["first_name", "last_name", "parent_name", "parent_signature", "applicant_id", "next_steps", "payment_link"];
// Two more, only for approval emails. The script fills them in from its own
// private settings, because the birth certificate form's address isn't public.
const SECTION_TOKEN = "birth_certificate_section";
const SECTION_LINK_TOKEN = "birth_certificate_link";

// The only placeholders in the email to a Post.
const POST_TOKENS = ["post_name", "students"];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const isBlank = (v) => v === undefined || v === null || (typeof v === "string" && v.trim() === "");
const money = (n) => `$${Number(n).toLocaleString("en-US")}`;
const asList = (v) => (isBlank(v) ? [] : Array.isArray(v) ? v : [v]);

// Fills in {year}, {fee}, and other values that are the same for everyone.
// Placeholders that change per person, like {first_name}, are left for the
// Apps Script to fill in.
function fillStatic(text, tokens) {
	return String(text ?? "").replace(/\{(\w+)\}/g, (match, key) => (key in tokens ? String(tokens[key]) : match));
}

// Says when a question is asked, for people reading the list of questions
// and for browsers without JavaScript.
function describeCondition(parent, values) {
	if (parent.type === "payment") {
		return values[0] === "help" ? "only if you'd like help paying" : "only if your family is paying the fee";
	}
	if (parent.type === "state") return `only if you live in ${values.join(" or ")}`;
	return `only if you choose ${values.map((v) => `“${v}”`).join(" or ")} for “${parent.label}”`;
}

function normalizeQuestions(list, where, { errors, tokens, levelOptions, seen, columnsSeen }) {
	if (!Array.isArray(list) || list.length === 0) {
		errors.push(`${where} needs at least one question.`);
		return [];
	}
	return list.map((q, i) => {
		const name = `${where}, question #${i + 1}${q && q.label ? ` ("${String(q.label).slice(0, 40)}")` : ""}`;
		if (!q || typeof q !== "object") {
			errors.push(`${name} isn't written correctly. Check the spaces at the start of its lines.`);
			return null;
		}
		const id = String(q.id ?? "").trim();
		if (!/^[a-z][a-z0-9_]{0,39}$/.test(id)) {
			errors.push(`${name}: id should be lowercase letters, numbers, and underscores, like first_name. Right now it says: ${q.id ?? "(nothing)"}`);
		} else if (RESERVED_IDS.has(id)) {
			errors.push(`${name}: the id "${id}" is used by the Google Sheet itself. Please choose a different id.`);
		} else if (seen.has(id)) {
			errors.push(`${name}: another question already uses the id "${id}". Each id must be different.`);
		}

		const rawType = String(q.type ?? "").trim().toLowerCase();
		const allowed = levelOptions ? [...QUESTION_TYPES, "level"] : QUESTION_TYPES;
		if (!allowed.includes(rawType)) errors.push(`${name}: type must be one of ${allowed.join(", ")}. Right now it says: ${q.type ?? "(nothing)"}`);
		if (isBlank(q.label)) errors.push(`${name} needs a label.`);
		if (q.required !== undefined && typeof q.required !== "boolean") errors.push(`${name}: required must be true or false (no quotation marks).`);
		const type = rawType === "level" ? "select" : rawType;
		const label = fillStatic(q.label, tokens).trim();

		// ----- The Sheet column -----
		const column = fillStatic(isBlank(q.column) ? q.label : q.column, tokens).trim();
		const columnKey = column.toLowerCase();
		if (RESERVED_COLUMNS.has(columnKey)) {
			errors.push(`${name}: the Google Sheet already has its own "${column}" column. Please give this question a different "column" title.`);
		} else if (column && columnsSeen.has(columnKey)) {
			errors.push(`${name}: another question already uses the column title "${column}". Please give this one a different "column" title.`);
		}
		columnsSeen.add(columnKey);

		// ----- Choices -----
		let options = null;
		if (rawType === "select" || rawType === "choice") {
			if (!Array.isArray(q.options) || q.options.length === 0) errors.push(`${name}: a ${rawType} question needs a list of options.`);
			options = (Array.isArray(q.options) ? q.options : []).map((o) => fillStatic(o, tokens).trim()).filter(Boolean);
		} else if (rawType === "county") {
			options = IDAHO_COUNTIES;
		} else if (rawType === "state") {
			options = US_STATES;
		} else if (rawType === "level") {
			options = levelOptions;
		} else if (rawType === "payment") {
			options = ["help", "self"];
		}
		const mustBeOption = (key) => asList(q[key]).map((v) => fillStatic(v, tokens).trim()).filter((value) => {
			const ok = Boolean(options) && options.includes(value);
			if (!ok) errors.push(`${name}: ${key} says "${value}", which isn't one of this question's choices.`);
			return ok;
		});
		const defaults = mustBeOption("default");
		const flagIf = mustBeOption("flag_if");
		const flagUnless = mustBeOption("flag_unless");

		// ----- Length -----
		const words = {};
		for (const key of ["min_words", "max_words"]) {
			if (isBlank(q[key])) continue;
			if (rawType !== "textarea") errors.push(`${name}: ${key} only works on textarea questions.`);
			else if (!Number.isInteger(q[key]) || q[key] < 1) errors.push(`${name}: ${key} should be a whole number, like 250.`);
			else words[key] = q[key];
		}
		if (words.min_words && words.max_words && words.min_words > words.max_words) errors.push(`${name}: min_words is more than max_words.`);
		const defaultMax = words.max_words ? words.max_words * CHARACTERS_PER_WORD : (DEFAULT_MAX[type] ?? 120);
		const max = q.max === undefined ? defaultMax : Number(q.max);
		if (!Number.isInteger(max) || max < 1) errors.push(`${name}: max should be a whole number, like 1500.`);

		// ----- Rows (activities) -----
		let columns = null;
		let maxRows = 0;
		if (rawType === "list") {
			columns = (Array.isArray(q.columns) ? q.columns : []).map((c) => fillStatic(c, tokens).trim()).filter(Boolean);
			if (!columns.length || columns.length > 4) errors.push(`${name}: a list question needs 1 to 4 columns, like "Activity".`);
			maxRows = q.max_rows === undefined ? 10 : Number(q.max_rows);
			if (!Number.isInteger(maxRows) || maxRows < 1 || maxRows > 20) errors.push(`${name}: max_rows should be a whole number from 1 to 20.`);
		}

		// ----- Paying the fee -----
		let payment = null;
		if (rawType === "payment") {
			if (id !== "payment_choice") errors.push(`${name}: a payment question must have the id "payment_choice".`);
			for (const key of ["help_option", "self_option"]) if (isBlank(q[key])) errors.push(`${name} needs a ${key}.`);
			const text = (key) => fillStatic(q[key], tokens).trim();
			payment = {
				help: { label: text("help_option"), badge: text("help_badge"), details: text("help_details") },
				self: { label: text("self_option"), badge: text("self_badge"), details: text("self_details") },
			};
		}

		// ----- Asked only after a certain answer -----
		let showIf = null;
		let condition = "";
		if (q.show_if !== undefined && q.show_if !== null) {
			const parent = seen.get(String(q.show_if?.question ?? "").trim());
			const wanted = asList(q.show_if?.is).map((v) => fillStatic(v, tokens).trim());
			if (!parent) {
				errors.push(`${name}: show_if should name a question that comes earlier in the application. Right now it says: ${q.show_if?.question ?? "(nothing)"}`);
			} else if (!CHOICE_TYPES.has(parent.type)) {
				errors.push(`${name}: show_if can only depend on a question with choices, and "${parent.id}" doesn't have any.`);
			} else if (!wanted.length || wanted.some((v) => !(parent.options || []).includes(v))) {
				errors.push(`${name}: show_if says ${wanted.length ? `"${wanted.join('", "')}"` : "(nothing)"}, which isn't one of the choices for "${parent.id}".`);
			} else {
				showIf = { question: parent.id, is: wanted };
				condition = describeCondition(parent, wanted);
			}
		}

		const question = {
			id,
			type,
			label,
			column,
			required: q.required === true,
			help: isBlank(q.help) ? "" : fillStatic(q.help, tokens).trim(),
			options,
			default: defaults[0] ?? (type === "payment" ? "help" : ""),
			max,
			...words,
			...(columns ? { columns, max_rows: maxRows } : {}),
			...(payment ? { payment } : {}),
			...(showIf ? { show_if: showIf, condition } : {}),
			...(flagIf.length ? { flag_if: flagIf } : {}),
			...(flagUnless.length ? { flag_unless: flagUnless } : {}),
			autocomplete: isBlank(q.autocomplete) ? "" : String(q.autocomplete).trim(),
		};
		if (!seen.has(id)) seen.set(id, question);
		return question;
	}).filter(Boolean);
}

function checkCore(questions, core, where, expectedTypes, errors) {
	for (const [id, purpose] of Object.entries(core)) {
		const q = questions.find((item) => item.id === id);
		if (!q) errors.push(`${where}: the question with id "${id}" is missing. It's needed for ${purpose}, so please keep it.`);
		else if (expectedTypes[id] && q.type !== expectedTypes[id]) errors.push(`${where}: the question "${id}" should have type ${expectedTypes[id]}.`);
	}
}

/**
 * @returns {{ online, application, sponsors, forms_config }}
 */
export function buildForms({ raw, session, cost, contact, messages, websiteAddress, programName, logoDeadlineText = "", now, errors, warnings }) {
	const online = raw.online || {};
	const app = raw.application || {};
	const sp = raw.sponsors || {};
	const year = Number(session.year);
	const yy = String(year).slice(-2);
	const tokens = {
		year, next_year: year + 1, fee: cost.text, session_dates: session.dates_inline,
		program_name: programName, program_email: contact.email,
		interview_deadline: session.interview_text || "the deadline we give you", fee_deadline: session.fee_due_text || "the deadline we give you",
		check_payable_to: cost.check_payable_to_text, post_mailing_address: asList(raw.registration?.mailing_address).join("\n"),
	};

	// ----- Online services -----
	const appsScriptUrl = isBlank(online.apps_script_url) ? "" : String(online.apps_script_url).trim();
	if (appsScriptUrl) {
		const standard = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(appsScriptUrl);
		const workspace = /^https:\/\/script\.google\.com\/a\/macros\/[^/]+\/s\/[\w-]+\/exec$/.test(appsScriptUrl);
		const local = /^http:\/\/localhost(:\d+)?\/\S*$/.test(appsScriptUrl); // for testing on a computer
		if (!standard && !workspace && !local) {
			errors.push("online: apps_script_url should be the web app address from Apps Script. It starts with https://script.google.com/macros/s/ and ends with /exec. (SETUP.md, step 4.)");
		} else if (workspace) {
			warnings.push("online: apps_script_url contains /a/macros/, which can make visitors sign in to Google first. Use the address that starts with https://script.google.com/macros/s/ (see SETUP.md).");
		}
	}
	const zeffyLive = online.zeffy_live === true;
	if (typeof online.zeffy_live !== "boolean") errors.push("online: zeffy_live must be true or false (no quotation marks).");
	// Checks an address even while Zeffy is off, but only hands it over once
	// it's on, so nothing on the site or in the emails can use it early.
	const zeffyAddress = (key, step, what, embed = false) => {
		const url = isBlank(online[key]) ? "" : String(online[key]).trim();
		if (url && !/^https:\/\/([\w-]+\.)*zeffy\.com\/\S+$/.test(url)) {
			errors.push(`online: ${key} should be an address from Zeffy. It starts with https://www.zeffy.com/ (SETUP.md, step ${step}.)`);
		}
		else if (url && embed !== /^https:\/\/www\.zeffy\.com\/([\w-]+\/)?embed\//.test(url)) {
			errors.push(embed
				? `online: ${key} should be the embed address. It starts with https://www.zeffy.com/embed/ (SETUP.md, step ${step}.)`
				: `online: ${key} should be the page's regular address, not the embed address. (SETUP.md, step ${step}.)`);
		}
		if (zeffyLive && !url) errors.push(`online: zeffy_live is true, but ${key} is empty. Add ${what}, or change zeffy_live back to false. (SETUP.md, step ${step}.)`);
		return zeffyLive ? url : "";
	};
	const zeffyUrl = zeffyAddress("zeffy_url", 7, "the giving form's embed address", true);
	const zeffyPageUrl = zeffyAddress("zeffy_page_url", 7, "the giving form's regular web address");
	const zeffyFeeUrl = zeffyAddress("zeffy_fee_url", 8, "the delegate fee page's address");
	const staffEmail = isBlank(online.staff_email) ? "" : String(online.staff_email).trim();
	if (staffEmail && !EMAIL_RE.test(staffEmail)) errors.push(`online: staff_email doesn't look like an email address: ${staffEmail}`);
	if (!staffEmail) warnings.push("online: staff_email is empty, so alerts about new applications and sponsor inquiries have nowhere to go.");

	// The birth certificate form's address is private, and this file is public.
	if (!isBlank(online.birth_certificate_url)) {
		errors.push("online: please remove birth_certificate_url. Anyone can read this file, and that link is private. Save it in the script's Script Properties instead (SETUP.md, step 10).");
	}

	// ----- Sponsor levels -----
	const levelIds = new Set();
	const levels = (Array.isArray(sp.levels) ? sp.levels : []).map((level, i) => {
		const name = `sponsors: levels #${i + 1}${level?.name ? ` ("${level.name}")` : ""}`;
		const id = String(level?.id ?? "").trim();
		if (!/^[a-z][a-z0-9_]*$/.test(id)) errors.push(`${name}: id should be lowercase letters, like gold.`);
		if (id === "delegate") errors.push(`${name}: the id "delegate" is already used for people who sponsor delegates. Please choose a different id.`);
		if (levelIds.has(id)) errors.push(`${name}: another level already uses the id "${id}".`);
		levelIds.add(id);
		if (isBlank(level?.name)) errors.push(`${name} needs a name.`);
		if (typeof level?.amount !== "number" || level.amount <= 0) errors.push(`${name}: amount should be a number (digits only, no $ sign).`);
		if (!Number.isInteger(level?.spots) || level.spots < 0) errors.push(`${name}: spots should be a whole number. Use 0 for unlimited.`);
		if (typeof level?.sold_out !== "boolean") errors.push(`${name}: sold_out must be true or false (no quotation marks).`);
		if (level?.price_text !== undefined && isBlank(level.price_text)) errors.push(`${name}: price_text is empty. Write the words to show instead of the price, or delete the line.`);
		const benefits = (Array.isArray(level?.benefits) ? level.benefits : []).map((b) => String(b));
		return {
			id,
			name: String(level?.name ?? ""),
			amount: level?.amount,
			// What people see: price_text if there is one, otherwise the dollar amount.
			amount_text: !isBlank(level?.price_text) ? String(level.price_text).trim() : typeof level?.amount === "number" ? money(level.amount) : "",
			amount_in_words: !isBlank(level?.price_text),
			spots: level?.spots,
			spots_text: level?.spots === 0 ? "Unlimited" : `Limited to ${level?.spots} ${level?.spots === 1 ? "sponsor" : "sponsors"}`,
			sold_out: level?.sold_out === true,
			benefits,
		};
	});
	if (!levels.length) errors.push("sponsors: levels needs at least one sponsor level.");
	const levelOptions = [...levels.filter((l) => !l.sold_out).map((l) => `${l.name} (${l.amount_text})`), "Not sure yet"];

	const thankYou = (Array.isArray(sp.thank_you) ? sp.thank_you : []).map((entry, i) => {
		const name = `sponsors: thank_you #${i + 1}${entry?.name ? ` ("${entry.name}")` : ""}`;
		if (isBlank(entry?.name)) errors.push(`${name} needs a name.`);
		if (entry?.level === "delegate") {
			const delegates = entry.delegates === undefined ? 1 : entry.delegates;
			if (!Number.isInteger(delegates) || delegates < 1) errors.push(`${name}: delegates should be a whole number, like 2.`);
			return { name: String(entry?.name ?? ""), level: "", delegates };
		}
		const level = levels.find((l) => l.id === entry?.level);
		if (!level) errors.push(`${name}: level should be delegate or one of ${levels.map((l) => l.id).join(", ")}.`);
		return { name: String(entry?.name ?? ""), level: level ? level.name : "", delegates: 0 };
	});

	const checkAddress = (Array.isArray(sp.check_mailing_address) ? sp.check_mailing_address : [])
		.map((line) => String(line).trim()).filter(Boolean);
	const ein = isBlank(sp.ein) ? "" : String(sp.ein).trim();
	if (ein && !/^\d{2}-?\d{7}$/.test(ein)) errors.push(`sponsors: ein should look like 12-3456789. Right now it says: ${ein}`);

	// ----- Application: questions -----
	if (typeof app.open !== "boolean") errors.push("application: open must be true or false (no quotation marks).");
	const seen = new Map();
	const columnsSeen = new Set();
	const sections = (Array.isArray(app.sections) ? app.sections : []).map((section, i) => ({
		title: fillStatic(section?.title ?? "", tokens),
		intro: fillStatic(section?.intro ?? "", tokens),
		questions: normalizeQuestions(section?.questions, `application: section #${i + 1}${section?.title ? ` ("${section.title}")` : ""}`, { errors, tokens, seen, columnsSeen }),
	}));
	if (!sections.length) errors.push("application: sections needs at least one section of questions.");
	const questions = sections.flatMap((section) => section.questions.map((q) => ({ ...q, section: section.title })));
	checkCore(questions, APPLICATION_CORE, "application",
		{ first_name: "name", last_name: "name", email: "email", parent_name: "name", parent_email: "email", parent_signature: "name", county: "county", payment_choice: "payment", parent_post_ok: "checkbox" }, errors);

	// ----- Application: open, closed, or past the deadline -----
	const deadlineMs = session.iso_deadline ? Date.parse(session.iso_deadline) : null;
	const pastDeadline = Boolean(deadlineMs) && now.getTime() > deadlineMs;
	const openNow = app.open === true && !pastDeadline;
	const closedMessage = fillStatic(app.closed_message ?? "The online application isn't open right now.", tokens);
	const deadlineMessage = isBlank(messages?.deadline_passed) ? "The application deadline has passed." : fillStatic(messages.deadline_passed, tokens);
	if (app.open === true && !appsScriptUrl) {
		warnings.push("application: open is true, but online: apps_script_url is empty, so the form can't be sent yet. See SETUP.md.");
	}
	if (app.open === true && !deadlineMs) {
		warnings.push("application: open is true, but session: application_deadline is empty, so the application won't close by itself.");
	}
	const idPrefix = `${String(app.id_prefix ?? "GBS").trim() || "GBS"}${yy}-`;

	// ----- Application: next steps and emails -----
	const selfPayWhen = isBlank(app.self_pay_when) ? "after_approval" : String(app.self_pay_when).trim();
	if (!["after_approval", "right_away"].includes(selfPayWhen)) {
		errors.push(`application: self_pay_when must be after_approval or right_away. Right now it says: ${app.self_pay_when}`);
	}
	if (selfPayWhen === "right_away" && !zeffyFeeUrl) {
		errors.push("application: self_pay_when is right_away, so families need to be able to pay online. In section 14, fill in zeffy_fee_url and set zeffy_live to true.");
	} else if (app.open === true && !zeffyFeeUrl) {
		warnings.push("online: zeffy_live is false, so approved families who are paying the fee themselves can't be emailed a payment link yet.");
	}
	const checkTokens = (text, where, extra, allowed = APPLICATION_TOKENS) => {
		for (const [, key] of String(text).matchAll(/\{(\w+)\}/g)) {
			if (!allowed.includes(key) && key !== extra) errors.push(`${where} has {${key}}, which isn't something the script can fill in. Check the spelling.`);
		}
		return text;
	};
	const template = (value, where, extra, allowed) => {
		if (isBlank(value)) errors.push(`${where} is missing.`);
		return checkTokens(fillStatic(value, tokens).trim(), where, extra, allowed);
	};
	const selfStepsKey = selfPayWhen === "right_away" ? "next_steps_self_pay_right_away" : "next_steps_self_pay";
	const nextSteps = {
		help: template(app.next_steps_help, "application: next_steps_help"),
		self: template(app[selfStepsKey], `application: ${selfStepsKey}`),
	};
	const emails = {};
	for (const key of ["confirmation_subject", "confirmation_body", "parent_subject", "parent_body", "approval_subject", "approval_body_help", "approval_body_self_pay", "approval_body_paid"]) {
		emails[key] = template(app.emails?.[key], `application: emails: ${key}`, key.startsWith("approval_body") ? SECTION_TOKEN : undefined);
	}
	emails.birth_certificate_section = template(app.emails?.birth_certificate_section, "application: emails: birth_certificate_section", SECTION_LINK_TOKEN);
	if (!emails.birth_certificate_section.includes(`{${SECTION_LINK_TOKEN}}`)) {
		errors.push(`application: emails: birth_certificate_section needs {${SECTION_LINK_TOKEN}} where the form's link goes.`);
	}
	// How Posts pay: by check, or once Zeffy is on, by check or online.
	const postPayments = {
		check: template(app.emails?.post_payment_check, "application: emails: post_payment_check", undefined, []),
		online: template(fillStatic(app.emails?.post_payment_check_or_online, { payment_link: zeffyFeeUrl }), "application: emails: post_payment_check_or_online", undefined, []),
	};
	const postPayment = postPayments[zeffyLive ? "online" : "check"];
	for (const key of ["post_subject", "post_body"]) {
		emails[key] = template(fillStatic(app.emails?.[key], { post_payment: postPayment }), `application: emails: ${key}`, undefined, POST_TOKENS);
	}
	if (!String(app.emails?.post_body ?? "").includes("{post_payment}")) errors.push("application: emails: post_body needs {post_payment} where the instructions for paying go.");
	if (!emails.post_body.includes("{students}")) errors.push("application: emails: post_body needs {students} where the list of students goes.");

	// ----- Sponsor inquiry form -----
	const inquiryQuestions = normalizeQuestions(sp.inquiry_questions, "sponsors: inquiry_questions",
		{ errors, tokens, levelOptions, seen: new Map(), columnsSeen: new Set() });
	checkCore(inquiryQuestions, INQUIRY_CORE, "sponsors: inquiry_questions", { email: "email" }, errors);

	const application = {
		open: app.open === true,
		open_now: openNow,
		connected: Boolean(appsScriptUrl),
		accepting: openNow && Boolean(appsScriptUrl),
		deadline_iso: session.iso_deadline || "",
		// What to say right now if it's closed, and what to say once the deadline passes.
		closed_text: pastDeadline ? deadlineMessage : closedMessage,
		closed_title: pastDeadline ? "The application deadline has passed" : "The application is closed right now",
		deadline_message: deadlineMessage,
		before_you_start: (Array.isArray(app.before_you_start) ? app.before_you_start : []).map((item) => fillStatic(item, tokens)),
		id_prefix: idPrefix,
		self_pay_when: selfPayWhen,
		payment_url: zeffyFeeUrl,
		next_steps: nextSteps,
		sections,
		questions,
	};

	const sponsors = {
		ein,
		ein_text: ein || "[TODO: EIN]",
		check_mailing_address: checkAddress,
		levels,
		thank_you: thankYou,
		logo_deadline_text: logoDeadlineText,
		sponsorship_id_prefix: `${String(sp.sponsorship_id_prefix ?? "SP").trim() || "SP"}${yy}-`,
		inquiry: {
			success_message: fillStatic(sp.inquiry_success_message ?? "Thank you! We'll be in touch soon.", tokens),
			email_subject: fillStatic(sp.inquiry_email_subject ?? "New sponsor inquiry from {name}", tokens),
			questions: inquiryQuestions,
		},
	};

	// Only what the script needs: not the help text, the page layout, or the
	// long county and state lists it can look up below.
	const KEEP = [
		"id", "type", "label", "column", "required", "options", "max", "section",
		"min_words", "max_words", "columns", "max_rows", "show_if", "flag_if", "flag_unless",
	];
	const forScript = (q) => {
		const out = {};
		for (const key of KEEP) {
			if (q[key] === undefined || q[key] === null) continue;
			if (key === "options" && (q.type === "county" || q.type === "state")) continue;
			out[key] = q[key];
		}
		return out;
	};

	const forms_config = {
		version: 2,
		generated: now.toISOString(),
		site: websiteAddress || "https://gemboysstate.org",
		program_name: programName,
		year,
		fee: cost.amount,
		fee_text: cost.text,
		program_email: contact.email,
		staff_email: staffEmail,
		payment_url: zeffyFeeUrl,
		counties: IDAHO_COUNTIES,
		states: US_STATES,
		application: {
			open: application.open,
			deadline_iso: application.deadline_iso,
			closed_message: closedMessage,
			deadline_message: deadlineMessage,
			id_prefix: idPrefix,
			next_steps: nextSteps,
			emails,
			questions: questions.map(forScript),
		},
		sponsor_inquiry: {
			success_message: sponsors.inquiry.success_message,
			email_subject: sponsors.inquiry.email_subject,
			questions: inquiryQuestions.map(forScript),
		},
		sponsorship: {
			id_prefix: sponsors.sponsorship_id_prefix,
			delegate_price: cost.amount,
		},
	};

	return {
		online: { apps_script_url: appsScriptUrl, zeffy_live: zeffyLive, zeffy_url: zeffyUrl, zeffy_page_url: zeffyPageUrl, zeffy_fee_url: zeffyFeeUrl, staff_email: staffEmail },
		application,
		sponsors,
		forms_config,
	};
}
