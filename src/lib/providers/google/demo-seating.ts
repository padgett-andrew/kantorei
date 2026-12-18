import type { VoicePart } from "../../../types/portal";
import type { SeatingChart, SeatingSeat } from "../../../types/seating";

function seat(
  seatIndex: number,
  singerEmail: string,
  singerName: string,
  voicePart: VoicePart
): SeatingSeat {
  return { seatIndex, singerEmail, singerName, voicePart };
}

export const demoSeatingCharts: SeatingChart[] = [
  {
    id: "chart-2026-advent-shoreview",
    season: "2026–2027",
    concertSlug: "advent-with-kantorei",
    concertTitle: "Advent with Kantorei",
    title: "Advent with Kantorei — Shoreview Sanctuary",
    description:
      "Kantorei standard 50-member, 3-row formation at Shepherd of the Hills. Row 1: 16 seats, Row 2: 17 seats, Row 3: 17 seats with center aisle.",
    status: "Published",
    createdAt: "2026-10-15T12:00:00.000Z",
    updatedAt: "2026-11-01T15:30:00.000Z",
    rows: [
      {
        rowNumber: 1,
        name: "Row 1",
        seats: [
          seat(1, "elena.rostova@example.com", "Elena Rostova", "S1"),
          seat(2, "claire.lindqvist@example.com", "Claire Lindqvist", "S1"),
          seat(3, "hannah.bergstrom@example.com", "Hannah Bergstrom", "S1"),
          seat(4, "sarah.jenkins@example.com", "Sarah Jenkins", "S1"),
          seat(5, "emily.larson@example.com", "Emily Larson", "S1"),
          seat(6, "chloe.bennett@example.com", "Chloe Bennett", "S1"),
          seat(7, "maya.patel@example.com", "Maya Patel", "S2"),
          seat(8, "jessica.walsh@example.com", "Jessica Walsh", "S2"),
          { seatIndex: 0, isAisle: true },
          seat(9, "nora.halvorsen@example.com", "Nora Halvorsen", "A1"),
          seat(10, "nadia.okafor@example.com", "Nadia Okafor", "A1"),
          seat(11, "allison.foster@example.com", "Allison Foster", "A1"),
          seat(12, "rebecca.vance@example.com", "Rebecca Vance", "A1"),
          seat(13, "kendra.nelson@example.com", "Kendra Nelson", "A1"),
          seat(14, "tessa.sorensen@example.com", "Tessa Sorensen", "A1"),
          seat(15, "rachel.kim@example.com", "Rachel Kim", "A2"),
          seat(16, "eleanor.zhang@example.com", "Eleanor Zhang", "A2"),
        ],
      },
      {
        rowNumber: 2,
        name: "Row 2",
        seats: [
          seat(1, "megan.oconnor@example.com", "Megan O'Connor", "S2"),
          seat(2, "olivia.thorne@example.com", "Olivia Thorne", "S2"),
          seat(3, "grace.vanderwaal@example.com", "Grace Vanderwaal", "S2"),
          seat(4, "lauren.miller@example.com", "Lauren Miller", "S2"),
          seat(5, "bethany.wright@example.com", "Bethany Wright", "A2"),
          seat(6, "samantha.flores@example.com", "Samantha Flores", "A2"),
          seat(7, "danielle.cooper@example.com", "Danielle Cooper", "A2"),
          seat(8, "natalie.brooks@example.com", "Natalie Brooks", "A2"),
          { seatIndex: 0, isAisle: true },
          seat(9, "marcus.vance@example.com", "Marcus Vance", "T1"),
          seat(10, "lucas.meyer@example.com", "Lucas Meyer", "T1"),
          seat(11, "kevin.anderson@example.com", "Kevin Anderson", "T1"),
          seat(12, "peter.lindgren@example.com", "Peter Lindgren", "T1"),
          seat(13, "julian.cho@example.com", "Julian Cho", "T2"),
          seat(14, "owen.keller@example.com", "Owen Keller", "B1"),
          seat(15, "samuel.brooks@example.com", "Samuel Brooks", "B1"),
          seat(16, "benjamin.hayes@example.com", "Benjamin Hayes", "B1"),
          seat(17, "caleb.morris@example.com", "Caleb Morris", "B1"),
        ],
      },
      {
        rowNumber: 3,
        name: "Row 3",
        seats: [
          seat(1, "brian.gallagher@example.com", "Brian Gallagher", "T2"),
          seat(2, "david.evans@example.com", "David Evans", "T2"),
          seat(3, "zachary.chen@example.com", "Zachary Chen", "T2"),
          seat(4, "thomas.bradley@example.com", "Thomas Bradley", "B1"),
          seat(5, "sean.omalley@example.com", "Sean O'Malley", "B1"),
          seat(6, "gabriel.santos@example.com", "Gabriel Santos", "B2"),
          { seatIndex: 7 },
          { seatIndex: 8 },
          { seatIndex: 0, isAisle: true },
          seat(9, "alex.morgan@example.com", "Alex Morgan", "B2"),
          seat(10, "daniel.richardson@example.com", "Daniel Richardson", "B2"),
          seat(11, "eric.gustafson@example.com", "Eric Gustafson", "B2"),
          seat(12, "william.sterling@example.com", "William Sterling", "B2"),
          seat(13, "nathan.cole@example.com", "Nathan Cole", "B2"),
          seat(14, "timothy.harris@example.com", "Timothy Harris", "B2"),
          seat(15, "christopher.bell@example.com", "Christopher Bell", "B1"),
          seat(16, "patrick.murphy@example.com", "Patrick Murphy", "B1"),
          { seatIndex: 17 },
        ],
      },
    ],
  },
  {
    id: "chart-2027-spring-cathedral",
    season: "2026–2027",
    concertSlug: "spring-2027",
    concertTitle: "Voices Across Borders",
    title: "Spring 2027 — Cathedral Acoustic Blended Formation",
    description:
      "Draft mixed quartet placement for Cathedral acoustics. Testing SATB vocal blend across rows.",
    status: "Draft",
    createdAt: "2026-11-02T10:00:00.000Z",
    updatedAt: "2026-11-02T10:00:00.000Z",
    rows: [
      {
        rowNumber: 1,
        name: "Row 1",
        seats: [
          seat(1, "elena.rostova@example.com", "Elena Rostova", "S1"),
          seat(2, "nora.halvorsen@example.com", "Nora Halvorsen", "A1"),
          seat(3, "marcus.vance@example.com", "Marcus Vance", "T1"),
          seat(4, "samuel.brooks@example.com", "Samuel Brooks", "B1"),
        ],
      },
      {
        rowNumber: 2,
        name: "Row 2",
        seats: [
          seat(1, "claire.lindqvist@example.com", "Claire Lindqvist", "S1"),
          seat(2, "nadia.okafor@example.com", "Nadia Okafor", "A1"),
          seat(3, "lucas.meyer@example.com", "Lucas Meyer", "T1"),
          seat(4, "alex.morgan@example.com", "Alex Morgan", "B2"),
        ],
      },
      {
        rowNumber: 3,
        name: "Row 3",
        seats: [
          seat(1, "maya.patel@example.com", "Maya Patel", "S2"),
          seat(2, "rachel.kim@example.com", "Rachel Kim", "A2"),
          seat(3, "julian.cho@example.com", "Julian Cho", "T2"),
          seat(4, "daniel.richardson@example.com", "Daniel Richardson", "B2"),
        ],
      },
    ],
  },
];
