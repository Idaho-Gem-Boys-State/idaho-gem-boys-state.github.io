# The scripts behind the website forms

`Code.gs` runs inside the program's Google Sheet, not on the website. It:
- checks each application and sponsor message, and saves it as a row,
- sends the confirmation, approval, and staff emails,
- builds the Sheet's tabs,
- copies the list of Posts from the outreach tracker, suggests a Post for each approved student, and emails Posts about them, and
- adds the **Boys State** menu.

`BirthCertificates.gs` runs beside it. It lists approved students on a **Birth Certificates** tab, shows you each uploaded file, and permanently deletes the file once you've checked it. The form's link and ID are private, so they're saved in Script Properties and never on GitHub.

`appsscript.json` records the project's settings, including the Drive service that `BirthCertificates.gs` needs. You don't have to paste it in: `SETUP.md` turns on the same settings by hand.

**To install them:** follow `SETUP.md` in the main folder (steps 2 and 10).

**If you change them here,** the Sheet keeps using its own older copy until you paste in the new one and publish it. See "After changing the script" in `SETUP.md`.

**The questions aren't in these files.** They're in `site-details.yaml`, and `Code.gs` reads them from https://gemboysstate.org/forms/config.json.

**Developers:** see "The forms" in `docs/FOR-DEVELOPERS.md`. `npm test` runs both files on your computer, with stand-ins for Google's services.
