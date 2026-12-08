import markdownIt from "markdown-it";

// One shared Markdown renderer for pages and shortcodes.
// typographer turns "straight quotes" into curly ones; linkify turns plain
// web and email addresses into links.
export const md = markdownIt({ html: true, linkify: true, typographer: true });

// Keep the curly quotes, but turn off symbol swaps like (c) → ©, which
// would mangle "501(c)(3)".
md.disable("replacements");
