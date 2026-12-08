# Apps Script for the website forms

These files run inside the Gem Boys State Google Sheet, not on the website. They:
- save the **Apply** and **Sponsor** page forms to the Sheet,
- send the confirmation and staff emails, and
- add the **Boys State** menu (sponsor matching, Post suggestions).

| File | What it does |
|---|---|
| `Code.gs` | Receives the forms, checks the answers, saves rows, and sends emails. |
| `Sheet.gs` | `setup()` builds the tabs, dropdowns, colors, and Dashboard. Also has helpers for reading and writing rows. |
| `Matching.gs` | The Boys State menu: suggest and assign sponsor matches, suggest Posts by county, check the website connection. |
| `appsscript.json` | Project settings: Boise time zone and the web app options. |

**To install or update them, follow `SETUP.md`** in the main folder. After changing any code here, paste it into the Apps Script editor and redeploy it as a **new version** (SETUP.md, "Changing things later"). Otherwise the website keeps using the old code.

The form questions aren't in these files. They come from `site-details.yaml` through https://gemboysstate.org/forms/config.json.

**Developers:** `npm test` runs these files on your computer with stand-ins for Google's services. `npm run mock-forms` starts a pretend web app for trying the forms locally (see `docs/FOR-DEVELOPERS.md`).
