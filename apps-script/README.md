# The script behind the website forms

`Code.gs` runs inside the program's Google Sheet, not on the website. It:
- checks each application and sponsor message, and saves it as a row,
- sends the confirmation, approval, and staff emails,
- builds the Sheet's tabs, and
- adds the **Boys State** menu.

**To install it:** follow `SETUP.md` in the main folder. It's one file, pasted in once.

**If you change it here,** the Sheet keeps using its own older copy until you paste in the new one and publish it. See "After changing the script" in `SETUP.md`.

**The questions aren't in this file.** They're in `site-details.yaml`, and the script reads them from https://gemboysstate.org/forms/config.json.

**Developers:** see "The forms" in `docs/FOR-DEVELOPERS.md`. `npm test` runs this file on your computer, with stand-ins for Google's services.
