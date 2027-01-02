# How to update the site for a new year

This is the website for **Gem Boys State**, Idaho's week-long civics program for rising high school seniors.

You don't need to know how to code to keep it up to date. Everything happens on GitHub, in your web browser. When you save a change, the website rebuilds itself and the new version goes live about two minutes later.

> **The most important rule:** the activities, traditions, events, and schedule of the week are a surprise on purpose. Never describe them on the website. Describe the week only in broad strokes, as the existing pages do.

---

## Contents

1. [Before you start](#1-before-you-start)
2. [How to edit a file on GitHub](#2-how-to-edit-a-file-on-github)
3. [The yearly checklist](#3-the-yearly-checklist)
4. [Uploading documents](#4-uploading-documents)
5. [Changing the words on a page](#5-changing-the-words-on-a-page)
6. [Adding photos](#6-adding-photos)
7. [Special situations](#7-special-situations)
8. [If something goes wrong](#8-if-something-goes-wrong)
9. [What's still missing](#9-whats-still-missing)
10. [The online application and sponsors](#10-the-online-application-and-sponsors)

---

## 1. Before you start

You need:

- **A free GitHub account.** Sign up at github.com.
- **Permission to edit this project.** Ask an owner of the **Idaho-Gem-Boys-State** organization on GitHub to add you. *(Current owner: GitHub user `dmfenter`. Update this line when that changes.)*

Two places to bookmark:

- **The project on GitHub**, where you make changes: https://github.com/Idaho-Gem-Boys-State/idaho-gem-boys-state.github.io
- **The live website**, where you check your changes: https://gemboysstate.org

---

## 2. How to edit a file on GitHub

1. Open the project on GitHub and click the file you want to change.
2. Click the **pencil icon** (top right of the file) to start editing.
3. Make your change.
4. Click the green **Commit changes...** button. In the box that appears, write a short note about what you changed (for example, "2027 dates"), then click **Commit changes** again.
5. Wait about two minutes, then refresh the live website to see your change.

To check that it worked, click the **Actions** tab at the top of the project:

- A **green check mark** means your change is live.
- A **red X** means something needs fixing. The website keeps showing the previous version until it's fixed, so nothing breaks for visitors. See [If something goes wrong](#8-if-something-goes-wrong).

---

## 3. The yearly checklist

Almost everything that changes from year to year lives in **one file: `site-details.yaml`**. It's at the top level of the project. Every date, price, place, contact, and document link on the website comes from it.

It's full of notes (lines starting with `#`) explaining each setting. A few rules:

- Only change the text **after** the colon (`:`) on a line.
- Keep the `"quotation marks"` around text that already has them.
- **Don't change the spaces at the start of a line.** They matter.
- Write dates as **YEAR-MONTH-DAY**: `2027-04-15` means April 15, 2027.
- `true` and `false` never get quotation marks.

### When the new session's dates are set (usually early in the year)

In `site-details.yaml`, **section 3 (The next session)**:

- [ ] `year`: the session's year, for example `2028`
- [ ] `number`: which session it is (2026 was the 82nd, so 2028 is the 84th)
- [ ] `start_date`, `end_date`, `application_deadline`, `interview_deadline`, `fee_deadline`, `refund_deadline`
- [ ] `capacity`: the most delegates who can attend
- [ ] `capacity_reached`: set back to `false`
- [ ] `dates_announced`: change to `true`. The countdown on the home page starts once `application_deadline` is filled in too.

Then check the other sections:

- [ ] **Section 4 (Where):** still the right venue?
- [ ] **Section 5 (Cost):** still the right amount? Who checks are payable to?
- [ ] **Section 7 (Contacts):** still the right people and phone numbers?
- [ ] **Section 9 (Documents):** upload the new Post Commander letter (see [Uploading documents](#4-uploading-documents)) and update the list.
- [ ] **Section 15 (Application):** check the questions and the closed message. When applications should open, set `open: true`.
- [ ] **Section 16 (Sponsors):** set every level's `sold_out` back to `false`, and update `logo_deadline` and the `thank_you` list.

### During the application season

- [ ] When every spot is taken, set `capacity_reached: true`. The home page will tell families to email about the stand-by list.
- [ ] When a program sponsor level's spots are all taken, set its `sold_out: true` (section 16).

You don't need to do anything when the deadline passes or the session starts. The home page and the Apply page change by themselves.

### After the session

- [ ] Add the two new **Boys Nation senators** to `src/pages/boys-nation.md`, newest year at the top.
- [ ] **Within one month after the session ends:** delete everything but contact information, as the Privacy page promises (`SETUP.md`, "Deleting information after the session").
- [ ] Get the Google Sheet ready for next year (`SETUP.md`, "Starting a new year").
- [ ] When you're ready to start the next year, change `year` and `number`, set `dates_announced: false`, and update `coming_soon_message` (for example, "Dates for the 2028 session will be announced in early 2028."). The home page will show "Dates coming soon" until the new dates are set.

---

## 4. Uploading documents

Documents (PDFs and Word files) can live in two places:

- **On this website (recommended).** Their web addresses never change.
- **On another website**, like the Department of Idaho site. Paste the full address starting with `https://`.

**To upload a document to this website:**

1. In the project on GitHub, open the folder `src`, then `documents`.
2. Click **Add file → Upload files**, then drag your file in.
3. Click **Commit changes**.

Give files short, simple names with no spaces, like `2028-commander-letter.pdf`. Capital letters matter: `Letter.pdf` and `letter.pdf` are different files.

**To list it on the website**, add an entry to section 9 of `site-details.yaml`:

```yaml
  - title: "2028 Letter to Post Commanders"
    for: posts
    link: "documents/2028-commander-letter.pdf"
    note: ""
```

- `for` decides which page lists it: `posts` (For Legion Posts) or `delegates` (Getting Ready). Every document also appears on the Documents page.
- Leave `link` as `""` to show "Coming soon."
- Delete last year's entries when they're no longer useful.

---

## 5. Changing the words on a page

Each page's words are in a file in the folder `src/pages`:

| Page | File |
|---|---|
| Home | `src/pages/home.md` (the words for each section are near the top) |
| The Experience | `src/pages/the-experience.md` |
| How to Attend | `src/pages/how-to-attend.md` |
| Getting Ready | `src/pages/getting-ready.md` |
| For Legion Posts | `src/pages/for-posts.md` |
| About | `src/pages/about.md` |
| Boys Nation & Alumni | `src/pages/boys-nation.md` |
| Documents | `src/pages/documents.md` |
| Apply | `src/pages/apply.md` (the questions are in `site-details.yaml`, section 15) |
| Application received | `src/pages/apply/thank-you.md` (the steps shown there are in `site-details.yaml`, section 15) |
| Sponsor | `src/pages/sponsor.md` (prices, levels, and "Sold out" are in `site-details.yaml`, section 16) |
| Contact | `src/pages/contact.md` |
| Privacy | `src/pages/privacy.md` |

These files use **Markdown**, a simple way to format text:

| You type | You get |
|---|---|
| `## Section title` | A section heading |
| `**bold words**` | **bold words** |
| `*slanted words*` | *slanted words* |
| `- an item` (at the start of a line) | A bullet point |
| `[link text](https://example.org)` | A link |

Leave a blank line between paragraphs.

**Parts to leave alone (or copy carefully):**

- **`{{ site.something }}`**: fills in automatically from `site-details.yaml`, like the year or the cost. Don't type the actual value. Change it in `site-details.yaml` instead.
- **`{% something %}`**: a ready-made building block, like a question-and-answer box. To add another one, copy an existing one, including its matching `{% end... %}` line. For example:

  ```
  {% faq "Your question here?" %}
  The answer goes here.
  {% endfaq %}
  ```

- **`{# ... #}`**: a note for editors. It never appears on the website.
- **`[TODO: ...]`**: missing information. It shows up highlighted in yellow until someone replaces it with the real information.

**Never type the venue name into a page file.** Use `{{ site.venue.name }}` so it updates automatically when the venue changes. The site checks for this and won't build if the venue name appears in a page file.

---

## 6. Adding photos

Only post a photo if:

- **Everyone identifiable in it has given consent.** Most delegates are minors, so that means a parent or guardian's consent too.
- **It doesn't give away the week**: no specific events, traditions, or schedules.

To add one:

1. Make the photo smaller first (under about 500 KB). A free tool like squoosh.app works well.
2. Upload it to `src/images` the same way as a document.
3. In the page file, find a photo placeholder that looks like `{% photo "", "..." %}`, and fill it in:

   ```
   {% photo "images/capitol-steps.jpg", "Describe what's in the photo, for people who can't see it" %}
   ```

   A `{% photo %}` is shown wide and trimmed to fit. For a tall photo, or two photos side by side, use a pair instead. They're shown at the same height and never trimmed:

   ```
   {% photoPair "images/first.webp", "Describe the first photo", "images/second.webp", "Describe the second photo" %}
   ```

---

## 7. Special situations

### The venue changes

Edit **section 4** of `site-details.yaml`: `name`, `city`, `address`, and `note`. Also update `check_words` to a word that belongs only to the new venue. Every page updates automatically.

### The American Legion emblem is approved

1. Upload the emblem image to `src/images`.
2. In **section 11** of `site-details.yaml`, set `image: "images/your-file-name.png"` and `approved: true`.

### The site officially launches

1. In `site-details.yaml`, check that `hide_from_search` is `false`, so Google can list the site, and that `prototype` is `false`, so there's no red "Prototype" banner.
2. Once the web address (domain) is set up, put it in `website_address`. Setup steps are in `docs/DEPLOYMENT.md`.

### Changing the program's email address

In **section 7** of `site-details.yaml`, change `email:`. Every page updates, and families' replies go to the new address too. Alerts about new applications go to a different setting: `staff_email` in section 14.

### Adding a contact person

In **section 7** of `site-details.yaml`, copy the four lines that start at `- name:` and paste them underneath, keeping the same spaces. Only list a phone number or email with that person's permission.

---

## 8. If something goes wrong

**A red X in the Actions tab:** click it, then click **build**, then open the step called **Check site details and build**. The message says what's wrong and which line to fix, for example:

```
The website was NOT built. Please fix this problem:
  - session: start_date should be a date written YEAR-MONTH-DAY, like 2027-04-15.
```

Fix the file the same way you edited it, and the site rebuilds.

**Undoing a change:** open the file on GitHub and click **History**. It lists every saved version. Open an older version, copy its text, and paste it back in.

**Still stuck?** `docs/FOR-DEVELOPERS.md` explains how the site works for anyone with coding experience.

---

## 9. What's still missing

`docs/TODO.md` lists every piece of missing information, both the notes in `site-details.yaml` and the yellow `[TODO]` placeholders on each page.

---

## 10. The online application and sponsors

Students apply on the **Apply** page. Each application becomes one row in a private **Google Sheet**. The student gets a confirmation email, and their parent gets one asking whether they gave permission. Sponsors can write to you from the **Sponsor** page, which saves to the same Sheet.

- **First time?** Follow `SETUP.md` to create the Sheet and connect it, then `TESTING.md` to try it.
- **Keep the Sheet private.** Applicants are minors. Share it only with the staff who need it, and never with "Anyone with the link".

### Opening, closing, and the deadline

All of this is in `site-details.yaml`:

| To do this | Change this |
|---|---|
| Open the application | Section 15: `open: true` |
| Close it right away | Section 15: `open: false` |
| Set or extend the deadline | Section 3: `application_deadline`, written like `"2027-04-15"` |

The application closes by itself at 11:59 p.m. Boise time on the deadline.

### Changing the questions

The questions are in **section 15** of `site-details.yaml`. Change them before you open the application, not while students are filling it in. Fixing a typo is fine anytime.

- **Reword one:** change the text after `label:`.
- **Make it optional:** `required: false`.
- **Change the choices:** edit the lines under `options:`.
- **Remove one:** delete from its `- id:` line down to just above the next question. Answers already in the Sheet stay there. A few questions can't be removed because the script needs them, and the site will tell you which.
- **Add one:** copy a similar question, paste it where you want it, and give it a new `id`. Once the website has updated, click **Boys State → Set up or repair this Sheet** to add its column at the right-hand end. You can drag the column anywhere.

**Never change a question's `id`** once applications have come in. It connects the answers to their column.

### Handling applications

Everything happens in the Google Sheet, using the **Status** column and the **Boys State** menu.

| What happens | What you do | Status |
|---|---|---|
| A student applies | Nothing yet | New |
| You read it | Click its row, then **Boys State → Read applications**. You can keep using the Sheet behind the window. | Reviewing |
| You decide | Choose a Status | Approved, Waitlist, or Not selected |
| You tell approved families | **Boys State → Email approved applicants**. It shows you the list and asks before sending. | Approved |
| You match them with a Post | **Boys State → Suggest Posts**, then check **Assigned Post** | Approved |
| You tell the Post | **Boys State → Email Posts about their students**. It shows you the list and asks before sending. | Changes to Sent to Post by itself |
| The Post interviews them | Choose a Status when the Post tells you | Interviewed |
| The Post can't or won't pay | Set **Fee** to "Needs sponsor", then see "Matching sponsors to delegates" below. They don't need an interview. | Leave it as it is |
| The fee is paid | Set **Fee** to who paid it | Confirmed |

- **Families paying the fee themselves** skip the interview. Their approval email has the payment link. When the payment shows up in Zeffy, set **Fee** to "Paid by family" and Status to "Confirmed".
- **Online payments** are off until `zeffy_live` is `true` in section 14 of `site-details.yaml` (`SETUP.md`, "Turning Zeffy on"). After that, Posts can pay online too. Nothing is marked paid by itself, so check Zeffy for new payments and update the Sheet by hand.
- **Matching students with Posts:** this is only for approved students who asked for help with the fee. **Suggest Posts** tries the Post they named, then their school's nearest Post, then the only Post in their town or county. If it can't tell, or the Post has no email address, it leaves **Assigned Post** blank with a note. It never changes a Post you chose.
- **What a Post is told:** the student's name, Applicant ID, school, phone, and email, and their parent's name, phone, and email. Never health answers, birth dates, or essays. Email the family first: the script won't email a Post until **Approval email** has a date.
- **A Post that hasn't answered:** the Dashboard counts students sent to a Post 10 or more days ago with no interview yet. Phone the Post. To try a different one, change **Assigned Post**, clear **Post emailed**, set Status back to "Approved", and email Posts again.
- **Birth certificates:** we check them, but never keep them. Approved families upload a copy through a private form (`SETUP.md`, step 10). On the **Birth Certificates** tab, open the file, compare the name and date of birth, type your initials, and choose **Good** or **Needs new copy**. The file is then permanently deleted. Don't download or print it. The Dashboard counts confirmed delegates whose certificate isn't verified. If someone emails or texts you one, ask them to use the link, then delete the message and empty the trash. Never post the form's link or put it on GitHub.
- **Waitlist and Not selected:** the script doesn't email these families. Please write to them yourself.
- **Emails from the menu** come from the Google account of whoever clicks, so it's best if the same account always does it.
- **Did a parent really sign it?** If a parent replies that they didn't give permission, set Status to "Withdrawn". Before you approve anyone flagged "Signature isn't the parent's name" or "Parent and student have the same email", call the parent. Their phone number is in the Sheet.
- **Other flags** point out what to double-check, like a student who isn't sure about the full week, or two applications from the same email address.
- **If a student drops out,** set Status to "Withdrawn" and keep the row.
- **Busy days:** a regular Gmail account can email 100 people a day, which covers about 33 applications. After that, applications are still saved, and flagged "Student email not sent" or "Parent email not sent". The next day, click **Boys State → Send missing confirmations**.

You can sort, filter, move columns, and add columns of your own. The **Dashboard** tab counts everything for you.

**Rows too tall?** The long answers are shown in full. To shorten the rows, select those columns and choose **Format → Wrapping → Clip**. You can still read everything in the **Read applications** window.

### Getting notified about new applications

You already get a short email about each one, sent to the `staff_email` address in section 14 of `site-details.yaml`. If you'd like Google Sheets to email you too:

1. Open the Sheet on a computer.
2. Click **Tools → Notification settings → Edit notifications**.
3. Choose **Any changes are made**, then **Email - daily digest** or **Email - right away**.
4. Click **Save**.

Each person turns this on for themselves. Google doesn't notify people about their own changes, and the script saves applications as the account that set it up, so that account probably won't get these.

### Matching sponsors to delegates

1. **Record the gift.** Add a row to the **Sponsorships** tab for each gift that sponsors a delegate, whether it came by check or through Zeffy (look for **Export** there). Fill in the dark red columns. Leave the others blank. For **Designation type**, choose "Anywhere", unless the sponsor told you they want to help a certain county or high school. The giving form doesn't ask.
2. **Boys State → Suggest sponsor matches** fills in the blanks and looks for approved delegates whose **Fee** is **Needs sponsor**. Set that yourself once you know their Post can't or won't pay, so sponsor money never replaces a Post's. It tries the same high school first, then the same county, then "wherever it's needed most". It only suggests.
3. **To accept a suggestion,** click its row on the **Match suggestions** tab, then **Boys State → Assign selected match**. The sponsor's name goes beside the delegate, and the delegate's name goes beside the sponsor.

Gifts at the program sponsor levels, including donated goods and services, don't pay for individual delegates, so they don't go on this tab.

**To thank sponsors on the website,** add them to `thank_you` in section 16 of `site-details.yaml`, with their permission. It can say how many delegates they sponsored. Never say which students.

---

### Optional: previewing on your own computer

You can always edit on GitHub. If you'd like to preview changes before they go live:

1. Install **Node.js** (the "LTS" version) from nodejs.org.
2. Download the project (on GitHub: **Code → Download ZIP**, then unzip it).
3. Open a terminal in the project folder and run `npm install` (only needed the first time), then `npm start`.
4. Open http://localhost:8080 in your browser. The preview updates as you save files.

**To try the application without Google,** run `npm run try-forms` instead, and open http://localhost:8090/apply/. What you send shows up at http://localhost:8090/practice-sheet, along with the emails. Nothing is saved or sent for real.

To refresh the list in `docs/TODO.md`, run `npm run todo -- --write`.
