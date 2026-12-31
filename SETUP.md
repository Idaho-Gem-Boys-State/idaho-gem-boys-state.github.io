# Setting up the online application

The website's **Apply** and **Sponsor** pages save their forms into a private Google Sheet. A small script inside the Sheet does the saving and sends the emails. This guide connects the pieces. You only do it once, and you don't need to know how to code.

- **Steps 1 to 5** create the Sheet, add the script, and connect the website. Do these in one sitting.
- **Step 6** tests everything, then opens the application.
- **Steps 7 to 9** add online payments and the list of Posts. They can wait until you're ready.
- **Step 10** sets up birth certificate checks. Finish it before you email approved applicants.

**You'll need:**
- **The Google account that will own the Sheet.** A regular Gmail account works. Families will see its address as the sender of their emails. You can [move to another account](#moving-to-another-google-account) later.
- **Permission to edit the website on GitHub.** See `README.md`, section 1.

Google and Zeffy change their screens now and then. If a button isn't named exactly as it is here, look for the closest match.

> **Keep the application closed** (`open: false` in `site-details.yaml`, section 15) until step 6.

---

## Step 1. Create the Google Sheet

1. Sign in to the Google account that will own the Sheet, and go to **sheets.google.com**.
2. Click **Blank spreadsheet**. At the top left, change "Untitled spreadsheet" to **Gem Boys State applications**.
3. Click **Share** (top right):
   - Under **General access**, keep **Restricted**. Never choose "Anyone with the link". Applicants are minors.
   - Add the program's email account and the few staff who review applications, as **Editor**. An editor can read every application and change the script, so keep this list short.

## Step 2. Paste in the script

1. In the Sheet, click **Extensions → Apps Script**. A new browser tab opens.
2. Click **Untitled project** at the top and name it **Gem Boys State forms**.
3. You'll see a file called `Code.gs` with a few lines in it. Click inside it, select everything (Ctrl+A, or Command+A on a Mac), and delete it.
4. In another tab, open the website's project on GitHub, then the folder **apps-script**, then **Code.gs**. Click **Copy raw file** (two overlapping squares, above the code on the right).
5. Go back to the script tab, click in the empty file, and paste (Ctrl+V or Command+V).
6. Click the **Save** icon above the code.

## Step 3. Run setup

This builds the tabs, dropdowns, and colors.

1. Above the code, open the menu of function names (it probably says `doGet`), choose **setup**, and click **Run**.
2. Google asks for permission:
   - Click **Review permissions** and choose your account.
   - If you see **"Google hasn't verified this app"**, click **Advanced**, then **Go to Gem Boys State forms (unsafe)**. Google shows this for any script it hasn't reviewed. This one is yours, and it runs in your own account.
   - **Allow every permission on the list.** If there are checkboxes, tick them all. The script needs them to fill in the Sheet, send emails, read the questions from gemboysstate.org, and open its reading window. At this point, it only ever opens this one Sheet.
3. Go to the Sheet's browser tab. When you see **"All the tabs are ready"**, click **OK**. The script tab may say "Running" until you do.
4. Reload the Sheet. After a few seconds, a **Boys State** menu appears to the right of Help. There are seven tabs: Dashboard, Applications, Sponsorships, Match suggestions, Sponsor inquiries, Posts, and Schools.
5. Click **Boys State → Check the website connection**. It should say "Connected to https://gemboysstate.org".

## Step 4. Publish the script as a web app

This gives the script a web address, so the website can send it applications.

1. In the script tab, click **Deploy → New deployment**.
2. Click the **gear icon** beside "Select type" and choose **Web app**.
3. Fill in:
   - **Description:** `Website forms`
   - **Execute as:** **Me**
   - **Who has access:** **Anyone**. Don't choose "Anyone with Google account", because students would have to sign in to Google.
4. Click **Deploy**. If Google asks for permission again, allow it as you did in step 3.
5. Copy the **Web app URL**. It starts with `https://script.google.com/macros/s/` and ends with `/exec`.
6. **Check it:** open a private (incognito) browser window and paste the address in. You should see a line of text that includes `Gem Boys State forms`. If you see a Google sign-in page instead, go back and check **Who has access**.

## Step 5. Connect the website

1. On GitHub, open `site-details.yaml` and click the pencil icon.
2. In **section 14**, paste the address between the quotation marks:
   ```yaml
     apps_script_url: "https://script.google.com/macros/s/your-address-here/exec"
   ```
3. Check `staff_email`, just below. Alerts about new applications go there. Replies from families go to the contact email in section 7.
4. Click **Commit changes**, and wait about two minutes for the website to update.

## Step 6. Test it, then open the application

1. Work through **`TESTING.md`**. It covers opening the application for a test and deleting the test afterward.
2. When you're ready for real applications, edit `site-details.yaml`:
   - **Section 3:** fill in the session dates and the `application_deadline`.
   - **Section 15:** set `open: true`.

The **Apply** buttons across the website switch on by themselves.

---

## Step 7. Let sponsors give online (Zeffy)

Zeffy is free for nonprofits. It takes the payment, asks what the gift is for, and emails the tax receipt.

1. Create an account for Gem Boys State at **zeffy.com**. You'll need the nonprofit's legal name, EIN, and address, plus a bank account for payouts. That's usually a job for the treasurer.
2. Create a **donation form**, for example "Sponsor Gem Boys State", with:
   - **Amounts:** $500 (sponsors one delegate), $1,000 (Jasper), $2,000 (Opal), and $5,000 (Star Garnet).
   - A required **multiple-choice question**, "What would you like to sponsor?": **Sponsor a delegate**, **Star Garnet**, **Opal**, **Jasper**.

   Don't add In-Kind Partner. Those are donated goods and services, so they aren't paid online.
3. Turn on tax receipts for this form.
4. Find the form's **Share** or **Embed** option and copy the embed code. You only need the address inside `src="…"`, which starts with `https://www.zeffy.com/embed/`.
5. In `site-details.yaml`, **section 14**, paste it into `zeffy_url`. Put the form's regular web address in `zeffy_page_url`, for anyone who has trouble with the form on our page. Commit.

Nothing changes on the website until you [turn Zeffy on](#turning-zeffy-on).

## Step 8. Let families and Posts pay the fee online (Zeffy)

This is a **separate** Zeffy page from the one for sponsors, because a fee isn't a donation.

1. In Zeffy, create an **event** campaign, for example "Gem Boys State delegate fee", with one ticket that costs the same as the delegate fee.
2. Add two required questions for **each ticket**: the **student's full name** and **Applicant ID**. That's how you'll know which student a payment is for. A Post buys one ticket per student, so it answers them once for each.
3. Leave the tax receipt option **off** for this ticket. Ask the treasurer if you're unsure.
4. Publish the page, and copy its web address.
5. In `site-details.yaml`, **section 14**, paste it into `zeffy_fee_url` and commit.

The fee page's address isn't on the Apply page. Families get it by email once they're approved. Posts see it on the For Legion Posts page and in the email about their students.

**When do families pay?** As the site is set up now, you approve the student first, and then the family gets the payment link by email. Nobody has to be refunded. To show the link as soon as a student applies, change `self_pay_when` in section 15 to `right_away`. You'd then need to refund any family whose student isn't selected.

### Turning Zeffy on

Do this once the treasurer says the bank account is connected.

1. Open both Zeffy pages yourself. Neither should say "this campaign is not ready to accept payments yet".
2. In `site-details.yaml`, **section 14**, check that `zeffy_url`, `zeffy_page_url`, and `zeffy_fee_url` are filled in. If one is missing, the website won't update, and the message says which.
3. Change `zeffy_live: false` to `zeffy_live: true` and commit. Wait about two minutes.
4. Check the results:
   - **Sponsor page:** the giving form shows.
   - **For Legion Posts page:** there's a **Pay online** button beside the check instructions.
   - **Emails:** approved families paying the fee themselves can be emailed (**Boys State → Email approved applicants**), and emails to Posts offer a check or online payment.

The script doesn't need to be changed or published again. It reads the new wording from the website.

**To turn it off again,** change it back to `false`. Everything goes back to checks only.

**Nobody is marked paid automatically.** Look in Zeffy for new payments, match each one by Applicant ID, then set **Fee** and **Status** in the Sheet by hand.

## Step 9. Connect the list of Posts

The list of American Legion Posts and schools lives in a separate Google Sheet, the outreach tracker. The script copies what it needs from there, and never writes anything to it.

1. In the tracker, click **Share**. Set General access to **Restricted**, because it has Post officers' phone numbers and email addresses. Add the Google account that owns the application Sheet as a **Viewer**.
2. Make sure the script in the application Sheet is the newest one ("After changing the script", below), and run **setup**. You should have a **Schools** tab.
3. In the application Sheet, click **Boys State → Update Posts from the tracker**. The first time, it asks for the tracker's web address. Paste it in and click OK. The address is saved privately in Script Properties. Don't put it on GitHub.

Run step 3 again whenever the tracker changes. It replaces the details on the **Posts** tab, but never the **Notes** column there. Posts marked "No" under **Use for referrals** are never suggested or emailed.

The script finds the tracker's columns by their titles, on the tabs **Legion Posts** and **Schools**, so don't rename those.

## Step 10. Check birth certificates

We look at each certificate once, then permanently delete it. Approved families upload a copy through a private Google Form. You open it from the **Birth Certificates** tab and choose **Good** or **Needs new copy**. The script then deletes the file for good, and only the result stays.

**Do every part signed in to the Google account that owns the application Sheet.** The Form has to belong to that same account, or the script can't delete the files.

**Keep the form's link and ID private.** Never put them in `site-details.yaml`, a script file, or anything else on GitHub. Anyone can read those.

**A. Secure the account**

1. Turn on 2-Step Verification.
2. Look at who can edit the application Sheet (**Share**). To delete files for good, the script needs permission to use this account's whole Google Drive, and anyone who can edit the Sheet can also change the script. Remove anyone who doesn't need to be there.

**B. Make the form**

1. At **forms.google.com**, create a form in **My Drive** (not a shared drive) named "Gem Boys State birth certificate". Say at the top: "Only for approved delegates. We check the certificate, then permanently delete it."
2. Add three **required** questions, with exactly these titles:
   - **Applicant ID** (short answer)
   - **Student's last name** (short answer)
   - **Birth certificate** (file upload: only **PDF** and **Image**, **1** file, up to **10 MB**)
3. Don't link the form to a responses Sheet. That would keep its own copy of every response.
4. In the form's **Settings**, turn off "Limit to 1 response", so a family can send a new copy.
5. Publish the form so that **anyone with the link** can respond.
6. Google saves the uploads in a Drive folder named after the form. If someone else will check certificates, share that folder with them as a **Viewer**. Leave **General access** on **Restricted**, and don't add editors to the form.

**C. Add the script**

1. In the Sheet, click **Extensions → Apps Script**.
2. If you pasted in `Code.gs` before December 29, 2026, replace it with the newest one from GitHub. You'll publish it in part E.
3. Beside **Files**, click **+ → Script** and name it `BirthCertificates`. Delete what's in it, and paste in **apps-script/BirthCertificates.gs** from GitHub. Save.
4. Beside **Services**, click **+**, choose **Google Drive API** (or **Drive API**), check that the version is **v3** and the name is **Drive**, and click **Add**.

**D. Save the form's ID and link**

1. In the script tab, click the **gear icon** (Project Settings).
2. Under **Script Properties**, click **Edit script properties**, then add these two and save. Leave anything already there alone.

   | Property | Value |
   |---|---|
   | `BC_FORM_ID` | the form's ID: the long code between `/d/` and `/edit` in the address bar while you're editing the form |
   | `BC_FORM_LINK` | the link families use, from the form's **Publish** or **Share** button. It starts with `https://forms.gle/` or `https://docs.google.com/forms/` |

**E. Turn it on**

1. Back in the code editor, open `BirthCertificates.gs`, choose **bcSetup** in the menu of function names, and click **Run**. Approve the permissions, as in step 3.
2. The Sheet now has a **Birth Certificates** tab that lists every approved student.
3. In the script, open `Code.gs` and run **setup**, which updates the Dashboard.
4. Click **Deploy → Manage deployments**, then the **pencil icon**. Under **Version**, choose **New version**, and click **Deploy**.
5. Click **Boys State → Check the website connection**. It should say the birth certificate form is set up.
6. Work through part 10 of `TESTING.md`. Use a blank image, never a real birth certificate.

From then on, approval emails include the link. Families who were emailed before you set this up didn't get it, so write to them yourself.

**Emailing parents the result** is off. To turn it on after testing, change `SEND_EMAILS: false` to `true` near the top of `BirthCertificates.gs` in the script tab, and save.

**Things to know**

- **Don't move or rename the columns on the Birth Certificates tab.** The script stops, and deletes nothing, until they're back in order.
- **Files left waiting:** you get an email after 3 days. After 14 days the file is deleted, and the row says "Expired, ask again".
- **"ID and name don't match":** the family mistyped something, or someone else used the form. Type your initials and choose **Needs new copy** to delete the file, then ask the family to upload it again.
- **"DELETE FAILED, try again":** the file is still in Drive. Choose your decision again. If it keeps failing, check that this account owns the form.
- **Google requires people to sign in to upload a file,** and many school accounts block it. If a family can't upload, look at the certificate in person or on a video call. Type a note such as "Seen in person" in **Note to parent**, and set **Result** to `Verified` by hand.

---

## After changing the script

You won't need this often. Changing a question, a deadline, or the wording of an email **doesn't** involve the script (see `README.md`, section 10). But if `Code.gs` or `BirthCertificates.gs` on GitHub changes, the copy in the Sheet has to be updated by hand:

1. In the Sheet, click **Extensions → Apps Script**. Replace everything in the file that changed with the new version (step 2 above), and save. In `BirthCertificates.gs`, set `SEND_EMAILS` back to `true` if you had turned it on.
2. Click **Deploy → Manage deployments**, then the **pencil icon** (Edit).
3. Under **Version**, choose **New version**, then click **Deploy**.
4. Run **setup** again (step 3), in case the new version adds columns or menu items.

Don't use "New deployment" for an update. It creates a different web address that the website doesn't know about.

## Moving to another Google account

You can start with one account and move to an official one later. How depends on the new account:

- **Another regular Gmail account:** hand over the Sheet itself.
  1. Share the Sheet with the new account as an Editor.
  2. Click **Share** again, open the menu beside the new account's name, and choose **Transfer ownership**.
  3. Accept from the new account. The request arrives by email.
- **A Google Workspace account** (one that ends in your own domain, like `name@gemboysstate.org`): make a copy instead. Google doesn't allow a transfer from a regular Gmail account to Workspace.
  1. If you've renamed any column titles, change them back first. The script may need them to recognize the columns in the copy.
  2. Share the Sheet with the new account, and open it while signed in to that account.
  3. Click **File → Make a copy**. The script is copied too.

**Either way, publish the script again from the new account.** A published script keeps running as the account that published it, and emails keep coming from that account, even after the Sheet changes hands.

1. Before you start moving, set `open: false` in `site-details.yaml`, so nobody applies in the middle of it.
2. Signed in to the new account, do steps 3, 4, and 5 above.
3. Send a test application (`TESTING.md`, part 1), then set `open: true` again.
4. Signed in to the old account, open the old script, click **Deploy → Manage deployments**, and archive the old deployment. If you made a copy, delete the old Sheet once you're sure everything is in the new one.
5. Set up birth certificate checks again. Check every certificate that's waiting first. Then, in the old script, click **Triggers** (the clock icon) and delete the three that start with `bc`. Signed in to the new account, do step 10 with a new form, because Script Properties and triggers don't move with a copy. For the same reason, do step 9 again too.
6. If the program's email address is changing too, update it in `site-details.yaml`: `email` in section 7, and `staff_email` in section 14.

## Deleting information after the session

The Privacy page promises that within one month after the session ends, you'll delete everything on the applications except delegates' contact information. For the 2027 session, if it ends June 25, that means by July 25.

1. Create a new, private Google Sheet, named for example "Gem Boys State 2027 contacts".
2. From the **Applications** tab, copy only the names, phone numbers, email addresses, and mailing addresses of the delegates who attended, and of their parents or guardians. Paste them with **Edit → Paste special → Values only**.
3. Delete the rows from **Applications** and **Match suggestions**, and any copies or downloads of the Sheet.
4. Birth certificates are deleted as you check them. Make sure none are left: the form's Drive folder, its **Responses** tab, and the Drive trash should be empty. Then delete the rows on the **Birth Certificates** tab, and shred any paper copies.
5. **Deleted rows can still be found under File → Version history.** To erase them for good, delete the whole Sheet, empty the Drive trash, and set up a new Sheet for next year (steps 1 to 5 at the top of this guide). Save anything you need from **Sponsorships** and **Posts** first.

## Starting a new year

1. Finish "Deleting information after the session" above. If you set up a new Sheet there, skip to step 3.
2. In the original, delete last year's rows from **Applications**, **Sponsorships**, **Match suggestions**, **Sponsor inquiries**, and **Birth Certificates**. Keep the Posts.
3. Change the year in `site-details.yaml` (`README.md`, section 3) and wait two minutes. Then click **Boys State → Set up or repair this Sheet**.

Applicant IDs start again at 0001 with the new year in them, like GBS28-0001.

## If something goes wrong

- **The form says it couldn't send the application:**
  - Open the web app address in a private window, as in step 4. You should see `Gem Boys State forms`.
  - If you don't, click **Deploy → Manage deployments** and check that **Who has access** is **Anyone**.
  - If you do, check that `apps_script_url` in `site-details.yaml` is exactly that address.
- **"The website and this script don't match":** paste in the newest `Code.gs` ([After changing the script](#after-changing-the-script)).
- **Nobody is getting emails:**
  - Check the spam folder.
  - Click **Boys State → Check the website connection**. It shows how many more people the account can email today.
  - In the script tab, click **Executions** (left side) to see any errors.
- **"Authorization is required":** run **setup** from the script tab and allow every permission.
- **A tab or column was deleted or renamed:** click **Boys State → Set up or repair this Sheet**. It puts back what's missing and never deletes rows. It does reset the Dashboard, the dropdowns, and the status colors.
