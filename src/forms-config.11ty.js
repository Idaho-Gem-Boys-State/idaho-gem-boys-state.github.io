// Publishes the form questions and settings at /forms/config.json.
// The Google Apps Script reads this file, so the website and the Google
// Sheet always agree on the questions. Volunteers: edit site-details.yaml,
// not this file.

export default class FormsConfig {
	data() {
		return {
			permalink: "/forms/config.json",
			eleventyExcludeFromCollections: true,
		};
	}

	render({ site }) {
		return `${JSON.stringify(site.forms_config, null, 2)}\n`;
	}
}
