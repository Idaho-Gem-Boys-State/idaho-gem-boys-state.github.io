# Deploying the website

The site is hosted for free on **GitHub Pages**. GitHub rebuilds and republishes it automatically every time a change is saved to the `main` branch, using the workflow in `.github/workflows/deploy.yml`.

There's no server, database, or paid service. The only cost is the domain name, about $10–20 per year.

---

## Where things are

| | |
|---|---|
| Live site | https://gemboysstate.org |
| Domain | `gemboysstate.org`, registered with **Cloudflare** in December 2026. Renews each December. DNS is managed in Cloudflare too. |
| GitHub organization | https://github.com/Idaho-Gem-Boys-State (owner: `dmfenter`) |
| Repository | https://github.com/Idaho-Gem-Boys-State/idaho-gem-boys-state.github.io |
| Old address | https://idaho-gem-boys-state.github.io forwards automatically to the domain |
| Forms (Apply, sponsor inquiry) | A Google Apps Script inside the program's Google Sheet. It's set up and updated by hand, separately from GitHub: see `SETUP.md`. *(Write down which Google account owns the Sheet somewhere private, not here. This page is public.)* |
| Online payments | Zeffy (free for nonprofits): a giving form on the Sponsor page, and a separate page for families paying the fee. See `SETUP.md`, steps 7 and 8. |

The repository is named `idaho-gem-boys-state.github.io` on purpose. A repository named `<organization>.github.io` is published at the root of `https://<organization>.github.io`, with no extra folder in the address.

## 1. Put the project on GitHub (one time; already done)

1. In the organization, create a **Public** repository named `idaho-gem-boys-state.github.io` (GitHub Pages is free for public repositories). Don't add a README, .gitignore, or license; the project has its own.
2. Push the project from this folder:
   ```bash
   git remote add origin https://github.com/Idaho-Gem-Boys-State/idaho-gem-boys-state.github.io.git
   git push -u origin main
   ```
   GitHub Desktop also works: *File → Add local repository*, then *Publish*.

The `.gitignore` file keeps `node_modules/` and `_site/` out of GitHub.

## 2. Turn on GitHub Pages (one time; already done)

1. In the repository, open **Settings → Pages**.
2. Under **Build and deployment → Source**, choose **GitHub Actions**.
3. Open the **Actions** tab. If the "Publish website" workflow hasn't run yet, or failed because Pages wasn't on yet, open it and click **Re-run all jobs** (or **Run workflow**).
4. When it shows a green check mark, the site is live.

From then on, every saved change publishes itself in about two minutes.

## 3. The domain, gemboysstate.org (set up December 2026)

This is how the domain is connected. You only need this section if something stops working or the site moves.

**In Cloudflare** (**gemboysstate.org → DNS → Records**):

| Type | Name | Content / Target | Proxy status |
|---|---|---|---|
| `A` | `@` | `185.199.108.153` | DNS only |
| `A` | `@` | `185.199.109.153` | DNS only |
| `A` | `@` | `185.199.110.153` | DNS only |
| `A` | `@` | `185.199.111.153` | DNS only |
| `AAAA` | `@` | `2606:50c0:8000::153` | DNS only |
| `AAAA` | `@` | `2606:50c0:8001::153` | DNS only |
| `AAAA` | `@` | `2606:50c0:8002::153` | DNS only |
| `AAAA` | `@` | `2606:50c0:8003::153` | DNS only |
| `CNAME` | `www` | `idaho-gem-boys-state.github.io` | DNS only |
| `TXT` | `_github-pages-challenge-Idaho-Gem-Boys-State` | the code from GitHub | (none) |

- **Proxy status must stay "DNS only" (grey cloud).** If it's switched to the orange cloud, GitHub can't renew the site's security certificate and the site eventually shows a security warning.
- **Don't delete the TXT record.** It proves to GitHub that the organization owns the domain, so nobody else can attach it to their own site.
- The GitHub addresses above come from GitHub's guide "Managing a custom domain for your GitHub Pages site." Check it if they ever change.

**In GitHub:**
- The domain is verified under **Idaho-Gem-Boys-State → Settings → Pages → Verified domains**.
- The site uses it under **repository → Settings → Pages → Custom domain** (`gemboysstate.org`), with **Enforce HTTPS** ticked. GitHub gets and renews the security certificate automatically.

**In the site:** `website_address: "https://gemboysstate.org"` in `site-details.yaml`. It powers link previews and the sitemap.

**If the domain ever changes:** add the new domain's records, update the GitHub custom domain, then update `website_address`. In that order, so nobody lands on a broken address in between.

## 4. Visitor counts (optional)

The site supports **Cloudflare Web Analytics**. It's free, uses no cookies, and collects no personal information, which matters because most visitors are minors.

1. Create a free account at cloudflare.com.
2. Go to **Analytics & Logs → Web Analytics → Add a site**, enter the site's hostname, and choose the manual (JavaScript snippet) setup.
3. Cloudflare shows a snippet containing `"token": "…"`. Copy only the token value.
4. Paste it into `site-details.yaml` as `analytics_token: "the-token"`.

To turn visitor counting off, set `analytics_token: ""`.

## 5. Long-term ownership

The project already lives in its own free GitHub organization (`Idaho-Gem-Boys-State`) rather than a personal account, so it can outlive any one volunteer:

1. Add at least **two adults** from the Department of Idaho as organization **Owners**: **Organization → People → Invite member → Role: Owner**.
2. Add volunteers who update the site as members with **Write** access to the repository.
3. Make sure at least two trusted people can sign in to the **Cloudflare account** that holds the domain (**Manage Account → Members**), and that **auto-renew** stays on. If the domain lapses, the website goes dark.

Never rename the organization or the repository. The web address is built from those names, so renaming them would break it.

## 6. Launch checklist

Before telling anyone the site is official:

- [ ] Department of Idaho approval of the site and its use of Legion branding
- [ ] `prototype: false` (no banner) and `hide_from_search: false` (allows search engines) in `site-details.yaml`
- [x] `website_address` set to the final domain (`https://gemboysstate.org`)
- [ ] Every item in `docs/TODO.md` resolved or deliberately left out
- [x] Placeholder phone number replaced or removed
- [ ] The Sheet and Zeffy are connected (`SETUP.md`) and `TESTING.md` is done
- [ ] At least two people can sign in to the Google account that owns the Sheet
- [ ] Mailing address for sponsor checks filled in
- [ ] Test on a phone: home page, How to Attend, the Find a Post button, the menu
- [ ] Share the link in a text message to check the preview image and title
