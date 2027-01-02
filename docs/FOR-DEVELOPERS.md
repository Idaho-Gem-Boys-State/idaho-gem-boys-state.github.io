# For developers

Technical notes for anyone maintaining the code. Volunteers updating content should read the main `README.md` instead.

## Stack

- **[Eleventy 3](https://www.11ty.dev/)** static site generator, with Nunjucks templates and Markdown content.
- **Plain CSS** (`src/assets/css/site.css`) and **vanilla JavaScript** (`src/assets/js/site.js` on every page, `forms.js` on pages with a form). No framework and no build step for CSS/JS. Every page works with JavaScript off.
- **Self-hosted fonts:** Barlow Condensed (700, 800) and Public Sans (variable), both under the SIL Open Font License (licenses in `src/assets/fonts/`). The site makes no requests to outside services unless analytics are turned on.
- **Hosting:** GitHub Pages via GitHub Actions (`.github/workflows/deploy.yml`). See `DEPLOYMENT.md`.

## Commands

| Command | What it does |
|---|---|
| `npm install` | Install dependencies (once) |
| `npm start` | Check `site-details.yaml`, then serve a live preview at http://localhost:8080 |
| `npm run build` | Check, then build to `_site/` |
| `npm run check` | Only run the checks |
| `npm run todo` | List every missing item. Add `-- --write` to save it to `docs/TODO.md` |
| `npm test` | Run the Apps Script code (`apps-script/`) against stand-ins for Google's services |
| `npm run try-forms` | Try the application at http://localhost:8090/apply/ with a pretend Sheet and pretend email |

## Layout

```
site-details.yaml        ← ALL yearly facts (dates, venue, cost, contacts, documents, forms, sponsors)
README.md                ← volunteer guide ("How to update the site for a new year")
SETUP.md / TESTING.md    ← one-time setup of the Sheet, Apps Script, and Zeffy; test plan
eleventy.config.js       ← Eleventy setup
apps-script/
  Code.gs                ← Google Apps Script (runs in the Sheet; pasted in and deployed by hand, see SETUP.md)
  BirthCertificates.gs   ← birth certificate checks, in the same script project
  appsscript.json        ← the script project's settings, for reference
lib/
  site-details.js        ← loads + validates site-details.yaml; computes dates, status, etc.
  forms-config.js        ← validates sections 14–16; builds the form settings and /forms/config.json
  form-render.js         ← HTML for the Apply and Sponsor page forms and sponsor cards
  shortcodes.js          ← {% … %} building blocks used in Markdown pages
  markdown.js            ← shared markdown-it instance
  transforms.js          ← highlights [TODO: …] in the built HTML
scripts/
  check-site.js          ← pre-build validation (runs before every build)
  list-todos.js          ← TODO report
  test-apps-script.js    ← npm test
  try-forms.js           ← npm run try-forms
  lib/apps-script-sandbox.js ← in-memory Sheet, email, cache, and locks for the two above
src/
  forms-config.11ty.js   ← publishes /forms/config.json for the Apps Script
  _data/site.js          ← exposes site-details.yaml to templates as `site`
  _data/navigation.yaml  ← menus
  _includes/layouts/     ← base.njk (frame), page.njk (inner pages), home.njk
  _includes/partials/    ← header, footer, call to action, session card, icon sprite
  pages/**/*.md          ← one Markdown file per page; URL = file path (apply/thank-you.md → /apply/thank-you/)
  assets/                ← css, js, fonts
  documents/             ← uploaded PDFs/Word files (copied as-is)
  images/                ← uploaded images (copied as-is)
  static/                ← favicon, share image, etc. (copied to the site root)
```

## How data flows

`lib/site-details.js` reads `site-details.yaml` (or the file named in the `SITE_DETAILS_FILE` environment variable) and returns the raw values plus computed ones. Templates use them as `site.*`:

- `site.session.announced`, `dates_text`, `dates_short`, `deadline_text`, `deadline_sentence`, `refund_text`, `refund_sentence`, `ordinal`
- `site.session.iso_start` / `iso_end` / `iso_deadline`: ISO timestamps in America/Boise time. The deadline is 23:59:59 local on the deadline day.
- `site.session.status`: `coming-soon | open | full | closed | in-session | over`, as of build time
- `site.cost.text`, `site.cost.check_payable_to_text`, `site.contact.people[].tel`, normalized `site.documents[]` (`href`, `kind`, `external`)

Markdown pages are pre-processed with Nunjucks (`markdownTemplateEngine: "njk"`), so they can use `{{ site.… }}` and shortcodes.

**Status changes at run time.** The home page session card renders every status message, hidden except the build-time one. `site.js` recomputes the status in the browser and runs the countdown, so the page stays correct between builds. Visitors without JavaScript see the build-time state and the deadline date.

## Shortcodes (for Markdown pages)

| Shortcode | Output |
|---|---|
| `{% sessionFacts %}` / `{% sessionFacts "posts" %}` / `{% sessionFacts "delegates" %}` | Grid of key facts (when, where, cost, deadline…) |
| `{% documentList "posts" %}` | Documents for one audience (`posts`, `delegates`) |
| `{% contactList %}` | Program email plus each contact person |
| `{% mailingAddress %}` | The Department mailing address |
| `{% findAPost %}` | Large "Find a Post near you" button |
| `{% button "Label", "/url/", "garnet" %}` | Button link (`garnet`, `ghost-dark`; `gold` only for How to Attend and Apply) |
| `{% socialLinks %}` | Instagram link, or a TODO if none is set |
| `{% photo "images/x.jpg", "alt text", "caption" %}` | Photo, or a placeholder if the path is `""` |
| `{% photoPair "images/a.webp", "alt", "images/b.webp", "alt" %}` | Two photos side by side at equal height, sized from the files themselves (JPEG, PNG, or WebP); stacks on phones |
| `{% video "YouTubeID", "Title" %}` | Click-to-load YouTube (privacy-enhanced), or a placeholder |
| `{% emblem %}` | Legion emblem, or the labeled placeholder until approved |
| `{% callout "Title", "gold" %}…{% endcallout %}` | Highlighted box (`navy`, `garnet`) |
| `{% faq "Question?" %}…{% endfaq %}` | Expandable question and answer |
| `{% steps %}1. …{% endsteps %}` | Numbered steps (wraps a Markdown ordered list) |
| `{% cards %}{% card "Title", "icon" %}…{% endcard %}{% endcards %}` | Card grid. Icons are the `i-*` symbols in `partials/icons.njk` |
| `{% applicationForm %}` | The Apply page: the form, or the closed message and a list of the questions |
| `{% applicationThanks %}` | The thank-you page: the Applicant ID and the next steps for how the family is paying |
| `{% applyButton %}` | "Apply now" while the application is open, otherwise the closed message and a preview link |
| `{% sponsorLevels %}` | Program sponsor level cards, with "Sold out" badges |
| `{% zeffyEmbed %}` | The embedded Zeffy form, or "Online giving is coming soon" while `zeffy_live` is false |
| `{% payFeeButton %}` | The delegate fee page's button, or nothing while `zeffy_live` is false |
| `{% sponsorInquiryForm %}` | The program sponsor inquiry form |
| `{% sponsorCheckAddress %}` | Where to mail sponsor checks, and who they're payable to |
| `{% sponsorThanks %}` | "Thank you to our sponsors", only when `sponsors.thank_you` has names |

Nunjucks requires **commas between arguments**. Shortcodes return HTML with no blank lines, because a blank line would end Markdown's HTML block. Markdown's typographer makes curly quotes, but its symbol replacements are off, so "501(c)(3)" isn't turned into "501©(3)".

## The forms (Apply and Sponsor pages)

```
browser ──POST, text/plain JSON──▶ Apps Script web app (doPost) ──▶ Google Sheet + email
   ▲                                     │
   └──────── JSON {ok, id, …} ◀──────────┘ (Google replies with a 302 to a JSON page that any site may read)
Apps Script ──reads──▶ https://gemboysstate.org/forms/config.json (built from site-details.yaml)
```

- **One source of truth.** The questions, deadline, open switch, next steps, and email text live in `site-details.yaml`. The build validates them (`lib/forms-config.js`), renders the forms (`lib/form-render.js`), and publishes `/forms/config.json`. The script caches that file for 5 minutes, with a 6-hour backup copy. So the server checks the same rules as the browser.
- **The two sides have to match.** The settings file has a `version`, and the script refuses one it doesn't know. If you change the file's shape, raise the number in both places, publish the site, then update the script.
- **No CORS preflight.** `forms.js` sends `Content-Type: text/plain` with a JSON body, which is a "simple" request. The page says "received" only after reading `{ok: true}`.
- **Retries are safe.** Every submission carries a random `submission_id`, and the script remembers it for 6 hours. Sending the same application again returns the same Applicant ID instead of saving a second row.
- **Saved answers.** Drafts are kept in `localStorage` for 30 days, and erased once the script confirms the application is saved. Every use is in a `try/catch`, so the form also works where storage is blocked.
- **The thank-you page** gets the first name, Applicant ID, and payment choice through `sessionStorage`, never the URL. Opened on its own, it shows general next steps.
- **Without JavaScript,** the form posts normally (`_format=text`), and the script answers in plain text.
- **Never return `HtmlService` from `doGet` or `doPost`.** A page served by the script can call every function in `Code.gs` whose name doesn't end in an underscore, and some of them read applications. Text and JSON can't.
- **Spam and abuse** (`LIMITS` in `Code.gs`):
  - a hidden honeypot field (`hp`), and a minimum time on the page (20 seconds for an application, 3 for a sponsor message)
  - 3 submissions per hour per email address, and 60 per 10 minutes overall
  - a 100,000-character request cap
- **Safe Sheet writes.** Text starting with `= + - @` gets a leading apostrophe, so it can't run as a formula. IDs are assigned under `LockService`, and the last number is also kept in a script property (`last_id_GBS27-`), so deleting a row never frees its ID.
- **Columns are found by label, not position.** Each one carries developer metadata (`gbs_column` = key), so staff can move, rename, or add columns. In a copied Sheet without that metadata, they're recognized by title.
- **Email problems never lose an application.** The row is saved first. Each email that fails, the student's or the parent's, adds its own flag, and **Send missing confirmations** retries only those.
- **The parent's signature is checked, not proven.** The parent gets their own email asking whether they gave permission, and the signature is compared with the parent's name (`parentFlags_`). Anything odd is a flag for staff, never a refusal, because real families share email addresses.
- **Privacy.** Only Applicant IDs appear in logs. The website takes no file uploads, and asks no insurance, Social Security, or financial questions.

### Birth certificates

`BirthCertificates.gs` handles uploads from a separate private Google Form, using three installable triggers that `bcSetup` creates (`bcOnForm`, `bcOnEdit`, `bcDaily`). It shares one namespace and one lock with `Code.gs`, so all its names start with `bc` or `BC`.

- **Nothing about the form is public.** `BC_FORM_ID` and `BC_FORM_LINK` are Script Properties. The build refuses a `birth_certificate_url` in `site-details.yaml`, because that file and `/forms/config.json` are public. The wording is public (`birth_certificate_section`), and `approvalEmail_` adds the link, or drops the whole section if there isn't one.
- **`Drive.Files.remove` skips the trash.** That needs the full Drive scope and the file's owner.
- **A file that won't delete keeps its link** on its row, marked as an old copy, and `bcDaily` tries again.
- **The Dashboard** counts from columns A and D of that tab with `INDIRECT`, so it works before the tab exists. If you change `BC.HEAD`, update `buildDashboard_`.

### Paying the fee

The `payment` question type is special: its answer (`help` or `self`) picks the next steps and emails. `self_pay_when` decides whether families who pay themselves get the Zeffy link on approval (the default) or as soon as they apply. The site never handles a payment. Staff set the **Fee** column by hand when Zeffy shows one.

### Sending students to Posts

- **The tracker is read-only to the script.** `updatePostsFromTracker` copies its "Legion Posts" and "Schools" tabs, finding columns by title. Its ID is the Script Property `TRACKER_ID`, because this repo is public.
- **`choosePost_`** picks a Post, or returns a note for staff. It reads the tracker's wording for ties ("also") and for Posts with no contacts ("nearest Post with contacts:"), so keep that wording in the tracker.
- **`studentForPost_` decides what a Post is told.** A test fails if it reads any other column. The parent's consent is `parent_post_ok`, and nobody is sent without it.
- **The wording** is `post_subject` and `post_body` in `site-details.yaml`. The website has to be published before the script can use it.

### Testing the forms

- `npm test` loads both script files into a Node `vm` with an in-memory Sheet (`scripts/lib/apps-script-sandbox.js`). The answers it sends are built from the real questions, so most tests keep working when the questions change.
- `npm run try-forms` serves a copy of the site with the application open, at http://localhost:8090/apply/. The form sends to the real `Code.gs`, behind a local server that copies Google's redirect.
  - See the saved rows and the emails at `/practice-sheet`, and the staff reading window at `/reader`.
  - A first name of `Netfail`, `Servererror`, or `Noemail` causes that problem on purpose.
  - It rebuilds the site only when it starts. While editing the form itself, restart it to see changes.
- The parts only Google can run (the real Sheet, Form, Drive, and email, and the deployment) are in `TESTING.md`.

## Guardrails

- **Venue name:** `scripts/check-site.js` fails the build if any word in `venue.check_words` appears in a file under `src/`, `docs/`, `apps-script/`, or in `README.md`, `SETUP.md`, or `TESTING.md`. The venue lives only in `site-details.yaml`.
- **Forms:** question ids must be unique, lowercase, and not one of the Sheet's own column names. The questions the script relies on (names, emails, school, county, and how the fee is paid; for inquiries, name, email, and level) must stay. The Apps Script and Zeffy addresses are checked for the right shape.
- **Validation:** missing or invalid fields, impossible dates, a deadline after the start date, and document or emblem files that don't exist all stop the build with plain-English messages. File-name capitalization is checked exactly, because the host is case-sensitive even when your laptop isn't.
- **Placeholder phone numbers** (555-01xx) produce a warning.
- **TODOs:** any `[TODO: …]` in visible text is wrapped in `<mark class="todo">` (see `lib/transforms.js`), so gaps are obvious in previews and in the prototype.

## Paths and hosting

`pathPrefix` comes from the `PATH_PREFIX` environment variable. The workflow sets it from `actions/configure-pages`. This repository is an organization site (`idaho-gem-boys-state.github.io`), so the prefix is `/` both now and on a custom domain. A project-site repository (for example `…github.io/website/`) would get `/website/` automatically. Eleventy's `HtmlBasePlugin` rewrites every absolute URL in the HTML, so templates and Markdown should use root-relative links like `/about/`. CSS uses relative URLs for fonts.

When testing a prefixed build locally in Git Bash, set `MSYS_NO_PATHCONV=1`, or Git Bash rewrites a value like `/website/` into a Windows path.

## Testing different states locally

To preview "dates announced" without touching the real data file, copy `site-details.yaml` somewhere outside the project, edit it, and run:

```bash
SITE_DETAILS_FILE=/path/to/copy.yaml npx @11ty/eleventy --serve --port=8081
```

## Accessibility and quality checks done at launch

- axe-core (WCAG 2.0/2.1/2.2 A and AA, plus best practices) on all pages at 375px and 1280px: no violations.
- Worst-case contrast of text over gradients and artwork, measured from rendered pixels: all text meets AA.
- html-validate: no errors (style-only rules aside).
- Keyboard: skip link, menu button (`aria-expanded`, Escape closes it and returns focus, closes when focus leaves), visible 3px focus rings, native `<details>` for FAQs.
- `prefers-reduced-motion` turns off the twinkle and hover motion. Forced-colors mode is supported.

Re-run checks like these after significant design changes.

## Dependencies

`npm audit` reports advisories in packages Eleventy uses while building (for example `chokidar`, `braces`, `nunjucks`). They run only on the build machine. Nothing from them is shipped to visitors, who receive static HTML, CSS, and JS. Don't run `npm audit fix --force`: it "fixes" them by downgrading Eleventy to a years-old version. Update Eleventy normally when new versions come out.

## Design tokens

Colors, fonts, and spacing are CSS custom properties at the top of `site.css`: red (garnet, Idaho's state gem), white, and blue (navy). Gold is reserved for the How to Attend and Apply buttons (`.btn--gold`), so they stand out. Don't use it anywhere else. The gem logo, background artwork, and icons are inline SVG symbols in `src/_includes/partials/icons.njk`. The logo is a **placeholder** until an official one exists. The share image (`src/static/og-image.png`) and PNG icons were rendered from the same artwork. Re-render them if the logo changes.
