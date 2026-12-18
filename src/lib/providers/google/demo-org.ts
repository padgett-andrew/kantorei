import type { BulletinMessage } from "../../../types/portal";
import type {
  BoardMember,
  GivingTier,
  LeadershipMember,
  PortalConfig,
} from "../../../types/public";

export interface SnackClaim {
  eventId: string;
  slot: 1 | 2 | 3 | 4;
  singerName: string;
  item?: string;
  updatedAt?: string;
}

export const demoMessages: BulletinMessage[] = [
  {
    id: "msg-2026-11-07-saturday-notes",
    timestamp: "2026-11-07T16:15:00.000Z",
    fromName: "Adam Reinwald",
    fromEmail: "adam.reinwald@kantorei.net",
    subject: "Quick notes for a Saturday — Sunday Rehearsal Setlist & Small Groups",
    bodyText: `Hello folks,

Quick notes for a Saturday:

   1) Setlist for Sunday:
            vocalizing with Tony - 10 mins max
            Regem Natum - 10 mins (full chorus)
            Rise Up Shepherd - 10 mins - focus on first two pages? 
            Spotless Rose (Howells) - 10 mins - first & last verse notes/rhythms
            Gaudete - 12 mins - introduce rhythmic elements
                  -- BREAK --
            Sectionals - Gloria (Argento) + Aer Enim OR Veni Emmanuel - 20 mins
            Announcements - 5 mins
            Refugee (Deignan) - 20 mins
            Lo, How a Rose (Sandstrom) - 6 mins - part assignments, trial balance first page only
            His Voice as the Sound - 10 mins


   2). In the Stillness (Beamish) small group — we’ll discuss and make sure these folks are up for it.
    Elena + Claire + Hannah + Sarah
    Nora + Nadia + Allison + Rachel
    Marcus + Lucas + Kevin
    Samuel + Benjamin + Owen + Alex

   3) Lo, How a Rose — 8 voices in choir 1 (+ one more if needed for balance)
    Emily + Maya (+ Chloe)
    Rebecca + Eleanor (+ Kendra)
    Julian + Brian (+ Peter)
    Daniel + Eric (+ William)
    Olivia / Grace on high G solo

   4). Rise Up, Shepherd and Follow— at the beginning, just S1s, no solo

Need to audition a changed voice soloist for “A Spotless Rose” (Howells)

See you tomorrow at 6:30 in Shoreview!

Adam Reinwald`,
    category: "Rehearsal_Notes",
    pinned: true,
    status: "Pinned",
    threadId: "thread-2026-11-07-saturday-notes",
  },
];

export const demoSnacks: SnackClaim[] = [
  {
    eventId: "reh-2026-11-10",
    slot: 1,
    singerName: "Elena Rostova",
    item: "Cider & cinnamon cookies",
  },
  {
    eventId: "reh-2026-11-10",
    slot: 2,
    singerName: "Marcus Vance",
    item: "Sparkling water & pretzels",
  },
];

export const demoConfig: PortalConfig = {
  Choir_Name: "Kantorei",
  Conductor_Name: "Adam Reinwald",
  Conductor_Email: "adam.reinwald@kantorei.net",
  Associate_Director_Email: "",
  Manager_Email: "manager@example.com",
  Attendance_Admin_Emails: "manager@example.com",
  Repertoire_Drive_Folder_ID: "DEMO",
  Handbook_Google_Doc_ID: "DEMO",
  Strategic_Plan_Google_Doc_ID: "DEMO",
  Season_Pass_TT_Widget_URL: "DEMO",
  Portal_Announcement:
    "Welcome to our Advent with Kantorei concert cycle! Rehearsals meet Sunday evenings at Shepherd of the Hills in Shoreview—please log any conflicts early so voicings for Dec 19 (Shoreview) and Dec 20 (Edina) can be finalized.",
  Calendar_Timezone: "America/Chicago",
  YouTube_URL: "https://www.youtube.com/@kantoreiMN",
  Instagram_URL: "https://www.instagram.com/kantorei_mn",
  Facebook_URL: "https://www.facebook.com/kantoreimn",
  Contact_Email: "info@kantorei.net",
  Contact_Phone: "612-21-SINGS (612-217-4647)",
  Contact_Address: "660 23rd Ave NW, Saint Paul, MN 55112",
  Mission_Statement:
    "Expanding the worldview of artists and audiences through passionate and crafted artistic performances, partnerships, and projects.",
  Vision_Statement:
    "Fascinatingly remarkable artistic expression, inviting deep meaning and belonging.",
  Hero_Tagline: "Sing, Laugh, Cry. Be Real…Together.",
  Hero_Subtitle:
    "Kantorei is an a cappella chamber choir based in the Minnesota Twin Cities. Fascinatingly remarkable artistic expression, inviting deep meaning and belonging.",
  Hero_Video_URL: "https://www.youtube.com/watch?v=GIvF19VzNPE",
  Hero_Image_URL: "",
  About_Header_Title: "Vocal health, effortless sound, and singing for a lifetime.",
  Auditions_Blurb:
    "We welcome inquiries from experienced Twin Cities choral singers across all voice parts (SATB · general sections and split parts) who share our commitment to vocal health, independent preparation, and expressive a cappella ensemble singing.",
  Auditions_Timing_Note:
    "We hold auditions in the Spring (usually mid-May) and the Fall (mid-August) to fill out a roster of singers for the coming season. Auditions are heard by Artistic Director Adam Reinwald and section leaders, and consist of singing a prepared selection a cappella, some basic musicianship checks, and a brief interview. Inquiries and submissions are warmly welcomed year-round. Come sing with us!",
  Auditions_Rehearsal_Cadence:
    "Kantorei rehearses Sunday evenings at rotating venues across the Twin Cities metro area (typically 6–8 rehearsals per concert cycle), beginning each season with a community retreat.",
  Auditions_Process_Note:
    "Auditions are heard by Artistic Director Adam Reinwald and section leaders, and consist of singing a prepared selection a cappella, some basic musicianship checks, and a brief interview.",
  Auditions_Form_URL: "",
  Support_Hero_Title: "Sustain choral artistry and lifelong singing in Minnesota.",
  Support_Hero_Subtitle:
    "Every contribution to Kantorei funds performances, composer commissions, recordings shared worldwide, Friends of Kantorei community programming, and keeps ensemble membership free of mandatory singer dues.",
  Support_Gala_Title: "Annual Kantorei Gala & Friendraisers",
  Support_Gala_Blurb:
    "Our annual Gala is Kantorei’s signature fundraising celebration—bringing singers, alumni, and patrons together for live music, hospitality, and community support. Follow us on Instagram and Facebook for upcoming Gala dates and sponsorship opportunities.",
  Support_Matching_Title: "Employer Matching, DAFs & Checks",
  Support_Matching_Blurb:
    "Kantorei welcomes corporate matching gifts (Benevity, CyberGrants, YourCause), Donor-Advised Fund grants, and gifts of appreciated securities. Contact [info@kantorei.net](mailto:info@kantorei.net) or call [612-21-SINGS (612-217-4647)](tel:+16122174647) for our EIN and delivery instructions. Checks may be mailed to 660 23rd Ave NW, Saint Paul, MN 55112.",
  Support_Auditions_Title: "Audition for Kantorei",
  Support_Auditions_Blurb:
    "Beyond financial contributions, Kantorei is sustained by the dedication and artistry of our singers. We hold auditions in the Spring (usually mid-May) and the Fall (mid-August) to fill out our roster of singers for the coming season, rehearsing at rotating venues across the Twin Cities. Inquiries and submissions are warmly welcomed year-round. Come sing with us!",
  Tax_Exempt_Disclaimer:
    "Kantorei is a registered 501(c)(3) nonprofit arts organization in Minnesota. Contributions are tax-deductible to the fullest extent permitted by law.",
  About_History_P1:
    "Founded in 1988 by Dr. Axel Theimer, and now led by Adam Reinwald, Kantorei is one of the premier choral ensembles in Minnesota. With an integral focus on vocal health, Kantorei’s singers have set a standard in Minnesota for rich and effortless choral sound. Kantorei performs a wide range of mostly a cappella music from around the world. Most concerts include signature pieces complementing pieces from both well-known and emerging composers.",
  About_History_P2:
    "Kantorei performs primarily in Minnesota and shares recordings worldwide. Through its outreach programming, Kantorei invites audiences of all ages to share its pursuit of singing for a lifetime.",
  Newsletter_Category: "Friends of Kantorei",
  Newsletter_Headline: "Stay in tune with our season.",
  Newsletter_Description:
    "Receive concert announcements, early-access ticket alerts, and artistic listening guides from conductor Adam Reinwald.",
  Newsletter_Button_Text: "Join Free",
  Footer_About_Blurb:
    "Founded in 1988 by Axel Theimer and led by Artistic Director Adam Reinwald, Kantorei is one of Minnesota’s premier choral ensembles—sharing rich, effortless a cappella sound and singing for a lifetime.",
  Home_Newsletter_Title: "Stay in Tune with Friends of Kantorei",
  Home_Newsletter_Description:
    "Join our circle of patrons, alumni, and choral lovers. Get first access to concert tickets, conductor Adam Reinwald’s listening guides, and unreleased choral recordings.",
  Concerts_Newsletter_Title: "Never Miss a Concert Announcement",
  Concerts_Newsletter_Description:
    "Be the first to hear about upcoming season programs, early-access ticket sales, and guest artist appearances across the Twin Cities.",
  No_Concerts_Title: "No Upcoming Concerts",
  No_Concerts_Blurb:
    "We don't have any upcoming concerts scheduled at this time. Join our email list below to be notified as soon as new concert dates, programs, and tickets are announced.",
  Home_Spotlight_Type: "",
  Home_Spotlight_Title: "Stay in Touch with Kantorei",
  Home_Spotlight_Description:
    "We don't have any upcoming concerts scheduled right now. Join Friends of Kantorei to receive season announcements, recording releases, and priority ticket access.",
  LGL_Form_URL: "https://secure.lglforms.com/form_engine/s/BM1h-KN91G0MJHiPSzPbsA",
};

export const demoBoard: BoardMember[] = [
  { name: "Michael Campana", role: "President", order: 1, active: true },
  { name: "Joseph Cook Morey", role: "Vice President", order: 2, active: true },
  { name: "Jessi McKinnon", role: "Treasurer", order: 3, active: true },
  { name: "Molly Tengwall", role: "Secretary", order: 4, active: true },
  { name: "Daniel Belknap", role: "Singer Representative", order: 5, active: true },
  { name: "Naomi Karstad", role: "At-Large Member", order: 6, active: true },
];

export const demoLeadership: LeadershipMember[] = [
  {
    name: "Adam Reinwald",
    title: "Artistic & Executive Director",
    bio: "Appointed in 2021, Adam Reinwald is a nationally recognized vocal chamber artist, conductor, and nonprofit arts strategist with over two decades of experience in the choral arts—including work with the National Lutheran Choir and nearly two decades with the acclaimed vocal ensemble Cantus.\n\nIn demand as a coach for small- to mid-size arts organizations focusing on new media and digital branding, Adam has presented nationally at Chorus America, ACDA, and the Young Nonprofit Professionals Network.",
    order: 1,
    email: "adam.reinwald@kantorei.net",
    active: true,
  },
  {
    name: "Tony Rangel",
    title: "Assistant Conductor",
    bio: "Tony Rangel serves as Assistant Conductor, collaborating closely on ensemble preparation and directing one or more pieces on every Kantorei concert program.\n\nAn experienced choral educator and Twin Cities ensemble singer, Tony has directed the choral programs at Columbia Heights and Armstrong high schools, currently leads the choral program at Stillwater Middle School, and authors graduate-level music education courses through Forward Motion Online Learning.",
    order: 2,
    active: true,
  },
  {
    name: "Dr. Axel Theimer",
    title: "Founder & Artistic Director Emeritus",
    bio: "Born in St. Johann in Tirol, Austria, and trained in the Vienna Choir Boys before earning his MFA and DMA at the University of Minnesota, Dr. Axel Theimer founded Kantorei in 1988.\n\nDirector of Choral Activities at the College of Saint Benedict and Saint John’s University for 52 years, founder of the Amadeus Chamber Symphony, Music Director of the National Catholic Youth Choir, and Executive Director of The VoiceCare Network, Dr. Theimer is a recipient of the ACDA-MN Choir Director of the Year Award (2001), MMEA Hall of Fame induction (2004), and the F. Melius Christiansen Lifetime Achievement Award (2011).",
    order: 3,
    active: true,
  },
];

export const demoGivingTiers: GivingTier[] = [
  {
    name: "Friends of Kantorei",
    range: "$25 – $99",
    description: "Supports music licensing and recognition in our concert programs.",
    order: 1,
    active: true,
  },
  {
    name: "Chorister Circle",
    range: "$100 – $249",
    description: "Helps keep participation free of mandatory singer dues and folder fees.",
    order: 2,
    active: true,
  },
  {
    name: "Recording & Outreach Patron",
    range: "$250 – $499",
    description: "Advances worldwide digital recordings and community choral partnerships.",
    order: 3,
    active: true,
  },
  {
    name: "Director’s Circle",
    range: "$500+",
    description: "Underwrites living composer commissions, guest collaborators, and touring.",
    order: 4,
    active: true,
  },
];
