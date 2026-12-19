// Settings shared by every page in this folder. Volunteers don't need to
// edit this file.
//
// A page's web address comes from its file name:
//   about.md        ->  /about/
//   how-to-attend.md -> /how-to-attend/
//   apply/thank-you.md -> /apply/thank-you/
//   home.md         ->  /  (the home page)

export default {
	layout: "layouts/page.njk",
	cta: true,
	eleventyComputed: {
		permalink: (data) => {
			const address = data.page.filePathStem.replace(/^\/pages\//, "");
			if (address === "home") return "/";
			if (address === "404") return "/404.html";
			return `/${address}/`;
		},
	},
};
