// Gem Boys State: small enhancements. Every page still works without this file.

(() => {
	// ---- Phone menu ----
	const header = document.querySelector("[data-header]");
	const toggle = header && header.querySelector(".nav-toggle");
	if (toggle) {
		const label = toggle.querySelector(".nav-toggle__label");
		const setOpen = (open) => {
			toggle.setAttribute("aria-expanded", String(open));
			header.toggleAttribute("data-open", open);
			if (label) label.textContent = open ? "Close" : "Menu";
		};
		toggle.addEventListener("click", () => setOpen(toggle.getAttribute("aria-expanded") !== "true"));
		document.addEventListener("keydown", (event) => {
			if (event.key === "Escape" && header.hasAttribute("data-open")) {
				setOpen(false);
				toggle.focus();
			}
		});
		// Close the menu when keyboard focus moves on past it.
		header.addEventListener("focusout", (event) => {
			if (header.hasAttribute("data-open") && event.relatedTarget && !header.contains(event.relatedTarget)) setOpen(false);
		});
		window.matchMedia("(min-width: 76rem)").addEventListener("change", (event) => {
			if (event.matches) setOpen(false);
		});
	}

	// ---- Home page countdown and session status ----
	const card = document.querySelector("[data-session][data-deadline]");
	if (card) {
		const deadline = Date.parse(card.dataset.deadline);
		const start = Date.parse(card.dataset.start);
		const end = Date.parse(card.dataset.end);
		const full = card.dataset.full === "true";
		const setUnit = (unit, value, singular, plural) => {
			const num = card.querySelector(`[data-unit="${unit}"]`);
			const lbl = card.querySelector(`[data-label="${unit}"]`);
			if (num) num.textContent = String(value);
			if (lbl) lbl.textContent = value === 1 ? singular : plural;
		};
		const update = () => {
			const now = Date.now();
			const state = now > end ? "over"
				: now >= start ? "in-session"
				: full ? "full"
				: now > deadline ? "closed"
				: "open";
			card.querySelectorAll("[data-state]").forEach((el) => { el.hidden = el.dataset.state !== state; });
			if (state === "open" && !Number.isNaN(deadline)) { // no countdown until there's a deadline
				let minutes = Math.max(0, Math.floor((deadline - now) / 60000));
				const days = Math.floor(minutes / 1440);
				minutes -= days * 1440;
				const hours = Math.floor(minutes / 60);
				minutes -= hours * 60;
				setUnit("days", days, "day", "days");
				setUnit("hours", hours, "hour", "hours");
				setUnit("minutes", minutes, "min", "min");
			}
		};
		update();
		setInterval(update, 30000);
	}

	// ---- Videos load from YouTube only after someone presses play ----
	document.querySelectorAll("[data-video-id]").forEach((box) => {
		const start = box.querySelector(".video__start");
		if (!start) return;
		start.addEventListener("click", (event) => {
			event.preventDefault();
			const frame = document.createElement("iframe");
			frame.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(box.dataset.videoId)}?autoplay=1&rel=0`;
			frame.title = box.dataset.videoTitle || "Video";
			frame.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
			frame.allowFullscreen = true;
			box.replaceChildren(frame);
			frame.focus();
		});
	});

	// ---- "In their words": arrows for the sideways row of quotes ----
	const track = document.querySelector("[data-quotes]");
	const nav = document.querySelector("[data-quotes-nav]");
	if (track && nav) {
		const prev = nav.querySelector("[data-quotes-prev]");
		const next = nav.querySelector("[data-quotes-next]");
		const step = () => {
			const card = track.firstElementChild;
			const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
			return card ? card.getBoundingClientRect().width + gap : track.clientWidth;
		};
		const update = () => {
			const fits = track.scrollWidth <= track.clientWidth + 2;
			nav.hidden = fits;
			prev.disabled = track.scrollLeft <= 2;
			next.disabled = track.scrollLeft + track.clientWidth >= track.scrollWidth - 2;
		};
		prev.addEventListener("click", () => track.scrollBy({ left: -step(), behavior: "smooth" }));
		next.addEventListener("click", () => track.scrollBy({ left: step(), behavior: "smooth" }));
		track.addEventListener("scroll", update, { passive: true });
		window.addEventListener("resize", update);
		update();
	}

	// ---- Print every FAQ answer, not just the open ones ----
	const closed = [];
	window.addEventListener("beforeprint", () => {
		document.querySelectorAll("details:not([open])").forEach((d) => { closed.push(d); d.open = true; });
	});
	window.addEventListener("afterprint", () => {
		closed.splice(0).forEach((d) => { d.open = false; });
	});
})();
