# Choir Google Sheet Schema (`GOOGLE_SHEET_ID`)

Kantorei uses a single **Choir Google Sheet** inside a Google Workspace for Nonprofits Shared Drive as its CMS and operational datastore so board members, librarians, and section leaders can operate the site without code deploys.

- Share `GOOGLE_SERVICE_ACCOUNT_EMAIL` as **Content Manager / Editor** on the Choir Google Sheet and **Viewer** on the Repertoire Drive folder and Handbook/Strategic Plan Google Docs.
- Run `npm run init:sheets` to idempotently provision missing tabs, frozen header rows, and data-validation dropdowns.
- **Secret Isolation Invariant:** Privileged credentials (`AUTH_SECRET`, `GOOGLE_PRIVATE_KEY`, `RESEND_API_KEY`, `MAILERLITE_API_KEY`, `MAILCHIMP_API_KEY`, `TICKET_TAILOR_API_KEY`, `TICKET_TAILOR_WEBHOOK_SECRET`, `EMAIL_BOT_WEBHOOK_SECRET`, `INSTAGRAM_ACCESS_TOKEN`) are **strictly** bound via Cloudflare Workers secrets / `.env` and are **never** read from the shared `Config` Google Sheet.

---

## 1. Portal Operational Tabs

### `Roster` (`Roster!A2:G`)
Controls portal login (Google OAuth + 6-digit Email OTP), section filtering, and absence routing.

| Col | Header | Example | Rules / Validation |
| :--- | :--- | :--- | :--- |
| `A` | `Email` | `singer@example.com` | Primary key (normalized `.trim().toLowerCase()`) |
| `B` | `Name` | `Elena Rostova` | Full display name |
| `C` | `Voice_Part` | `S1` | Dropdown: `S`, `S1`, `S2`, `A`, `A1`, `A2`, `T`, `T1`, `T2`, `B`, `B1`, `B2` |
| `D` | `Section_Group` | `Soprano` | Dropdown: `Soprano`, `Alto`, `Tenor`, `Bass` |
| `E` | `Role` | `Section_Leader` | Dropdown: `Singer`, `Section_Leader`, `Admin` |
| `F` | `Phone` | `612-555-0101` | Member directory display string |
| `G` | `Active` | `Active` | Dropdown: `Active`, `On_Leave`, `Inactive` (legacy `TRUE`/`FALSE` accepted) |

### `Schedule` (`Schedule!A2:K`, or Google Calendar API v3)
Powers `/portal`, `/api/calendar.ics`, absence date selector, and 1-tap snack/duty sign-ups.
- Regular rehearsals default to 4 snack slots; concert calls default to crew roles. Custom duties can be entered in `G:J` (e.g., `(Room Setup)`, `[Sound Crew]`, or `Name (Custom Duty)`) or via the dedicated `Snacks` tab (`Event_ID`, `Slot`, `Singer_Name`, `Item`, `Updated_At`).

| Col | Header | Example | Notes |
| :--- | :--- | :--- | :--- |
| `A` | `Event_ID` | `reh-2026-11-10` | Primary key (resolved live before writes) |
| `B` | `Date` | `2026-11-10` | `YYYY-MM-DD`, ascending |
| `C` | `Time` | `7:00 PM - 9:30 PM` | Parsed for `.ics` feed |
| `D` | `Type` | `Rehearsal` | `Rehearsal`, `Sectional`, `Retreat`, `Dress`, `Concert` |
| `E` | `Title` | `Sunday Rehearsal` | Display title |
| `F` | `Location` | `Main Sanctuary` | Venue / address |
| `G`–`J` | `Snack_1_Name`..`Snack_4_Name` | `Elena Rostova (Fruit)` | Claimed via `/portal/snacks` |
| `K` | `Notes` | `Movements 1–3` | Rehearsal call notes |

### `Absences` (`Absences!A2:I`)
Upserted via `POST /api/absences` and cleared via `DELETE /api/absences` (keyed by `Event_ID` + `Singer_Email`).

| Col | Header | Specification |
| :--- | :--- | :--- |
| `A` | `Timestamp` | ISO 8601 timestamp |
| `B` | `Event_ID` | Foreign key to `Schedule.Event_ID` |
| `C` | `Date` | `YYYY-MM-DD` |
| `D` | `Singer_Name` | Singer full name |
| `E` | `Singer_Email` | Normalized lowercase email |
| `F` | `Voice_Part` | Voice part at submission |
| `G` | `Reason` | Singer note |
| `H` | `Submitted_By` | `"Self"` or Leader/Admin name |
| `I` | `Status` | `"Absent"`, `"Late"`, or `"Cleared"` |

### `Seating_Charts` (`Seating_Charts!A2:I`)
Stores riser formations, draft/published state, and visual roll-call layout.

| Col | Header | Specification |
| :--- | :--- | :--- |
| `A` | `Chart_ID` | Unique slug/ID |
| `B` | `Season` | e.g. `2026–2027` |
| `C` | `Concert_Slug` | Optional foreign key to `Concerts.Concert_Slug` |
| `D` | `Title` | Chart display title |
| `E` | `Description` | Venue & riser layout notes |
| `F` | `Status` | `"Draft"` (leaders/admins only) or `"Published"` (all singers) |
| `G` | `Layout_JSON` | Serialized `SeatingRow[]` JSON |
| `H`–`I` | `Created_At`, `Updated_At` | ISO 8601 timestamps |

### `Messages` (`Messages!A2:J`)
Synced from `/api/webhooks/incoming-email` (`singers@kantorei.net`) and leader/admin posts via `/api/messages`.
Columns: `Message_ID`, `Timestamp`, `From_Name`, `From_Email`, `Subject`, `Body_Text`, `Category` (`Rehearsal_Notes`, `Announcement`, `Part_Assignments`, `Logistics`, `Discussion`), `Pinned` (`TRUE`/`FALSE`), `Status` (`Published`, `Pinned`, `Archived`), `Thread_ID`.

### `Auditions` (`Auditions!A2:I`)
Appended automatically (using `valueInputOption=RAW` and formula-injection sanitization) when prospective singers submit `POST /api/auditions/submit`. Auto-provisioned with frozen headers if missing.
Columns: `Submission_ID`, `Timestamp`, `Name`, `Email`, `Phone`, `Voice_Part`, `Prepared_Selection`, `Experience`, `Status` (`New`, `Scheduled`, `Auditioned`, `Archived`).

---

## 2. Public Website CMS Tabs

### `Concerts` (`Concerts!A2:K`, merged with Ticket Tailor API)
When `TICKET_TAILOR_API_KEY` is configured in Worker secrets, `/concerts` and `/` merge live Ticket Tailor `/v1/events` with sheet overrides.
- **Natural Dates (`C`):** Supports single or multi-line/delimited dates (`12/19/2026 3:00 PM (Shoreview)\n12/20/2026 3:00 PM (Edina)`).
- **Status (`H`):** `Draft` (hidden from public; Admin preview banner on `/concerts`), `Upcoming`, `On_Sale`, `Past`. Past dates automatically expire to `Past` at midnight Central Time.
- **Box Office (`G` `TT_Event_Series_ID`):** Ticket Tailor series ID/URL, external partner presenter URL (e.g., Minnesota Orchestra, SPCO, Ordway), `FREE`/`DOOR`, or `DEMO_SERIES_ID`.
- **Dual Artwork:** `I` (`Hero_Image_URL`, 16:9 landscape) and `K` (`Poster_Image_URL`, portrait). If only one is provided, `ConcertArtwork.astro` gracefully handles aspect ratio.
- Columns: `A: Concert_Slug`, `B: Title`, `C: Dates_Display`, `D: Venue_Name`, `E: Venue_Address`, `F: Description`, `G: TT_Event_Series_ID`, `H: Status`, `I: Hero_Image_URL`, `J: Box_Office_Note`, `K: Poster_Image_URL`.

### `Config` (`Config!A2:C` — `Key`, `Value`, `Description / Where It Appears`)
Dynamic variable tokens resolved at runtime by `src/lib/domain/config-interpolate.ts`:
`{Choir_Name}`, `{Contact_Email}`, `{Contact_Phone}`, `{Contact_Phone_Clean}`, `{Contact_Address}`, `{Conductor_Name}`, `{Conductor_Email}`, `{Manager_Email}`.

Key groups:
- **Identity & Contacts:** `Choir_Name`, `Conductor_Name`, `Conductor_Email`, `Associate_Director_Email`, `Manager_Email`, `Attendance_Admin_Emails`, `Absence_Notification_Emails`, `Notify_All_Admins_On_Absence`, `Contact_Email`, `Contact_Phone`, `Contact_Address`, `Calendar_Timezone` (`America/Chicago`).
- **Workspace Links & Embeds:** `Repertoire_Drive_Folder_ID`, `Handbook_Google_Doc_ID`, `Strategic_Plan_Google_Doc_ID`, `Season_Pass_TT_Widget_URL`, `LGL_Form_URL`, `Auditions_Form_URL`, `Portal_Announcement`.
- **Social & Spotlight:** `YouTube_URL`, `Instagram_URL`, `Facebook_URL`, `Home_Spotlight_Type` (`concert`/`recording`/`friends`), `Home_Spotlight_Media_ID`, `Home_Spotlight_Title`, `Home_Spotlight_Description`.
- **Public Copy:** `Mission_Statement`, `Vision_Statement`, `Hero_Tagline`, `Hero_Subtitle`, `Hero_Video_URL`, `Hero_Image_URL`, `About_Header_Title`, `About_History_P1`, `About_History_P2`, `Auditions_Blurb`, `Auditions_Timing_Note`, `Auditions_Rehearsal_Cadence`, `Auditions_Process_Note`, `Support_Hero_Title`, `Support_Hero_Subtitle`, `Support_Gala_Title`, `Support_Gala_Blurb`, `Support_Matching_Title`, `Support_Matching_Blurb`, `Support_Auditions_Title`, `Support_Auditions_Blurb`, `Tax_Exempt_Disclaimer`, `Newsletter_*`, `Footer_About_Blurb`, `No_Concerts_Title`, `No_Concerts_Blurb`.
- **Non-Secret Routing Settings:** `MailerLite_Group_ID`, `MailerLite_TT_Group_ID`, `Portal_From_Email`, `Sandbox_Override_Email`. (Never place API keys or webhook secrets in `Config`.)

### `Media`, `Board`, `Leadership`, `Giving_Tiers`
- **`Media` (`Media!A2:F`):** Fallback/curated supplement to the live YouTube RSS feed (`/feeds/videos.xml`). Columns: `Media_ID`, `Title`, `Subtitle`, `YouTube_URL`, `Category`, `Description`.
- **`Board` (`Board!A2:E`):** `Name`, `Role`, `Order`, `Bio_Notes`, `Active` (`TRUE`/`FALSE`).
- **`Leadership` (`Leadership!A2:G`):** `Name`, `Title`, `Bio`, `Order`, `Email`, `Image_URL`, `Active`.
- **`Giving_Tiers` (`Giving_Tiers!A2:E`):** `Tier_Name`, `Amount_Range`, `Description`, `Order`, `Active`.
- **`Subscribers` (Deprecated):** Managed 100% in MailerLite (`src/lib/providers/mailerlite.ts`) with custom `source` field tagging; no Google Sheet tab is used.
