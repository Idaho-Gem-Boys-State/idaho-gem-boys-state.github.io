# Testing the online application

**Part 1 is the most important:** it follows one application from start to finish. Do the other parts too before you open the application for real, and again after any big change. When you're done, [delete the test applications](#deleting-test-applications).

If something doesn't match, write down what you saw and when. Then open the script (**Extensions → Apps Script** in the Sheet) and click **Executions** on the left to look for an error.

## Before you start

- Finish steps 1 to 5 of `SETUP.md`.
- Choose two email addresses you can check, one for the "student" and one for the "parent". With Gmail, you can invent extra ones by adding a plus sign and a word: `yourname+student@gmail.com` and `yourname+parent@gmail.com` both arrive in your own inbox.
- **Use a new pair of addresses for every few tests.** To stop spam, the form accepts only 3 applications an hour from the same student or parent address.
- Open the application: in `site-details.yaml`, section 15, set `open: true`, commit, and wait two minutes. While it's open, anyone who finds the page can apply. If a real application comes in, keep it.

---

## Part 1. One application, start to finish

**Send it**

1. On your phone, go to gemboysstate.org and tap **Apply**.
2. Fill in the form with the name "Test Student" and your test email addresses. Leave **"I'd like help paying"** chosen. In the last part, sign with the name you gave for the parent.
3. Tap **Submit application**.

**Check the website**

- [ ] The page says **Application received** and shows an Applicant ID like `GBS27-0001`.
- [ ] It lists what happens next, including the interview with a Post.

**Check the emails** (look in spam too)

- [ ] The student gets "We received your Gem Boys State application".
- [ ] The parent gets a separate email, "Did you give Test permission to apply to Gem Boys State?"
- [ ] If you click Reply on either one, the reply is addressed to the program's contact email (section 7).
- [ ] The alert address (`staff_email` in section 14) gets "New application GBS27-0001: Test Student".

**Check the Sheet**

- [ ] The **Applications** tab has a new row. Status is **New**, Fee is **Pending**, and Paying is **Wants help**.
- [ ] Every answer is in its own column, and you can read the long ones in full.
- [ ] Click the row, then **Boys State → Read applications**. A window shows the whole application.

## Part 2. The form catches mistakes

- [ ] **Empty form:** tap **Submit application** without answering anything. A red box lists the questions that still need an answer, and tapping one takes you to it.
- [ ] **Wrong answers:** enter `nope` as the email, `12345` as the phone number, `837` as the ZIP code, and `5` as the GPA. Each one gets its own message when you submit.
- [ ] **Questions that come and go:**
  - Choosing **Other** for the graduating class asks what year you'll graduate.
  - Choosing a state other than Idaho removes the county question.
  - Choosing **"My family will pay the fee"** removes the preferred Post question, the checkbox about an interview, and the parent's checkbox about the Post.
- [ ] **Word counter:** it counts as you type in a short answer.

## Part 3. Nobody loses their answers

- [ ] **Coming back later:** answer a few questions, close the page, and open it again. It says "Welcome back", and your answers are there.
- [ ] **Losing the connection:** fill in the whole form, turn on airplane mode, and tap **Submit application**. It says "We couldn't send your application", nothing is erased, and there's a **Copy my answers** button. Turn airplane mode off and submit again. It goes through, and the Sheet has **one** new row, not two.
- [ ] **Starting over:** answer a question, then tap **Clear my answers** near the Submit button. The form is empty again.

## Part 4. A family that pays the fee

- [ ] Send another application with the name "Test Family", and choose **"My family will pay the fee"**. The steps that come next mention paying online and no interview.
- [ ] In the Sheet, Paying is **Family pays**.

## Part 5. Approving applicants

1. In the Sheet, set the Status of "Test Student" and "Test Family" to **Approved**.
2. Click **Boys State → Email approved applicants**.

- [ ] The box lists both students and what each one will be told. Until Zeffy is turned on (`SETUP.md`, "Turning Zeffy on"), "Test Family" is under "Can't be emailed yet".
- [ ] Click **Yes**. "Test Student" gets an email about the interview, with the parent copied, and today's date appears in the **Approval email** column.
- [ ] Once Zeffy is turned on, "Test Family" gets an email with a link to pay, and emails to Posts offer a check or online payment.
- [ ] Choose the menu item again. It doesn't email anyone twice.

## Part 6. Flags

- [ ] Send an application with the **same student email** as "Test Student". Choose **Other** for the graduating class and **Not sure** about the full week, and sign the parent's part with a different name. The **Flags** column lists all four.

## Part 7. The deadline

- [ ] In `site-details.yaml`, section 3, set `application_deadline` to yesterday's date and wait two minutes. The Apply page says the application is closed because the deadline has passed.
- [ ] Change it back.

## Part 8. Sponsors

- [ ] **A message from a sponsor:** on the Sponsor page, fill in **Become a program sponsor** and send it. It appears on the **Sponsor inquiries** tab, and the alert address gets an email.
- [ ] **Sold out:** in section 16, set `sold_out: true` for one level. Two minutes later, it says "Sold out" on the Sponsor page and isn't a choice in the form. Change it back.
- [ ] **Matching:** you need two applicants who want help paying. Set both to Status **Approved** and Fee **Needs sponsor**. Give one the school "Boise High School" and the county Ada, and the other the county Twin Falls. Then add these rows to the **Sponsorships** tab:

  | Sponsor name | Amount | Designation type | County or high school |
  |---|---|---|---|
  | Test county sponsor | 1000 | County | Ada |
  | Test school sponsor | 500 | High school | Boise High |
  | Test anywhere sponsor | 500 | Anywhere | |

  1. Click **Boys State → Suggest sponsor matches**. The Boise High student is paired with the school sponsor, and the Twin Falls student with the anywhere sponsor.
  2. On the **Match suggestions** tab, select both rows and click **Boys State → Assign selected match**, then **Yes**. On Applications, Fee changes to **Paid by sponsor** and the sponsor's name appears. On Sponsorships, the student's name appears.

- [ ] **Online giving** (after `SETUP.md`, "Turning Zeffy on"): the giving form shows on the Sponsor page, For Legion Posts has a **Pay online** button, and the fee page asks for a student's full name and Applicant ID. If Zeffy has no test mode, make a small real payment and refund it.

## Part 9. Posts

Do this after `SETUP.md`, step 9. **Never send a test email to a real Post.** You need a test applicant who wants help with the fee, with Status **Approved** and a date in **Approval email**.

- [ ] **Update:** click **Boys State → Update Posts from the tracker**. The Posts and Schools tabs fill in, and a message says how many were copied.
- [ ] **Suggest:** give the test applicant the school "Meridian High School", clear their **Preferred Post** and **Assigned Post**, and click **Boys State → Suggest Posts**. Assigned Post becomes 113.
- [ ] **A tie:** change the school to "Borah High School", clear Assigned Post, and suggest again. It stays blank, with a note listing two Boise Posts.
- [ ] **The email:** on the **Posts** tab, add a made-up Post at the bottom: number 9999, any town, and your own email address. Set the test applicant's Assigned Post to 9999. Click **Boys State → Email Posts about their students**. **Check that the list shows only Post 9999,** then click Yes. The email has contact details only, Status becomes "Sent to Post", and **Post emailed** has today's date.
- [ ] **Only once:** click it again. There's nobody to email.

Delete Post 9999 afterward.

## Part 10. Birth certificates

Do this after `SETUP.md`, step 10. **Never use a real birth certificate.** Use a blank image. Sign in to the Google account that owns the Sheet to check results, and use a different Google account to upload.

**Get ready:** you need a test applicant whose Status is **Approved**. In the script tab, run **bcDaily** to add them to the **Birth Certificates** tab now instead of tomorrow morning.

- [ ] **The email:** clear the test applicant's **Approval email** cell and click **Boys State → Email approved applicants**. The email has the form link and the Applicant ID, and says the certificate is permanently deleted after we check it.
- [ ] **A wrong last name:** upload the blank image with the right Applicant ID and the wrong last name. A new row says "ID and name don't match", and the student's own row doesn't change. Type your initials and choose **Good**: it's refused. Choose **Needs new copy**: the file is deleted.
- [ ] **A good upload:** upload the blank image with the right ID and last name. The student's row says "Ready to check" and has a link that opens the file. The form's **Responses** tab is empty.
- [ ] **No initials:** choose **Good** without typing initials. The choice disappears, a message says to type them, and the file is still there.
- [ ] **Needs new copy:** type your initials and choose **Needs new copy**. The link disappears, and **File deleted** has today's date.
- [ ] **A new copy:** upload again. The row says "Ready to check", and your old initials are gone. Type them and choose **Good**. The row says "Verified".
- [ ] **A second upload after Verified:** upload once more. The row still says "Verified", no link appears, and the new file isn't in Drive.
- [ ] **Really gone:** open the form's folder in Drive, then the **Trash**. None of the test files are in either one.
- [ ] **Set up or repair:** click **Boys State → Set up or repair this Sheet**. The Birth Certificates tab hasn't changed.
- [ ] **Dashboard:** set the test applicant's Status to **Confirmed**. "Confirmed, birth certificate not verified" doesn't count them. Clear their **Result** on the Birth Certificates tab, and it goes up by one.

---

## Deleting test applications

1. In the Sheet, right-click the number at the left edge of each test row and choose **Delete row**. Do this on every tab you used: **Applications**, **Sponsorships**, **Match suggestions**, **Sponsor inquiries**, **Posts**, and **Birth Certificates**.
2. Delete the test emails from the inboxes you used.
3. Refund any real payment you made in Zeffy.
4. **Start Applicant IDs at 0001 again.** The script remembers the last number it used, so that no two students ever share an ID. To reset it, click **Extensions → Apps Script**, then the **gear icon** (Project Settings). Under **Script Properties**, click **Edit script properties**, remove `last_id_GBS27-`, and save. **Only do this before real applications come in.**
5. Set `open` in section 15 to however it should be right now.
