/**
 * Canonical public-site Google Sheet tab specifications (Concerts, Board, Leadership,
 * Giving_Tiers, Media) imported by scripts/init-sheets.mjs.
 */
export const PUBLIC_SCHEMA_TABS = {
  Concerts: {
    headers: [
      "Concert_Slug",
      "Title",
      "Dates_Display",
      "Venue_Name",
      "Venue_Address",
      "Description",
      "TT_Event_Series_ID",
      "Status",
      "Hero_Image_URL",
      "Box_Office_Note",
      "Poster_Image_URL",
    ],
    sampleRows: [
      [
        "winter-2026",
        "Light in the Winter Dark",
        "Sat Dec 12 (7:30 PM) & Sun Dec 13 (3:00 PM)",
        "Cathedral Sanctuary",
        "Minneapolis, MN",
        "Join us for an evening of choral masterworks.",
        "DEMO_SERIES_ID",
        "On_Sale",
        "",
        "",
        "",
      ],
    ],
    validations: [
      {
        column: "Status",
        options: ["Draft", "Upcoming", "On_Sale", "Past"],
        message: "Select concert status (Draft, Upcoming, On_Sale, Past)",
      },
    ],
  },
  Board: {
    headers: ["Name", "Role", "Order", "Bio_Notes", "Active"],
    sampleRows: [
      ["Michael Campana", "President & Chair", "1", "", "TRUE"],
      ["Joe Cook Morey", "Vice-President & Vice Chair", "2", "", "TRUE"],
      ["Kressen Anderson", "Treasurer", "3", "", "TRUE"],
      ["Molly Tengwall", "Secretary", "4", "", "TRUE"],
      ["Genna Palumbo", "Singer Representative", "5", "", "TRUE"],
      ["Dan Belknap", "At-Large Member", "6", "", "TRUE"],
      ["Naomi Karstad", "At-Large Member", "7", "", "TRUE"],
    ],
    validations: [
      {
        column: "Active",
        options: ["TRUE", "FALSE"],
        message: "Select TRUE or FALSE",
      },
    ],
  },
  Leadership: {
    headers: ["Name", "Title", "Bio", "Order", "Email", "Image_URL", "Active"],
    sampleRows: [
      [
        "Adam Reinwald",
        "Artistic & Executive Director",
        "Appointed in 2021, Adam Reinwald is a nationally recognized vocal chamber artist, conductor, and nonprofit arts strategist with over two decades of experience in the choral arts—including work with the National Lutheran Choir and nearly two decades with the acclaimed vocal ensemble Cantus.\n\nIn demand as a coach for small- to mid-size arts organizations focusing on new media and digital branding, Adam has presented nationally at Chorus America, ACDA, and the Young Nonprofit Professionals Network.",
        "1",
        "adam.reinwald@kantorei.net",
        "/images/leadership/adam-reinwald.webp",
        "TRUE",
      ],
      [
        "Tony Rangel",
        "Assistant Conductor",
        "Tony Rangel serves as Assistant Conductor, collaborating closely on ensemble preparation and directing one or more pieces on every Kantorei concert program.\n\nAn experienced choral educator and Twin Cities ensemble singer, Tony has directed the choral programs at Columbia Heights and Armstrong high schools, currently leads the choral program at Stillwater Middle School, and authors graduate-level music education courses through Forward Motion Online Learning.",
        "2",
        "",
        "/images/leadership/tony-rangel.webp",
        "TRUE",
      ],
      [
        "Dr. Axel Theimer",
        "Founder & Artistic Director Emeritus",
        "Born in St. Johann in Tirol, Austria, and trained in the Vienna Choir Boys before earning his MFA and DMA at the University of Minnesota, Dr. Axel Theimer founded Kantorei in 1988.\n\nDirector of Choral Activities at the College of Saint Benedict and Saint John’s University for 52 years, founder of the Amadeus Chamber Symphony, Music Director of the National Catholic Youth Choir, and Executive Director of The VoiceCare Network, Dr. Theimer is a recipient of the ACDA-MN Choir Director of the Year Award (2001), MMEA Hall of Fame induction (2004), and the F. Melius Christiansen Lifetime Achievement Award (2011).",
        "3",
        "",
        "/images/leadership/axel-theimer.webp",
        "TRUE",
      ],
    ],
    validations: [
      {
        column: "Active",
        options: ["TRUE", "FALSE"],
        message: "Select TRUE or FALSE",
      },
    ],
  },
  Giving_Tiers: {
    headers: ["Tier_Name", "Amount_Range", "Description", "Order", "Active"],
    sampleRows: [
      [
        "Friends of Kantorei",
        "$25 – $99",
        "Supports music licensing and recognition in our concert programs.",
        "1",
        "TRUE",
      ],
      [
        "Chorister Circle",
        "$100 – $249",
        "Helps keep participation free of mandatory singer dues and folder fees.",
        "2",
        "TRUE",
      ],
      [
        "Recording & Outreach Patron",
        "$250 – $499",
        "Advances worldwide digital recordings and community choral partnerships.",
        "3",
        "TRUE",
      ],
      [
        "Director’s Circle",
        "$500+",
        "Underwrites living composer commissions, guest collaborators, and touring.",
        "4",
        "TRUE",
      ],
    ],
    validations: [
      {
        column: "Active",
        options: ["TRUE", "FALSE"],
        message: "Select TRUE or FALSE",
      },
    ],
  },
  Media: {
    headers: ["Media_ID", "Title", "Subtitle", "YouTube_URL", "Category", "Description"],
    sampleRows: [],
    validations: [
      {
        column: "Category",
        options: ["Concert Video", "Featured Recording", "Album & Lyric Video"],
        message: "Select a category or enter custom text",
      },
    ],
  },
};
