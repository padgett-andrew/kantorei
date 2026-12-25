# Kantorei Contingency, Continuity & Migration Plan

This document is Kantorei's **bus-factor and departure continuity playbook**. It ensures the choir's public website (`kantoreimn.org`) and Singer Portal never depend on a single volunteer engineer—whether a future board chooses to keep the site running as-is, hand the repository to another technical choir member, or migrate completely to no-code software like **Squarespace**.

> **Important for Choir Board Members:** Keep a copy of this guide, along with the latest output from `npm run export:migration-kit`, inside Kantorei's Google Shared Drive under **`Website & Tech Handover/`**.

---

## 1. Plain-English Board Continuity Guide

If the current web volunteer steps away from Kantorei, **nothing breaks immediately and nothing needs to be migrated in a hurry.**

Because Kantorei's content, roster, music library, schedule, ticketing, and donations already live in **Google Workspace**, **Ticket Tailor**, **Little Green Light (LGL)**, and **Mailchimp / MailerLite**, the board has three calm, staged options:

### The 3-Tier Continuity Ladder

| Tier | Approach | Ongoing Cost | Engineering Required | When to Choose This |
| :--- | :--- | :--- | :--- | :--- |
| **Tier 1: Autopilot Buffer** | Keep the live site running untouched; board continues editing Google Sheets, Drive, Calendar, Ticket Tailor, and LGL as usual. | **\$0/mo** | None (passive) | **Always start here.** Buys 6–24+ months of calm runway so the board never has to migrate mid-season. |
| **Tier 2: Technical Successor** | Hand the GitHub repo and Kantorei-owned cloud accounts to another technical choir member (or occasional freelance contractor). | **\$0/mo** *(or ad-hoc hourly contractor)* | Moderate (Astro/TypeScript + AI coding tools) | Choose if a software engineer or IT-savvy singer in the choir volunteers to maintain it. |
| **Tier 3A: Squarespace + Free Google Hub** | Rebuild the 6 public pages on **Squarespace**; replace the Singer Portal with a password-protected link hub pointing to Kantorei's existing Google Drive, Calendar, Forms, and Group. | **~\$16–\$23/mo** *(~\$200–\$275/yr)* | **Zero** | Best low-cost, zero-engineering permanent fallback. |
| **Tier 3B: Squarespace + Choir SaaS** | Rebuild the 6 public pages on **Squarespace**; move the Singer Portal to purpose-built choir software (**Chorus Connection** or **Choir Genius**). | **~\$60–\$100/mo** *(~\$700–\$1,200/yr)* | **Zero** | Best turnkey experience if the choir wants dedicated vendor support for attendance, rehearsal tracks, and riser charts. |

### What Can Slowly Stop Working in Tier 1 (Autopilot)
Without an engineer, the Cloudflare Worker itself will typically keep running for 1–3+ years. Only two things need occasional attention:
1. **Instagram feed token:** If configured with a 60-day Instagram Login token instead of a non-expiring Meta System User token, the live Instagram grid gracefully falls back to manually listed post links in the `Config` sheet (`Instagram_Posts`)—the site will not crash.
2. **External API or credential changes:** The daily automated health monitor (`.github/workflows/health-check.yml`) checks `/api/health` and alerts if Google, Resend, Ticket Tailor, or newsletter credentials fail.

---

## 2. Public Website Migration Blueprint (Squarespace)

Because Squarespace, Wix, and Webflow each use proprietary visual block editors, **no platform offers a 1-click import from a custom Astro/React site**. Fortunately, Kantorei's public site is only **6 pages**, and every dynamic integration is already an embeddable third-party tool. Rebuilding cleanly in Squarespace takes roughly **3–5 hours** (or ~\$500–\$1,500 one-time if hired out to a Squarespace Expert).

> **Alternative worth knowing:** **Framer** (~\$15–\$20/mo) offers an official **Google Sheets CMS plugin** that syncs directly with Google Sheets tabs (`Concerts`, `Board`, `Leadership`, `Media`). Its editor is closer to Figma than Squarespace, so prefer **Squarespace** for purely non-technical board editors and consider **Framer** only if a design-savvy volunteer wants to keep Sheets-driven updates.

### A. Brand Identity Card (100% Native in Squarespace)
Set these in **Squarespace → Site Styles** before adding content:

| Token | Value | Usage |
| :--- | :--- | :--- |
| **Primary Navy** | `#0d1826` *(secondary `#142438`, `#1f3652`)* | Dark headers, hero bands, primary buttons |
| **Burnished Copper** | `#b16437` *(dark `#955029`, light `#cb7b4b`)* | Accents, highlights, links, CTAs |
| **Warm Ivory** | `#FAF7F2` *(alt `#F5EFE8`)* | Light page background, subtle section tint |
| **Body Ink** | `#18181b` | Standard body text on light backgrounds |
| **Display / Heading Font** | **Cormorant Garamond** *(Google Font, native in Squarespace)* | `H1`, `H2`, `H3`, editorial quotes |
| **Body / UI Font** | **Inter** *(Google Font, native in Squarespace)* | Body text, buttons, navigation |

**Logos & Photos:** Copy all files from `public/images/` (included automatically in the `assets/` folder generated by `npm run export:migration-kit`):
- Logos: `kantorei-logo-light.webp` (for dark navy headers), `kantorei-logo-transparent.webp` / `kantorei-logo-transparent.png` (for ivory backgrounds and PWA), `favicon.svg`
- Leadership portraits: `leadership/adam-reinwald.webp`, `leadership/axel-theimer.webp`, `leadership/tony-rangel.webp`
- Concert & hero artwork: `advent-lantern.jpg`, `advent-with-kantorei.webp`, plus any artwork URLs in the `Concerts` sheet tab

### B. Page-by-Page Map & URL Preservation (Critical for SEO)
Keep these **exact URL slugs** in Squarespace so existing links, concert flyers, and Google search rankings stay intact:

| URL Slug | Page Title | Source Content & Embeds |
| :--- | :--- | :--- |
| `/` | Home | `Config` (`Hero_Tagline`, `Hero_Subtitle`, `Mission_Statement`, spotlight copy) + featured upcoming concert from `Concerts` + newsletter signup block |
| `/concerts` | Concerts & Tickets | Active concerts from `Concerts` tab + **Ticket Tailor** Box Office & Flex Season Pass embed codes (`Season_Pass_TT_Widget_URL` / event series URLs) |
| `/auditions` | Auditions | `Config` (`Auditions_Blurb`, `Auditions_Timing_Note`, `Auditions_Rehearsal_Cadence`, `Auditions_Process_Note`) + native Squarespace Form (sending email to Artistic Director / Managing Director) or embedded Google Form |
| `/support` | Support Kantorei | `Config` (`Support_*`, `Tax_Exempt_Disclaimer`) + `Giving_Tiers` tab + **Little Green Light (LGL)** donation form embed (`PUBLIC_LGL_FORM_URL` / `Config.LGL_Form_URL`) |
| `/about` | About Us | `Config` (`About_Header_Title`, `About_History_P1`, `About_History_P2`, `Vision_Statement`) + `Leadership` bios & photos + `Board` roster |
| `/media` | Media & Recordings | Native YouTube video blocks from `Media` tab & Kantorei's YouTube channel + optional Instagram link/block |
| `/singers` *(optional)* | Singer Hub | Password-protected page linking to the Tier 3A Google Workspace Hub or Tier 3B Chorus Connection login (add a redirect from `/login` and `/portal` → `/singers` if desired) |

**SEO Disambiguation Note (`kantoreimn.org` vs. `kantorei.org`):**
There is an unrelated choir named Kantorei in Denver, Colorado (`kantorei.org`). In Squarespace **SEO Appearance** settings, always include **"Minnesota"** or **"Twin Cities"** in the site title and meta description (e.g., `Kantorei — Twin Cities Chamber Choir | Minneapolis & Saint Paul, MN`) and retain "Founded 1988 by Dr. Axel Theimer" in the footer/About description.

### C. Cloudflare DNS Cutover Checklist (Zero Email Downtime)
Keep **Cloudflare (Free Plan)** as Kantorei's DNS host even after moving the website to Squarespace—do **not** blindly transfer DNS nameservers away from Cloudflare unless you recreate every email record first.

1. Build and preview the complete Squarespace site on its temporary `*.squarespace.com` URL while the live Cloudflare Worker stays online.
2. In Squarespace, go to **Settings → Domains → Use a Domain I Own** and enter `kantoreimn.org` (choose **"Connect Domain"**, not transfer). Copy the verification `CNAME` and `A` records Squarespace provides.
3. In the **Cloudflare Dashboard (`kantoreimn.org`)**:
   - Open **Workers & Pages → `kantorei-web` → Settings → Domains & Routes** and remove the `kantoreimn.org` and `www.kantoreimn.org` Worker custom domains.
   - Open **DNS → Records** and add the Squarespace verification `CNAME` and `A`/`CNAME` records (set Proxy Status to **DNS Only / grey cloud** so Squarespace can issue its SSL certificate cleanly).
   - **DO NOT DELETE OR MODIFY:**
     - Any **`MX`**, **`TXT` (`SPF`, `DKIM`, `DMARC`)** records for Google Workspace email or Resend.
     - The **301 Redirect Rule** on `kantorei.net` forwarding `kantorei.net/*` → `https://kantoreimn.org/*`.
4. Verify `https://kantoreimn.org`, `https://www.kantoreimn.org`, and `https://kantorei.net` all load Squarespace over HTTPS, then test sending/receiving email on `@kantorei.net` / `@kantoreimn.org`.

---

## 3. Singer Portal Continuity Blueprint

Squarespace does **not** natively replace interactive choir workflows (riser charts, ForScore streaming, section-leader absence routing, snack sign-ups). Choose one of two paths:

### Option 3A: Free Google Workspace Hub (\$0/mo extra)
Create either a **password-protected `/singers` page on Squarespace** or a **private Google Site** restricted to `singers@kantorei.net`, with clear buttons linking directly to the tools Kantorei already owns:

| Current Portal Feature | Zero-Code Replacement Using Existing Kantorei Tools |
| :--- | :--- |
| `/portal` (Schedule & `.ics`) | Direct subscribe link to Kantorei's existing **Google Calendar** |
| `/portal/music` (Scores & Rehearsal Audio) | Direct link to the **Google Shared Drive Repertoire folder** (singers open PDFs directly in ForScore via the Google Drive iPad app and play MP3s in Drive) |
| `/portal/absences` (Absence Reporting) | A pre-built **Google Form** linked to the existing `Absences` tab in the Choir Sheet, with Google Forms email notifications enabled for the Attendance Admin / Managing Director |
| `/portal/snacks` (Hospitality Sign-ups) | **SignUpGenius** (free tier) or a shared view/edit tab in Google Sheets |
| `/portal/messages` (Bulletin Board) | Existing **`singers@kantorei.net` Google Group** web archive + email list |
| `/portal/handbook` (Choir Handbook) | View-only link to the existing **Choir Handbook Google Doc** |
| `/portal/directory` (Member Roster) | View-only link to a filtered copy of the `Roster` sheet (or exported PDF each season) |
| `/portal/seating` (Riser Charts & Roll Call) | **Google Slides / PDF** riser diagram shared in Drive + attendance column in the `Absences` Google Sheet |

### Option 3B: Dedicated Choir Software (Chorus Connection or Choir Genius)
If the board prefers a managed portal with vendor support:
- **Chorus Connection** (~\$39–\$79/mo depending on roster size) or **Choir Genius** (~\$35–\$60/mo) natively include member rosters, attendance/absence reporting, rehearsal tracks, sheet music library, calendar `.ics`, riser charts, and announcements.
- Run `npm run export:migration-kit` to produce `ROSTER-IMPORT.csv`—formatted to upload directly during Chorus Connection's guided onboarding call.
- Add a single **"Singer Login"** link in the Squarespace header pointing to the Chorus Connection / Choir Genius login URL.

---

## 4. Proactive Prep & Technical Successor Handoff (Tier 2)

Do these ownership and decoupling checks **while everything is calm** so either a technical successor (Tier 2) or a non-technical board (Tier 3) has full control without needing a former volunteer's personal accounts.

### A. Account & Credential Ownership Audit
Every account below should be owned by an **official Kantorei email** (e.g., `admin@kantoreimn.org` / `tech@kantoreimn.org`), stored in a **shared nonprofit password manager** (Bitwarden / 1Password for Nonprofits) accessible to the Board President and Managing Director, with the web volunteer added as a collaborator:

| Service | Purpose | Required Ownership State |
| :--- | :--- | :--- |
| **Domain Registrar** | Owns `kantoreimn.org` and `kantorei.net` | Kantorei billing + org admin login in shared vault |
| **Cloudflare** | DNS, `kantorei.net` 301 redirect, `kantorei-web` Worker, Email Routing (`bulletin-bot`) | Kantorei 501(c)(3) Cloudflare account (per [`docs/production-handover.md`](./production-handover.md)) |
| **Google Workspace for Nonprofits** | Choir Google Sheet, Repertoire Shared Drive, Calendar, `singers@kantorei.net` Group | Board/Managing Director Super Admin + org ownership |
| **Google Cloud (GCP)** | Service Account (`GOOGLE_SERVICE_ACCOUNT_EMAIL`) + Google OAuth client (`GOOGLE_OAUTH_CLIENT_ID`) | GCP Project inside Kantorei's Google Workspace org |
| **Resend** | Sends 6-digit OTP codes, absence alerts, and audition notifications (`portal@kantoreimn.org`) | Kantorei org account + API key in shared vault |
| **Secrets Management** | Currently synced via Doppler (`doppler.yaml` / `DOPPLER_TOKEN`) | Either a **Kantorei-owned Doppler project** or direct Cloudflare Worker secrets (removing personal Doppler dependency) |
| **GitHub** | Hosts repository, CI/CD, and daily `/api/health` monitor | Transfer/mirror to a **Kantorei GitHub Organization** (e.g., `kantorei-mn/website`) before handing off |
| **Ticket Tailor, LGL, Mailchimp/MailerLite, YouTube, Instagram** | Box office, donations, newsletter, media | Already choir-owned; ensure API keys & Meta Business ownership are recorded in shared vault |

### B. 30-Minute Repo Decoupling Checklist (Before Handing Off to a Technical Successor)
Currently, four small references tie the repository to `padgett-andrew/*` personal tooling. A successor (or departing maintainer) can make the repo 100% standalone in ~30 minutes:

1. **Transfer GitHub repo** from `padgett-andrew/kantorei` to a Kantorei GitHub Organization (e.g., `kantorei-mn/website`) and add a board/tech email to repository alert notifications for `.github/workflows/health-check.yml`.
2. **Inline GitHub Actions workflows:** Replace `uses: padgett-andrew/workflows/.github/workflows/*@v2` in `.github/workflows/ci-cd.yml` and `.github/workflows/health-check.yml` with standard self-contained `actions/checkout` + `actions/setup-node` + `npm run verify` + `npx wrangler deploy` steps (~40 lines total).
3. **Remove `@apadgett/*` devDependencies:**
   - Inline the small swipe gesture helper currently imported from `@apadgett/design/swipe` inside `src/components/portal/mobile-nav/useBottomSheetSwipe.ts`.
   - Replace `extends: ["@apadgett/standards/..."]` in `biome.json` with standalone Biome rules, remove `padgett-check` from `package.json`, and remove the `@apadgett/design/testing` helper in `tests/invariants/ui-hygiene.test.ts` (or keep it pointing to the public repo if preferred).
4. **Remove personal Doppler sync (if unused by successor):** Delete `doppler.yaml` and manage production Worker secrets directly via `npm run deploy:secrets` or the Cloudflare Dashboard.

---

## 5. Exporting a Fresh Migration Kit (`npm run export:migration-kit`)

Run this command before handing off—or once per concert season—to generate a non-technical, ready-to-paste package inside git-ignored `backups/migration-kit-<timestamp>/`:

```bash
# Export directly from the live Choir Google Sheet (uses .env / Doppler credentials)
npm run export:migration-kit

# Export offline from a previously saved JSON snapshot (from npm run backup:sheets)
npm run export:migration-kit -- --from-backup backups/kantorei-backup-YYYY-MM-DD.json

# Generate a sample kit using built-in demo fixtures (no credentials required)
npm run export:migration-kit -- --demo
```

The command creates a self-contained folder ready to zip and upload to Google Drive (`Website & Tech Handover/`):
- **`SQUARESPACE-COPY-PACK.md`** — All live public copy (with `{Choir_Name}`, `{Conductor_Name}`, and contact tokens already interpolated), concerts, leadership bios, board list, giving tiers, media videos, brand hex/font card, and non-secret embed URLs. *(Never writes API keys or webhook secrets.)*
- **`URL-INVENTORY.csv`** — Canonical public route inventory for preserving URLs and SEO redirects.
- **`ROSTER-IMPORT.csv`** — Active singer roster formatted for Chorus Connection / Choir Genius / Google Contacts import *(git-ignored for member privacy)*.
- **`assets/`** — Full copy of logos, leadership portraits, and artwork from `public/images/`.
