// Gem Boys State: the Apply and sponsor inquiry forms.
//
// Checks answers in the browser, sends them to the Google Apps Script in
// the background, and shows the result on the page. Without JavaScript the
// forms still work as a normal form post (the script answers with a page).
//
// How the request avoids CORS trouble: it's a POST with a plain-text body,
// which browsers send as a "simple" request with no preflight. The Apps
// Script reads the body as JSON and answers with JSON that any site may
// read. The page only says "received" after that answer confirms the save.

(() => {
	const forms = document.querySelectorAll("form[data-gbs-form]");
	if (!forms.length) return;

	const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
	const TIMEOUT_MS = 30000;

	forms.forEach(setUp);

	function setUp(form) {
		const kind = form.dataset.gbsForm;
		const what = kind === "application" ? "application" : "message";
		const endpoint = form.dataset.endpoint || "";
		const wrap = form.closest(".gbs-form-wrap");
		const result = wrap.querySelector("[data-form-result]");
		const errorBox = form.querySelector("[data-form-errors]");
		const status = form.querySelector("[data-form-status]");
		const submit = form.querySelector("[data-submit]");
		const programEmail = form.dataset.programEmail || "";
		const startedAt = Date.now();
		// The same id goes with every retry, so a retry after a timeout can't
		// create a second copy of the application.
		const submissionId = makeId();
		let sending = false;
		let dirty = false;
		let done = false;

		form.noValidate = true; // our own messages are friendlier than the browser's

		// If the deadline passed while this page was open, close the form.
		const deadline = Date.parse(form.dataset.deadline || "");
		if (deadline && Date.now() > deadline) {
			showClosed();
			return;
		}

		form.querySelectorAll("textarea[maxlength]").forEach((textarea) => {
			const counter = textarea.closest("[data-field]").querySelector("[data-count]");
			const update = () => { if (counter) counter.textContent = String(textarea.value.length); };
			textarea.addEventListener("input", update);
			update();
		});

		form.addEventListener("input", () => { dirty = true; });
		// Once a question is flagged, re-check it as the person fixes it.
		const recheck = (event) => {
			const field = event.target.closest("[data-field]");
			if (field && field.querySelector("[aria-invalid='true']")) checkField(field);
		};
		form.addEventListener("change", recheck);
		form.addEventListener("focusout", recheck);
		window.addEventListener("beforeunload", (event) => {
			if (dirty && !done) {
				event.preventDefault();
				event.returnValue = "";
			}
		});

		form.addEventListener("submit", (event) => {
			event.preventDefault();
			if (sending || !endpoint) return;
			const problems = [...form.querySelectorAll("[data-field]")].map(checkField).filter(Boolean);
			if (problems.length) {
				showErrorList(problems);
				return;
			}
			send();
		});

		async function send() {
			sending = true;
			submit.disabled = true;
			status.textContent = "Sending…";
			errorBox.hidden = true;
			try {
				const answer = await postJSON(endpoint, collect());
				if (answer && answer.ok) {
					done = true;
					showSuccess(answer);
				} else if (answer && answer.errors && Object.keys(answer.errors).length) {
					showServerErrors(answer.errors);
				} else {
					showProblem((answer && answer.message) || "Something went wrong on our end.");
				}
			} catch (err) {
				showProblem(err && err.name === "AbortError"
					? "It's taking too long to hear back from our server."
					: "We couldn't reach our server. Check your internet connection.");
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
				hp: form.querySelector('[name="hp"]').value,
			};
			form.querySelectorAll("[data-field]").forEach((field) => {
				const input = field.querySelector("input, select, textarea");
				data[input.name] = input.type === "checkbox" ? (input.checked ? "yes" : "") : input.value.trim();
			});
			return data;
		}

		function showSuccess(answer) {
			form.hidden = true;
			result.replaceChildren();
			result.append(el("h2", form.dataset.successTitle || "Received"));
			result.append(el("p", answer.message || "Thank you!"));
			if (answer.id) {
				const p = el("p", "");
				p.append("Your Applicant ID: ");
				p.append(el("strong", answer.id, "applicant-id"));
				result.append(p);
			}
			if (answer.emailed === false) {
				result.append(el("p", "We saved your " + what + ", but couldn't send the confirmation email. Please write down the information above."));
			}
			result.hidden = false;
			result.focus();
			result.scrollIntoView({ block: "start" });
		}

		function showServerErrors(errors) {
			const problems = [];
			Object.keys(errors).forEach((name) => {
				const field = form.querySelector(`[data-field="${CSS.escape(name)}"]`);
				if (!field) return;
				const input = field.querySelector("input, select, textarea");
				setFieldError(field, input, errors[name]);
				problems.push({ field, input, message: errors[name] });
			});
			if (problems.length) showErrorList(problems);
			else showProblem("Please check your answers and try again.");
		}

		function showErrorList(problems) {
			const list = el("ul", "");
			problems.forEach(({ field, input, message }) => {
				const link = el("a", `${field.dataset.label}: ${message}`);
				link.href = `#${input.id}`;
				link.addEventListener("click", (event) => {
					event.preventDefault();
					input.focus();
					input.scrollIntoView({ block: "center" });
				});
				const item = el("li", "");
				item.append(link);
				list.append(item);
			});
			const count = problems.length === 1 ? "1 answer" : `${problems.length} answers`;
			showBox(el("h2", `Please fix ${count}`), list);
		}

		function showProblem(reason) {
			const email = programEmail ? ` If it keeps happening, email ${programEmail}.` : "";
			showBox(
				el("h2", `We couldn't send your ${what}`),
				el("p", `${reason} Your answers are still here. Please try again in a minute.${email}`),
			);
		}

		function showBox(...children) {
			errorBox.replaceChildren(...children);
			errorBox.hidden = false;
			errorBox.focus();
			errorBox.scrollIntoView({ block: "start" });
		}

		function showClosed() {
			const box = document.createElement("div");
			box.className = "callout callout--gold";
			box.setAttribute("role", "note");
			box.append(el("p", "The application is closed", "callout__title"));
			box.append(el("p", form.dataset.closedMessage || "The application deadline has passed."));
			form.replaceWith(box);
		}
	}

	// Checks one question. Returns a problem, or null if the answer is fine.
	function checkField(field) {
		const input = field.querySelector("input, select, textarea");
		const type = field.dataset.type;
		const value = input.type === "checkbox" ? (input.checked ? "yes" : "") : input.value.trim();
		let message = "";
		if (!value) {
			if (input.required) {
				message = type === "checkbox" ? "Please check this box to continue."
					: input.tagName === "SELECT" ? "Please choose an option."
					: "Please answer this question.";
			}
		} else if (type === "email" && !EMAIL.test(value)) {
			message = "Please enter an email address like name@example.com.";
		} else if (type === "phone" && !isPhone(value)) {
			message = "Please enter a 10-digit phone number, like 208-555-0123.";
		} else if (type === "zip" && !/^\d{5}(-\d{4})?$/.test(value)) {
			message = "Please enter a 5-digit ZIP code.";
		} else if (type === "date" && !isPastDate(value)) {
			message = "Please enter a real date.";
		} else if (type === "number" && !/^\d{1,6}$/.test(value)) {
			message = "Please enter a number, like 2028.";
		} else if (input.maxLength > 0 && value.length > input.maxLength) {
			message = `Please keep this under ${input.maxLength} characters.`;
		}
		setFieldError(field, input, message);
		return message ? { field, input, message } : null;
	}

	function setFieldError(field, input, message) {
		const error = field.querySelector(".field__error");
		error.textContent = message;
		error.hidden = !message;
		if (message) input.setAttribute("aria-invalid", "true");
		else input.removeAttribute("aria-invalid");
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
