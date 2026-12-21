// Gem Boys State: the Apply and sponsor inquiry forms, and the thank-you page.
//
// Checks answers in the browser, saves a half-finished application on the
// device, sends the form to the Google Apps Script in the background, and
// shows what happened. Without JavaScript the forms still work as a normal
// form post (the script answers with a plain page).
//
// How the request avoids CORS trouble: it's a POST with a plain-text body,
// which browsers send as a "simple" request with no preflight. The Apps
// Script reads the body as JSON and answers with JSON that any site may
// read. The page only says "received" after that answer confirms the save.

(() => {
	const TIMEOUT_MS = 60000;
	const RESULT_KEY = "gbs-application-result"; // passes the Applicant ID to the thank-you page
	const WORDS_OVER = 1.5; // refuse an answer only past one and a half times its word limit
	const EMAIL = /^[^\s@,;:<>()[\]\\"]+@(?:[a-z0-9-]+\.)+[a-z][a-z0-9-]+$/i;
	// Confirmation emails greet people by name, so a name can't carry a link.
	const NOT_A_NAME = /[<>@{}[\]\\|/]|https?:|www\.|\.(com|net|org|info|biz|co|io|us|ru|cn|xyz|top|site|online|link|shop|club)\b/i;
	const PICK_ONE = new Set(["select", "state", "county", "choice", "payment"]);
	const RADIOS = new Set(["choice", "payment"]);

	fillThankYouPage();
	document.querySelectorAll("form[data-gbs-form]").forEach(setUp);

	// -----------------------------------------------------------------------
	// One form
	// -----------------------------------------------------------------------

	function setUp(form) {
		const kind = form.dataset.gbsForm;
		const what = kind === "application" ? "application" : "message";
		const endpoint = form.dataset.endpoint || "";
		const programEmail = form.dataset.programEmail || "";
		const result = form.closest(".gbs-form-wrap").querySelector("[data-form-result]");
		const errorBox = form.querySelector("[data-form-errors]");
		const status = form.querySelector("[data-form-status]");
		const submit = form.querySelector("[data-submit]");
		const trap = form.querySelector('[name="hp"]');
		const thanksLink = form.querySelector("[data-thanks-link]");
		const restoredNote = form.querySelector("[data-draft-restored]");
		const savedNote = form.querySelector("[data-draft-note]");
		const fields = [...form.querySelectorAll("[data-field]")].map(makeField);
		const byId = new Map(fields.map((field) => [field.id, field]));
		const draft = makeDraft(form);

		let startedAt = Date.now();
		// The same id goes with every retry, so a retry after a slow connection
		// can't create a second copy of the application.
		let submissionId = makeId();
		let saveTimer = 0;
		let unsaved = false;
		let sending = false;
		let done = false;

		// If the deadline passed, close the form.
		const deadline = Date.parse(form.dataset.deadline || "");
		if (deadline && Date.now() > deadline) {
			showClosed();
			return;
		}

		form.noValidate = true; // our own messages are friendlier than the browser's

		// ----- Pick up where they left off -----
		const saved = draft && draft.load();
		if (saved) {
			fields.forEach((field) => { if (field.id in saved.answers) write(field, saved.answers[field.id]); });
			startedAt = saved.started || startedAt;
			submissionId = saved.submission_id || submissionId;
			restoredNote.hidden = false;
			savedNote.hidden = false;
		}
		refresh();

		// ----- While they type -----
		form.addEventListener("input", (event) => {
			unsaved = true;
			const field = fieldOf(event.target);
			if (field) showWords(field);
			if (draft) {
				clearTimeout(saveTimer);
				saveTimer = setTimeout(save, 300);
			}
		});
		form.addEventListener("change", (event) => {
			refresh();
			recheck(event);
		});
		form.addEventListener("focusout", recheck);
		window.addEventListener("pagehide", save);
		document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") save(); });
		// Only warn about leaving when the answers couldn't be saved.
		window.addEventListener("beforeunload", (event) => {
			save();
			if (unsaved && !done) {
				event.preventDefault();
				event.returnValue = "";
			}
		});
		if (kind === "application") {
			// Enter in a box shouldn't send a half-finished application.
			form.addEventListener("keydown", (event) => {
				if (event.key === "Enter" && event.target.matches("input")) event.preventDefault();
			});
		}

		form.querySelectorAll("[data-clear]").forEach((button) => button.addEventListener("click", () => {
			if (!window.confirm("Clear all your answers on this device? You can't undo this.")) return;
			startFresh();
			status.textContent = "Your answers are cleared.";
			fields[0].inputs[0].focus();
			form.scrollIntoView({ block: "start" });
		}));

		form.addEventListener("submit", (event) => {
			event.preventDefault();
			if (sending || !endpoint) return;
			refresh();
			const problems = fields.filter((field) => field.shown).map(check).filter(Boolean);
			if (problems.length) showErrorList(problems);
			else send();
		});

		// ----- Showing the right questions -----

		// Some questions are only asked after a certain answer.
		function refresh() {
			fields.forEach((field) => {
				if (field.showIf) {
					const parent = byId.get(field.showIf);
					field.shown = Boolean(parent) && parent.shown && field.showIs.includes(read(parent));
					field.el.classList.toggle("is-shown", field.shown);
					field.inputs.forEach((input) => { input.required = field.shown && field.required; });
					if (!field.shown) setError(field, null);
				}
				showWords(field);
			});
		}

		function fieldOf(target) {
			const el = target.closest("[data-field]");
			return el ? byId.get(el.dataset.field) : null;
		}

		// Once a question is flagged, re-check it as the person fixes it.
		function recheck(event) {
			const field = fieldOf(event.target);
			if (field && field.flagged) check(field);
		}

		// ----- Saving answers on this device -----

		function save() {
			clearTimeout(saveTimer);
			if (!draft || !unsaved || done) return;
			const answers = {};
			fields.forEach((field) => { answers[field.id] = read(field); });
			if (draft.save({ saved: Date.now(), started: startedAt, submission_id: submissionId, answers })) {
				unsaved = false;
				savedNote.hidden = false;
			} else {
				savedNote.hidden = true;
			}
		}

		function startFresh() {
			clearTimeout(saveTimer);
			form.reset();
			if (draft) {
				draft.clear();
				restoredNote.hidden = true;
				savedNote.hidden = true;
			}
			startedAt = Date.now();
			submissionId = makeId();
			unsaved = false;
			errorBox.hidden = true;
			fields.forEach((field) => {
				if (field.rows) field.rows.fit();
				setError(field, null);
			});
			refresh();
		}

		// ----- Sending -----

		async function send() {
			save();
			sending = true;
			submit.disabled = true;
			status.textContent = "Sending… This can take up to a minute. Please keep this page open.";
			errorBox.hidden = true;
			try {
				const answer = await postJSON(endpoint, collect());
				if (answer && answer.ok) {
					showSuccess(answer);
				} else if (answer && answer.errors && Object.keys(answer.errors).length) {
					showServerErrors(answer.errors);
				} else if (answer && answer.closed) {
					showBox(el("h2", "The application is closed"), el("p", answer.message));
				} else {
					trap.value = ""; // in case a browser add-on filled in the spam trap
					showProblem((answer && answer.message) || "Something went wrong on our end.", answer && answer.wait);
				}
			} catch (err) {
				showProblem(err && err.name === "AbortError" ? "It's taking too long to hear back from our server."
					: err instanceof TypeError ? "We couldn't reach our server. Check your internet connection."
					: "Something went wrong on our end.");
			} finally {
				sending = false;
				if (!done) {
					submit.disabled = false;
					status.textContent = "";
				}
			}
		}

		function collect() {
			const data = {
				form: kind,
				_format: "json",
				submission_id: submissionId,
				elapsed_ms: Date.now() - startedAt,
				hp: trap.value,
			};
			fields.forEach((field) => { if (field.shown) data[field.id] = read(field); });
			return data;
		}

		function showSuccess(answer) {
			done = true;
			startFresh(); // nothing personal stays on the device or behind the Back button
			if (thanksLink) {
				try {
					sessionStorage.setItem(RESULT_KEY, JSON.stringify({
						id: answer.id, first_name: answer.first_name, payment: answer.payment, emailed: answer.emailed,
					}));
					window.location.replace(thanksLink.href);
					return;
				} catch { /* Storage is turned off: show the result right here instead. */ }
			}
			form.hidden = true;
			result.replaceChildren(
				el("h2", form.dataset.successTitle || "Application received"),
				el("p", answer.message || "Thank you!"),
			);
			if (answer.id) {
				const p = el("p", "Your Applicant ID: ");
				p.append(el("strong", answer.id, "applicant-id"));
				result.append(p);
			}
			if (answer.emailed === false) {
				result.append(el("p", `We saved your ${what}, but had trouble sending the confirmation emails. Please write down the information above.`));
			}
			result.hidden = false;
			result.focus();
			result.scrollIntoView({ block: "start" });
		}

		// ----- Problems -----

		function showServerErrors(errors) {
			const problems = [];
			Object.keys(errors).forEach((id) => {
				const field = byId.get(id);
				if (!field || !field.shown) return;
				const problem = { message: String(errors[id]), inputs: [field.inputs[0]] };
				setError(field, problem);
				problems.push({ field, ...problem });
			});
			if (problems.length) showErrorList(problems);
			else showProblem("Some answers need another look.");
		}

		function showErrorList(problems) {
			const list = el("ul", "");
			problems.forEach(({ field, inputs, message, missing }) => {
				const link = el("a", shorten(field.question) + (missing ? "" : `: ${message}`));
				link.href = `#${inputs[0].id}`;
				link.addEventListener("click", (event) => {
					event.preventDefault();
					inputs[0].focus();
					inputs[0].scrollIntoView({ block: "center" });
				});
				const item = el("li", "");
				item.append(link);
				list.append(item);
			});
			showBox(el("h2", `Please fix ${problems.length === 1 ? "1 answer" : `${problems.length} answers`}`), list);
		}

		// Sending failed. Everything they typed stays in the form.
		function showProblem(reason, wait) {
			const parts = [
				el("h2", `We couldn't send your ${what}`),
				el("p", `${reason} Your answers are still here. Please try again ${wait || "in a few minutes"}.${programEmail ? ` If it keeps happening, email ${programEmail}.` : ""}`),
			];
			if (kind === "application") parts.push(copyButton());
			showBox(...parts);
		}

		function copyButton() {
			const holder = el("div", "", "form-errors__copy");
			const button = el("button", "Copy my answers", "btn btn--ghost-dark btn--sm");
			button.type = "button";
			const note = el("p", "");
			note.setAttribute("role", "status");
			button.addEventListener("click", async () => {
				const text = fields.filter((field) => field.shown).map((field) => `${field.question}\n${readable(field) || "(blank)"}`).join("\n\n");
				try {
					await navigator.clipboard.writeText(text);
					note.textContent = "Copied. Paste your answers somewhere safe, like a document or an email to yourself.";
				} catch {
					const box = el("textarea", "");
					box.value = text;
					box.rows = 8;
					box.readOnly = true;
					box.setAttribute("aria-label", "Your answers");
					button.replaceWith(box);
					box.select();
					note.textContent = "Select all of this text and copy it somewhere safe.";
				}
			});
			holder.append(button, note);
			return holder;
		}

		function showBox(...children) {
			errorBox.replaceChildren(...children);
			errorBox.hidden = false;
			errorBox.focus();
			errorBox.scrollIntoView({ block: "start" });
		}

		function showClosed() {
			const box = el("div", "", "callout callout--garnet");
			box.setAttribute("role", "note");
			box.append(el("p", "The application is closed", "callout__title"));
			box.append(el("p", form.dataset.deadlineMessage || "The application deadline has passed."));
			form.replaceWith(box);
		}
	}

	// -----------------------------------------------------------------------
	// Questions
	// -----------------------------------------------------------------------

	function makeField(element) {
		const data = element.dataset;
		const field = {
			el: element,
			id: data.field,
			type: data.type,
			question: data.question,
			inputs: [...element.querySelectorAll("input, select, textarea")],
			required: "required" in data,
			max: Number(data.max) || 0,
			minWords: Number(data.minWords) || 0,
			maxWords: Number(data.maxWords) || 0,
			showIf: data.showIf || "",
			showIs: data.showIs ? JSON.parse(data.showIs) : [],
			shown: true,
			flagged: false,
			rows: null,
		};
		if (field.type === "list") field.rows = setUpRows(field);
		return field;
	}

	function read(field) {
		if (field.rows) return field.rows.values();
		if (RADIOS.has(field.type)) return (field.inputs.find((input) => input.checked) || { value: "" }).value;
		if (field.type === "checkbox") return field.inputs[0].checked ? "yes" : "";
		return field.inputs[0].value.trim();
	}

	function write(field, value) {
		const input = field.inputs[0];
		if (field.rows) {
			if (Array.isArray(value)) field.rows.fill(value);
		} else if (RADIOS.has(field.type)) {
			field.inputs.forEach((radio) => { if (radio.value === value) radio.checked = true; });
		} else if (field.type === "checkbox") {
			input.checked = value === "yes";
		} else if (input.tagName === "SELECT") {
			if ([...input.options].some((option) => option.value === value)) input.value = value;
		} else {
			input.value = String(value ?? "");
		}
	}

	// An answer as a person would read it, for "Copy my answers".
	function readable(field) {
		const value = read(field);
		if (field.rows) return value.map((row) => row.join(" | ")).join("\n");
		if (field.type === "payment") {
			const picked = field.inputs.find((input) => input.checked);
			return picked ? picked.closest("label").querySelector(".pay-option__label").textContent : "";
		}
		return field.type === "checkbox" ? (value ? "Yes" : "No") : value;
	}

	// The activity rows: one to start with, more when asked.
	function setUpRows(field) {
		const add = field.el.querySelector("[data-add-row]");
		const rows = [...field.el.querySelectorAll("[data-row]")].map((row) => ({
			el: row, inputs: [...row.querySelectorAll("input")], remove: row.querySelector("[data-remove-row]"),
		}));
		let visible = 1;
		const show = (count) => {
			visible = Math.max(1, Math.min(count, rows.length));
			rows.forEach((row, i) => {
				row.el.hidden = i >= visible;
				row.remove.hidden = visible === 1;
			});
			add.hidden = visible === rows.length;
		};
		const textIn = (row) => row.inputs.map((input) => input.value.trim());
		const started = (row) => textIn(row).some(Boolean);
		const lastStarted = () => rows.reduce((last, row, i) => (started(row) ? i + 1 : last), 0);

		add.addEventListener("click", () => {
			show(visible + 1);
			rows[visible - 1].inputs[0].focus();
		});
		rows.forEach((row, i) => row.remove.addEventListener("click", () => {
			// Move the rows below up by one.
			for (let r = i; r < rows.length; r += 1) {
				rows[r].inputs.forEach((input, c) => { input.value = r + 1 < rows.length ? rows[r + 1].inputs[c].value : ""; });
			}
			show(visible - 1);
			rows[Math.min(i, visible - 1)].inputs[0].focus();
			field.el.dispatchEvent(new Event("input", { bubbles: true }));
			if (field.flagged) check(field);
		}));
		show(1);
		field.el.querySelector("[data-rows]").setAttribute("data-ready", "");
		return {
			values: () => rows.filter(started).map(textIn),
			fill(values) {
				rows.forEach((row, r) => row.inputs.forEach((input, c) => { input.value = String((values[r] && values[r][c]) ?? ""); }));
				show(lastStarted());
			},
			fit: () => show(lastStarted()),
			// The blank boxes in rows that have been started.
			gaps: () => rows.filter(started).flatMap((row) => row.inputs.filter((input) => !input.value.trim())),
		};
	}

	// ----- The word counter -----

	function countWords(text) {
		return text.split(/\s+/).filter(Boolean).length;
	}

	function showWords(field) {
		if (!field.minWords && !field.maxWords) {
			const counter = field.el.querySelector("[data-count]");
			if (counter) counter.textContent = String(field.inputs[0].value.length);
			return;
		}
		const shown = field.el.querySelector("[data-words-shown]");
		const spoken = field.el.querySelector("[data-words-spoken]");
		const count = countWords(read(field));
		const { minWords: min, maxWords: max } = field;
		let [state, advice] = ["", ""];
		if (max && count > max * WORDS_OVER) [state, advice] = ["over", `Please shorten this to about ${max}.`];
		else if (max && count > max) [state, advice] = ["long", `Try to trim it to ${max} or fewer.`];
		else if (min && count) [state, advice] = count < min ? ["short", `Aim for at least ${min}.`] : ["ok", "Good length."];
		const text = `${count} ${count === 1 ? "word" : "words"}${advice ? `. ${advice}` : ""}`;
		if (shown.textContent === text) return;
		const firstTime = !shown.textContent;
		shown.textContent = text;
		shown.dataset.state = state;
		// Screen readers hear the count once typing pauses, not on every key.
		clearTimeout(field.wordTimer);
		if (!firstTime) field.wordTimer = setTimeout(() => { spoken.textContent = text; }, 1500);
	}

	// ----- Checking answers (the Apps Script checks everything again) -----

	// Checks one question and shows any problem beside it.
	function check(field) {
		const problem = problemWith(field);
		setError(field, problem);
		return problem ? { field, ...problem } : null;
	}

	function problemWith(field) {
		const input = field.inputs[0];
		const problem = (message, inputs = [input]) => ({ message, inputs });
		const value = read(field);

		if (field.rows) {
			if (!value.length) return field.required ? { ...problem("Please add at least one."), missing: true } : null;
			const gaps = field.rows.gaps();
			return gaps.length ? problem("Please fill in every box in the rows you've started.", gaps) : null;
		}
		if (!value) {
			if (input.validity && input.validity.badInput) return problem("Please enter a full, real date.");
			if (!field.required) return null;
			return {
				...problem(field.type === "checkbox" ? "Please check this box to continue."
					: PICK_ONE.has(field.type) ? "Please choose an option."
					: "Please answer this question."),
				missing: true,
			};
		}
		switch (field.type) {
			case "name":
				if (NOT_A_NAME.test(value)) return problem("Please enter only a name here.");
				break;
			case "email":
				if (!EMAIL.test(value)) return problem("Please enter an email address like name@example.com.");
				break;
			case "phone":
				if (!isPhone(value)) return problem("Please enter a 10-digit phone number, like 208-555-0123.");
				break;
			case "zip":
				if (!/^\d{5}$/.test(value)) return problem("Please enter a 5-digit ZIP code.");
				break;
			case "gpa":
				if (!/^(\d(\.\d{0,3})?|\.\d{1,3})$/.test(value) || Number(value) > 4) return problem("Please enter a number from 0.00 to 4.00.");
				break;
			case "date":
				if (!isPastDate(value)) return problem("Please enter a real date.");
				break;
			case "number":
				if (!/^\d{1,6}$/.test(value)) return problem("Please enter a number.");
				break;
			case "textarea": {
				const words = countWords(value);
				if (field.maxWords && words > field.maxWords * WORDS_OVER) return problem(`This is ${words} words. Please shorten it to about ${field.maxWords}.`);
				break;
			}
			default:
				break;
		}
		if (field.max && !PICK_ONE.has(field.type) && field.type !== "checkbox" && value.length > field.max) {
			return problem(field.maxWords ? "This is too long. Please shorten it." : `Please keep this under ${field.max} characters.`);
		}
		return null;
	}

	// Shows a problem beside its question, or clears it.
	function setError(field, problem) {
		const error = field.el.querySelector(".field__error");
		field.flagged = Boolean(problem);
		error.textContent = problem ? problem.message : "";
		error.hidden = !problem;
		const marked = !problem ? [] : RADIOS.has(field.type) ? [field.el] : problem.inputs;
		[field.el, ...field.inputs].forEach((node) => {
			if (marked.includes(node)) node.setAttribute("aria-invalid", "true");
			else node.removeAttribute("aria-invalid");
		});
	}

	function isPhone(value) {
		const digits = value.replace(/\D/g, "");
		return digits.length === 10 || (digits.length === 11 && digits[0] === "1");
	}

	function isPastDate(value) {
		const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
		if (!m) return false;
		const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
		const date = new Date(Date.UTC(y, mo - 1, d));
		return date.getUTCMonth() === mo - 1 && date.getUTCDate() === d && y >= 1990 && date.getTime() < Date.now();
	}

	// -----------------------------------------------------------------------
	// The thank-you page
	// -----------------------------------------------------------------------

	// Fills in the Applicant ID, and keeps only the steps for how they're paying.
	function fillThankYouPage() {
		const page = document.querySelector("[data-thanks]");
		if (!page) return;
		let answer = null;
		try { answer = JSON.parse(sessionStorage.getItem(RESULT_KEY)); } catch { /* storage is turned off */ }
		if (!answer || !answer.id) return;
		const find = (name) => page.querySelector(`[data-thanks-${name}]`);
		find("hello").textContent = `Thank you${answer.first_name ? `, ${answer.first_name}` : ""}! We received your application.`;
		find("id").textContent = answer.id;
		find("emailed").hidden = answer.emailed === false;
		find("not-emailed").hidden = answer.emailed !== false;
		find("result").hidden = false;
		find("plain").hidden = true;
		page.querySelectorAll("[data-thanks-path]").forEach((path) => {
			path.hidden = path.dataset.thanksPath !== answer.payment;
			path.querySelector("h3").hidden = true;
		});
	}

	// -----------------------------------------------------------------------
	// Small helpers
	// -----------------------------------------------------------------------

	// Half-finished answers, kept in this browser only. Null when the form
	// doesn't save drafts or the browser won't allow it.
	function makeDraft(form) {
		const key = form.dataset.draftKey;
		if (!key) return null;
		const maxAge = (Number(form.dataset.draftDays) || 30) * 24 * 60 * 60 * 1000;
		try {
			localStorage.setItem(`${key}-test`, "1");
			localStorage.removeItem(`${key}-test`);
		} catch {
			return null;
		}
		const clear = () => { try { localStorage.removeItem(key); } catch { /* nothing to clear */ } };
		return {
			clear,
			load() {
				try {
					const data = JSON.parse(localStorage.getItem(key));
					if (data && data.answers && Date.now() - data.saved < maxAge) return data;
				} catch { /* not readable: start over */ }
				clear();
				return null;
			},
			save(data) {
				try {
					localStorage.setItem(key, JSON.stringify(data));
					return true;
				} catch {
					return false;
				}
			},
		};
	}

	// Long questions, cut to fit in the list of problems.
	function shorten(text) {
		return text.length <= 70 ? text : `${text.slice(0, 68).replace(/\W*\s\S*$/, "")}…`;
	}

	async function postJSON(url, payload) {
		const controller = new AbortController();
		const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
		try {
			const response = await fetch(url, {
				method: "POST",
				headers: { "Content-Type": "text/plain;charset=utf-8" },
				body: JSON.stringify(payload),
				credentials: "omit",
				redirect: "follow",
				signal: controller.signal,
			});
			if (!response.ok) throw new Error(`HTTP ${response.status}`);
			return await response.json();
		} finally {
			clearTimeout(timer);
		}
	}

	function el(tag, text, className) {
		const node = document.createElement(tag);
		if (text) node.textContent = text;
		if (className) node.className = className;
		return node;
	}

	function makeId() {
		if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
		return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
	}
})();
