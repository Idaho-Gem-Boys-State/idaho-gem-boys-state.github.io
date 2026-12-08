# Setting up the online application and sponsor forms

The website's **Apply** page and **Sponsor** page save their forms into a Google Sheet, using a small Google Apps Script. Online gifts go through **Zeffy**. This guide connects those pieces. You only do it once.

You don't need to know how to code. Set aside about an hour.

**You'll need:**
- The **Gem Boys State Google Workspace account**. Everything is created inside it, so it stays with the program and not with any one volunteer.
- Permission to edit the website on GitHub (see `README.md`).
- For step 7, the program's 501(c)(3) details (legal name, EIN, address) and a bank account for Zeffy payouts.

> **Leave the application switched off** (`open: false` in `site-details.yaml`, section 15) until you've finished this guide and `TESTING.md`.

---

## Step 1. Create the Google Sheet

1. Sign in to the **Gem Boys State Google account** and go to **sheets.google.com**.
2. Click **Blank spreadsheet**.
3. Click "Untitled spreadsheet" at the top left and name it **Gem Boys State applications and sponsors**.
4. Click **Share** (top right):
   - Under **General access**, keep it **Restricted**. Never choose "Anyone with the link". Applicants are minors.
   - Add only the staff who need it, as **Editor**. Anyone who can edit the Sheet can also change its script, so keep this list short.

## Step 2. Add the script

1. In the Sheet, click **Extensions → Apps Script**. A new browser tab opens.
2. Click **Untitled project** at the top and rename it **Gem Boys State forms**.
3. The editor shows a file called `Code.gs` with a few lines of sample code. **Select all of it and delete it.**
4. In another tab, open the website on GitHub and go into the **apps-script** folder. For each file below:
   - open the file on GitHub, click the **Copy raw file** button (two overlapping squares, top right of the code), and
   - paste it into the Apps Script editor as shown.

   | GitHub file | In Apps Script |
   |---|---|
   | `Code.gs` | Paste into the existing **Code.gs**. |
   | `Sheet.gs` | Click **+** next to "Files", choose **Script**, type `Sheet` (Apps Script adds `.gs`), then paste. |
   | `Matching.gs` | Same as above, named `Matching`. |
   | `appsscript.json` | First click the **gear icon** (Project Settings) on the left and tick **Show "appsscript.json" manifest file in editor**. Go back to the editor (the `< >` icon), open **appsscript.json**, select everything in it, and paste over it. |

5. Click the **Save** icon (or press Ctrl+S).

## Step 3. Run setup once

1. At the top of the editor, open the function menu (it may say `doGet` or `myFunction`) and choose **setup**. Click **Run**.
2. Google asks for permission the first time:
   - Click **Review permissions** and choose the Gem Boys State account.
   - If you see **"Google hasn't verified this app"**, click **Advanced**, then **Go to Gem Boys State forms (unsafe)**. This warning appears for any script that hasn't been through Google's app review. It's your own script, running in your own account.
   - Click **Allow**. The script asks to read and edit spreadsheets, send email as you (for confirmations), and connect to an external service (to read the questions from gemboysstate.org).
3. Wait for **Execution completed** at the bottom of the screen.
4. Go back to the Sheet's browser tab and **reload the page**. You should see six tabs (Dashboard, Applications, Sponsorships, Match suggestions, Sponsor inquiries, Posts) and a new **Boys State** menu.
5. Click **Boys State → Check the website connection**. It should say "Connected to https://gemboysstate.org".

If setup says it couldn't load the form settings, check that https://gemboysstate.org/forms/config.json opens in your browser, then run setup again.

## Step 4. Publish the script as a web app

This creates the address the website sends forms to.

1. In the Apps Script editor, click **Deploy → New deployment**.
2. Click the **gear icon** next to "Select type" and choose **Web app**.
3. Fill in:
   - **Description:** `Website forms`
   - **Execute as:** **Me** (the Gem Boys State account)
   - **Who has access:** **Anyone**
4. Click **Deploy**. If Google asks for permission again, allow it as in step 3.
5. Copy the **Web app URL**. It starts with `https://script.google.com/macros/s/` and ends with `/exec`.

**"Anyone" isn't one of the choices?** The Workspace settings don't allow sharing outside the organization. A Workspace administrator can allow it in the Google Admin console, under the sharing settings for Drive and Docs. Visitors never sign in, so the form only works with **Anyone**.

## Step 5. Connect the website

1. On GitHub, open `site-details.yaml` and click the pencil icon to edit it.
2. In **section 14**, paste the address between the quotation marks:
   ```yaml
     apps_script_url: "https://script.google.com/macros/s/AKfy...your-address.../exec"
   ```
3. While you're there, replace the placeholder `staff_email` with the real address that should receive sponsor inquiry alerts and replies.
4. Click **Commit changes** and wait about two minutes.

The sponsor inquiry form now works. The application stays closed until you switch it on in step 6.

## Step 6. Test, then open the application

1. Work through **`TESTING.md`**. Part C shows how to open the application briefly for testing.
2. When you're ready for real applications:
   - set the session dates and `application_deadline` in **section 3**, so the form closes by itself after the deadline, and
   - set `open: true` in **section 15**.

   The gold menu button switches to **Apply** at the next update of the site.

## Step 7. Set up online giving with Zeffy

Zeffy is free for nonprofits. It processes the payment, asks where the gift should go, and emails the tax receipt. Zeffy's screens change from time to time, so look for these settings rather than exact button names.

1. Create a free account at **zeffy.com** for Gem Boys State, using the 501(c)(3) details. Zeffy asks for a bank account for payouts; that's usually the treasurer's job.
2. Create a **donation form**, for example "Sponsor Gem Boys State". Add:
   - **Amount choices:** $500 (sponsors one delegate), $1,000 (Supporter), $2,500 (Gold Sponsor), $5,000 (Presenting Sponsor). Allow other amounts too, if you like.
   - A required **multiple-choice question**, "What would you like to sponsor?", with the choices: **Sponsor a delegate**, **Presenting Sponsor**, **Gold Sponsor**, **Supporter**.
   - A **multiple-choice question**, "Where should your delegate sponsorship go?", with the choices: **Wherever it's needed most**, **A specific county**, **A specific high school**.
   - A **short-answer question**, "Which county or high school?" (optional).
3. Make sure tax receipts are turned on, with the organization's legal name and EIN.
4. Find the form's **Share** or **Embed** option and copy the embed code. Copy **only the web address inside `src="…"`**. It starts with `https://www.zeffy.com/`.
5. In `site-details.yaml`, **section 14**, paste it into `zeffy_url` and commit. The Sponsor page now shows the form.

**Recording delegate sponsorships in the Sheet.** From time to time, export the payments from Zeffy (look for **Export**). For each **Sponsor a delegate** gift, add a row to the **Sponsorships** tab:

| Sponsorships column | What to put there |
|---|---|
| Date | Date of the gift |
| Sponsor name | The donor's or company's name |
| Contact (email or phone) | From Zeffy |
| Amount | The gift amount |
| Designation type | Their answer: Wherever it's needed most, A specific county, or A specific high school (pasted as-is is fine) |
| County or high school | Their answer to "Which county or high school?" |

Leave **Sponsorship ID**, **Number of delegates**, and **Status** blank. **Boys State → Suggest sponsor matches** fills them in (for example, $1,000 counts as 2 delegates). Program sponsor gifts (Presenting, Gold, Supporter) don't fund individual delegates, so they don't go on this tab.

## Step 8. Fill in the Posts tab

Add one row per American Legion Post: **Post number**, **Town**, **County**, and a contact's name, email, and phone. **Boys State → Suggest post by county** uses this tab. It lives only in the private Sheet, never on the website.

---

## Using the Sheet

- **Applications:** one row per applicant. Staff fill in the last five columns: Status, Assigned post, Funding source, Sponsorship ID, and Notes. You can sort and filter with the arrows in the column titles, move columns, and add columns of your own. The script still finds its own columns.
- **Don't delete real applicants' rows.** Set their Status to **Withdrawn** or **Declined** instead. New Applicant IDs continue from the highest one on the tab, so deleting the newest row would let its ID be used again. (Deleting test rows during `TESTING.md` is fine.)
- **Boys State menu:**
  - **Suggest sponsor matches** looks at applicants with Status "Post interview complete" and Funding source "Pending". It suggests an unassigned sponsorship from the same high school first, then the same county, then "wherever it's needed most", and writes the suggestions to **Match suggestions**. It never assigns anything by itself.
  - **Assign selected match:** select one or more rows on Match suggestions, then choose this. After you confirm, it writes the Sponsorship ID on the applicant (Funding source "Sponsor", Status "Funded") and the Applicant ID on the sponsorship. A sponsorship for several delegates stays "Unassigned" until all of them are used.
  - **Suggest post by county** fills in a blank **Assigned post** using the applicant's preferred Post, or the only Post in their county. When a county has several Posts, it leaves a note on the cell listing them.
  - **Set up or repair this Sheet** puts back missing tabs, columns, dropdowns, and colors. It never deletes rows, but it does reset the status colors and rebuild the Dashboard.
- **Dashboard** counts applications by status and county, who's paying, sponsorships, and sponsor inquiries. It updates by itself.

## Changing things later

- **Questions, deadlines, wording, sponsor levels, "Sold out":** edit `site-details.yaml` (sections 14–16). The script reads the questions from the website, so **no redeploy is needed**. A new question gets its own column at the right-hand end of the Applications tab the first time someone answers it. Run **Set up or repair this Sheet** to give it a dropdown if it has choices.
- **Never change a question's `id`** once applications have come in. That's how answers find their column.
- **After changing the script's code** (any `.gs` file):
  1. Paste the new code into the Apps Script editor and save.
  2. Click **Deploy → Manage deployments**, then the **pencil icon** (Edit).
  3. Under **Version**, choose **New version**, then **Deploy**.

  The web address stays the same. **Don't** use "New deployment", which creates a new address that the website doesn't know about.

## Starting a new year

1. In `site-details.yaml`, change the session year (section 3). New Applicant IDs then start at 0001 with the new year (GBS28-0001).
2. Keep a record of last year: in the Sheet, **File → Make a copy** and name it, for example, "Gem Boys State 2027 records".
3. Delete last year's rows from the live Sheet according to the program's retention rule. [TODO: Decide how long application information is kept, and update the Privacy page to match.]

## If something goes wrong

- **The form says it couldn't reach the server:**
  - Check that `apps_script_url` ends with `/exec`.
  - Check that the deployment's **Who has access** is **Anyone** (**Deploy → Manage deployments**).
  - Run **Boys State → Check the website connection**.
- **No confirmation emails:**
  - Check the spam folder.
  - In Apps Script, click **Executions** (left side) to see errors.
  - Google limits how many emails a script can send per day. Check the website connection shows how many are left.
- **"Authorization required" after a change:** run `setup` once from the editor and allow the permissions again.
- **A column or tab was deleted or renamed:** run **Boys State → Set up or repair this Sheet**.
