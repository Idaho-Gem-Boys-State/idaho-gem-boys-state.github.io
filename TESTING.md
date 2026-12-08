# Test checklist: application and sponsor forms

Work through this after `SETUP.md`, and again after any big change. Use two email addresses you can check, one for the "student" and one for the "parent". Delete the test rows at the end (part H).

Tick each box as you go. If something doesn't match, note what you saw and when, and check **Executions** in the Apps Script editor for an error.

---

## A. Before the forms are connected

- [ ] **Apply page** (https://gemboysstate.org/apply/): with `open: false`, it shows "The application is closed right now" and a list of the questions.
- [ ] **Menu:** the gold button at the top says **How to Attend**.
- [ ] **Sponsor page** (https://gemboysstate.org/sponsor/) shows:
  - [ ] the three ways to give for **Sponsor a delegate** (county, high school, wherever it's needed most)
  - [ ] the three program sponsor levels with their prices
  - [ ] "Online giving is coming soon" (until `zeffy_url` is filled in)
- [ ] **Sold out:** set `sold_out: true` for one level in `site-details.yaml`, section 16. After about two minutes, that card says **Sold out**, and the level is gone from the inquiry form's "Level of interest" list. Set it back to `false`.

## B. The Sheet after setup

- [ ] The Sheet has six tabs: **Dashboard, Applications, Sponsorships, Match suggestions, Sponsor inquiries, Posts**.
- [ ] Reloading the Sheet shows the **Boys State** menu.
- [ ] **Boys State → Check the website connection** says "Connected to https://gemboysstate.org".
- [ ] On **Applications**:
  - [ ] the column titles are dark blue
  - [ ] clicking a cell under **Status** shows a dropdown with: Applied, Accepted, Referred to post, Post interview complete, Funded, Confirmed, Waitlisted, Declined, Withdrawn
  - [ ] **Funding source** offers Post, Sponsor, and Pending
- [ ] **Dashboard** shows zeros everywhere.

## C. The application (test on a phone and on a computer)

1. Temporarily set `open: true` in `site-details.yaml` (section 15) and wait about two minutes. The menu button now says **Apply**.

- [ ] **Empty form:** click **Submit application** without filling anything in. A red box lists every required question, and each one is marked in red.
- [ ] **Bad answers:** enter `nope` as the email, `12345` as the phone, and `837` as the ZIP. Each gets its own message.
- [ ] **A complete application:**
  - [ ] Fill everything in correctly, using your two test email addresses. After clicking Submit, the page says "Application received" and shows an **Applicant ID** like `GBS27-0001`.
  - [ ] A new row is on **Applications**, with Status **Applied** and Funding source **Pending**.
  - [ ] The "student" address gets the confirmation email, and the "parent" address is copied. Check spam folders too.
  - [ ] Replying to the email goes to the `staff_email` address.
- [ ] **A second application** (with a different student email) gets the next ID, `GBS27-0002`.
- [ ] **Keyboard only** (on a computer): you can fill in the whole form using only **Tab**, **Space** (to tick boxes), and **Enter**. You can always see which question is selected.
- [ ] **Closing:** set `open: false` again. The Apply page goes back to the closed message, and the menu button says **How to Attend**.

## D. The program sponsor inquiry

- [ ] On the Sponsor page, fill in **Become a program sponsor** and send it. It says "Thank you, (name)!"
- [ ] A new row is on **Sponsor inquiries**, with Status **New**.
- [ ] The `staff_email` address gets an alert listing the answers, and replying to it goes to the sponsor's email.

## E. Online giving (after Zeffy is set up)

- [ ] The Sponsor page shows the Zeffy form, on a phone too. The "open the giving form on its own page" link works.
- [ ] Make a test gift that chooses **Sponsor a delegate** and **A specific county**. If Zeffy offers a test mode, use it. Otherwise make a small real gift that you can refund in Zeffy.
- [ ] Zeffy emails a receipt, and Zeffy's export includes the answers to the designation questions.
- [ ] Copy the gift onto the **Sponsorships** tab as described in `SETUP.md`, step 7.

## F. Matching sponsors to applicants

Use the test applicants from part C, and add test sponsorships.

1. On **Applications**, give both test applicants Status **Post interview complete** and Funding source **Pending**. Give one the high school "Boise High School" and county **Ada**, and the other county **Twin Falls**.
2. On **Sponsorships**, add three rows, filling in only these columns:

   | Sponsor name | Amount | Designation type | County or high school |
   |---|---|---|---|
   | Test county sponsor | 1000 | A specific county | Ada |
   | Test school sponsor | 500 | A specific high school | Boise High |
   | Test anywhere sponsor | 500 | Wherever it's needed most | |

- [ ] **Suggest sponsor matches:** run **Boys State → Suggest sponsor matches**.
  - [ ] **Sponsorships** fills in Sponsorship IDs (`SP27-001` and so on), Number of delegates (2, 1, 1), designation types (County, High school, Anywhere), and Status **Unassigned**.
  - [ ] **Match suggestions** pairs the Boise High applicant with the **school** sponsor ("Same high school") and the Twin Falls applicant with the **anywhere** sponsor ("Wherever needed most").
  - [ ] Nothing changed on Applications yet.
- [ ] **Assign selected match:** select both suggestion rows, run **Boys State → Assign selected match**, and click **Yes**.
  - [ ] Both applicants now show Status **Funded**, Funding source **Sponsor**, and a Sponsorship ID.
  - [ ] Both sponsorships show the Applicant ID and Status **Assigned**.
  - [ ] The Result column says "Assigned".
- [ ] **Multi-delegate sponsorship:** change the Boise High applicant's school to something else. Set both applicants back to Status **Post interview complete** and Funding source **Pending**, with a blank Sponsorship ID. Run Suggest again. The $1,000 county sponsor ("2 delegates") is offered to the Ada applicant. After assigning it, that sponsorship stays **Unassigned** with one Applicant ID listed, because it still has one delegate left.
- [ ] **Dashboard:** the numbers match what you see on the tabs.

## G. Post suggestions

1. On **Posts**, add three test Posts: two in **Ada** County and one in **Twin Falls** County.
2. Clear the **Assigned post** of your test applicants. Give the Ada applicant a **Preferred post** of one of the Ada Post numbers.

- [ ] Run **Boys State → Suggest post by county**.
  - [ ] The Ada applicant gets their preferred Post.
  - [ ] The Twin Falls applicant gets the only Twin Falls Post.
- [ ] Blank the Ada applicant's preferred Post and Assigned post, then run it again. The cell stays empty, with a note listing both Ada Posts.

## H. Clean up

- [ ] Delete all the test rows on **Applications**, **Sponsorships**, **Match suggestions**, **Sponsor inquiries**, and **Posts** (select the rows, right-click, **Delete rows**). Once the test rows are gone, Applicant IDs start again at 0001.
- [ ] Refund any real test gift in Zeffy.
- [ ] Set `open` in section 15 to however it should be right now.
