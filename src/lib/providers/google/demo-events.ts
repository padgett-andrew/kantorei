import type { ConcertEvent, MediaItem } from "../../../types/public";
import type { AbsenceRecord, ScheduleEvent } from "../../../types/schedule";

export const demoSchedule: ScheduleEvent[] = [
  {
    eventId: "reh-2026-11-08",
    date: "2026-11-08",
    time: "6:30 PM - 9:00 PM",
    type: "Rehearsal",
    title: "Sunday Evening Rehearsal",
    location: "Shepherd of the Hills Lutheran Church, Shoreview",
    snack1Name: "Nadia Okafor (Clementines & grapes)",
    snack2Name: "Marcus Vance (Homemade brownies - nut free)",
    snack3Name: "Elena Rostova (Sparkling water & cups)",
    snack4Name: "",
    notes:
      'Lauridsen O Magnum Mysterium (mm. 1-48), Shaw "and the swallow", Howells I & II. Fragrance-free policy.',
  },
  {
    eventId: "reh-2026-11-15",
    date: "2026-11-15",
    time: "6:00 PM - 8:30 PM",
    type: "Sectional",
    title: "Sunday Split Sectionals + Tutti Rehearsal",
    location: "Shepherd of the Hills Lutheran Church, Shoreview",
    snack1Name: "Elena Rostova (Cheese board & gluten-free crackers)",
    snack2Name: "",
    snack3Name: "",
    snack4Name: "",
    notes: "6:00-6:50 PM Sectionals on Bach BWV 230 fugue; 7:00 PM tutti after snack break.",
  },
  {
    eventId: "reh-2026-11-22",
    date: "2026-11-22",
    time: "6:00 PM - 8:30 PM",
    type: "Rehearsal",
    title: "Sunday Evening Rehearsal",
    location: "Shepherd of the Hills Lutheran Church, Shoreview",
    snack1Name: "",
    snack2Name: "",
    snack3Name: "",
    snack4Name: "",
    notes: "Tuning & dynamic shaping on Lauridsen; acoustic spacing work on Advent carols.",
  },
  {
    eventId: "reh-2026-12-06",
    date: "2026-12-06",
    time: "6:00 PM - 8:30 PM",
    type: "Rehearsal",
    title: "Sunday Evening Rehearsal — Full Cycle Polishing",
    location: "Shepherd of the Hills Lutheran Church, Shoreview",
    snack1Name: "",
    snack2Name: "",
    snack3Name: "",
    snack4Name: "",
    notes: "Bring tablet (ForScore) or printed scores; check breath markings with section leaders.",
  },
  {
    eventId: "reh-2026-12-17",
    date: "2026-12-17",
    time: "6:00 PM - 8:30 PM",
    type: "Dress",
    title: "Advent with Kantorei — Acoustic Dress Rehearsal",
    location: "Shepherd of the Hills Lutheran Church, Shoreview",
    snack1Name: "Samuel Brooks (Apples & caramel dip)",
    snack2Name: "",
    snack3Name: "",
    snack4Name: "",
    notes:
      "Full concert program run-through at the venue to lock in staging and logistics (casual attire OK).",
  },
  {
    eventId: "con-2026-12-19",
    date: "2026-12-19",
    time: "3:00 PM (1:30 PM Acoustic Call)",
    type: "Concert",
    title: "Advent with Kantorei — Shoreview",
    location: "Shepherd of the Hills Lutheran Church, Shoreview",
    snack1Name: "",
    snack2Name: "",
    snack3Name: "",
    snack4Name: "",
    notes:
      "3920 Victoria St N, Shoreview, MN. Concert black attire (fragrance-free); doors open at 2:30 PM.",
  },
  {
    eventId: "con-2026-12-20",
    date: "2026-12-20",
    time: "3:00 PM (1:30 PM Acoustic Call)",
    type: "Concert",
    title: "Advent with Kantorei — Edina",
    location: "Lutheran Church of the Good Shepherd, Edina",
    snack1Name: "",
    snack2Name: "",
    snack3Name: "",
    snack4Name: "",
    notes: "4801 France Ave S, Edina, MN. Post-concert greeting with audience & patrons.",
  },
];

export const demoAbsences: AbsenceRecord[] = [
  {
    timestamp: "2026-11-01T17:45:00.000Z",
    eventId: "reh-2026-11-10",
    date: "2026-11-10",
    singerName: "Lucas Meyer",
    singerEmail: "lucas.meyer@example.com",
    voicePart: "T1",
    reason: "Running ~20m late (traffic on I-35W)",
    submittedBy: "Self",
    status: "Late",
  },
  {
    timestamp: "2026-10-29T18:15:00.000Z",
    eventId: "reh-2026-11-15",
    date: "2026-11-15",
    singerName: "Samuel Brooks",
    singerEmail: "samuel.brooks@example.com",
    voicePart: "B1",
    reason: "Work travel to Chicago",
    submittedBy: "Self",
    status: "Absent",
  },
  {
    timestamp: "2026-10-30T14:20:00.000Z",
    eventId: "reh-2026-11-08",
    date: "2026-11-08",
    singerName: "Maya Patel",
    singerEmail: "maya.patel@example.com",
    voicePart: "S2",
    reason: "Family event out of town",
    submittedBy: "Self",
    status: "Absent",
  },
];

export const demoConcerts: ConcertEvent[] = [
  {
    slug: "fall-2026-reflection",
    title: "Songs of Reflection & Light",
    datesDisplay: "Sat, October 17, 2026 7:30 PM",
    venueName: "Central Presbyterian Church",
    venueAddress: "St. Paul, MN",
    description:
      "A luminous evening of sacred and contemplative choral works opening our 2026–2027 season in Minnesota.",
    ttEventSeriesId: "DEMO_SERIES_ID",
    status: "On_Sale", // In the past by date -> automatically resolved to 'Past'
  },
  {
    slug: "advent-with-kantorei",
    title: "Advent with Kantorei",
    datesDisplay: "Sat, December 19, 3:00 PM (Shoreview) & Sun, December 20, 3:00 PM (Edina)",
    venueName:
      "Shepherd of the Hills Lutheran Church, Shoreview · Lutheran Church of the Good Shepherd, Edina",
    venueAddress: "Shoreview & Edina, MN",
    description:
      "Gather in candlelight and winter stillness for Kantorei’s beloved Advent tradition—weaving luminous a cappella carols from around the world, cherished signature works, and radiant music by contemporary and emerging composers.",
    ttEventSeriesId: "DEMO_SERIES_ID",
    status: "On_Sale",
    heroImageUrl: "/images/advent-with-kantorei.webp",
    posterImageUrl: "/images/advent-lantern.jpg",
  },
  {
    slug: "spring-2027",
    title: "Voices Across Borders",
    datesDisplay: "Sat, March 20, 7:30 PM & Sun, March 21, 3:00 PM",
    venueName: "Twin Cities Sanctuary Venues (TBA)",
    venueAddress: "Minneapolis & St. Paul, MN",
    description:
      "Unaccompanied choral masterworks from the Baltic states, Latin America, and the Upper Midwest—pairing beloved ensemble signature pieces with vibrant works by emerging voices.",
    ttEventSeriesId: "DEMO_SERIES_ID",
    status: "Upcoming",
  },
  {
    slug: "may-2027",
    title: "Singing for a Lifetime",
    datesDisplay: "Sat, May 15, 7:30 PM & Sun, May 16, 3:00 PM",
    venueName: "Twin Cities Sanctuary Venues (TBA)",
    venueAddress: "Minneapolis & St. Paul, MN",
    description:
      "Our season finale celebrating community outreach, intergenerational choral artistry, and the effortless, resonant sound that has defined Kantorei in Minnesota since 1988.",
    ttEventSeriesId: "DEMO_SERIES_ID",
    status: "Upcoming",
  },
  {
    slug: "summer-gala-2027",
    title: "Summer Choral Gala & Benefit",
    datesDisplay: "Sat, June 19, 2027 6:30 PM",
    venueName: "Twin Cities Acoustic Hall",
    venueAddress: "Minneapolis, MN",
    description:
      "An intimate benefit evening supporting Kantorei’s singer fellowship and lifelong singing programs. In-progress draft visible only to administrators.",
    ttEventSeriesId: "DEMO_SERIES_ID",
    status: "Draft",
  },
];

export const demoMedia: MediaItem[] = [
  {
    id: "yt-yvarechcha",
    title: "Y'varech'cha (May the Lord Bless You)",
    subtitle: "Composed by Gerald Cohen · Kantorei MN",
    youtubeUrl: "https://www.youtube.com/watch?v=ca0DYRHzUms",
    category: "Featured Recording",
    description:
      "Sacred blessing from the album From Such Sparks, performed by Kantorei under Artistic Director Adam Reinwald.",
  },
  {
    id: "yt-from-such-sparks",
    title: "From Such Sparks",
    subtitle: "Choral Music of Gerald Cohen · Kantorei MN",
    youtubeUrl: "https://www.youtube.com/watch?v=krhArol4Ph0",
    category: "Album & Lyric Video",
    description:
      "Studio recording collaboration sharing Kantorei’s artistry with listeners worldwide across YouTube and streaming platforms.",
  },
  {
    id: "yt-dickinson",
    title: 'Two Dickinson Poems ("Look Back on Time")',
    subtitle: "Composed by Jonathan Posthuma · Look Back on Time Album",
    youtubeUrl: "https://www.youtube.com/watch?v=gDHhtv4zFE4",
    category: "Album & Lyric Video",
    description:
      "From the album Look Back on Time: Choral Music of Jonathan Posthuma, performed by Kantorei under Artistic Director Adam Reinwald.",
  },
  {
    id: "yt-o-nata-lux",
    title: "O nata lux, from Lux Aeterna",
    subtitle: "Morten Lauridsen · Kantorei MN",
    youtubeUrl: "https://www.youtube.com/watch?v=LRirpnojhRE",
    category: "Concert Video",
    description:
      "Unaccompanied sacred lines highlighting Kantorei’s signature vocal warmth and acoustic blend.",
  },
  {
    id: "yt-opening-window",
    title: "Opening the Window",
    subtitle: "Composed by Jonathan Posthuma · Kantorei MN",
    youtubeUrl: "https://www.youtube.com/watch?v=r9KFwejGdMM",
    category: "Album & Lyric Video",
    description:
      "Expansive contemporary a cappella writing highlighting Kantorei’s hallmark vocal warmth and effortless blend.",
  },
  {
    id: "yt-poem-is-a-home",
    title: "A Poem is a Home",
    subtitle: "Music & Lyrics by Jonathan Posthuma · Kantorei MN",
    youtubeUrl: "https://www.youtube.com/watch?v=eXlT64Q5pp0",
    category: "Album & Lyric Video",
    description: "Contemporary Minnesota choral storytelling inviting deep meaning and belonging.",
  },
];
