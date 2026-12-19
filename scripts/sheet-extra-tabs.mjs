/**
 * Additional Choir Google Sheet tab specifications imported by scripts/init-sheets.mjs.
 * Extracted into a dedicated module to shrink scripts/init-sheets.mjs below its legacy size cap.
 */
export const EXTRA_SCHEMA_TABS = {
  Messages: {
    headers: [
      "Message_ID",
      "Timestamp",
      "From_Name",
      "From_Email",
      "Subject",
      "Body_Text",
      "Category",
      "Pinned",
      "Status",
      "Thread_ID",
    ],
    sampleRows: [
      [
        "msg-2026-11-07-saturday-notes",
        "2026-11-07T16:15:00.000Z",
        "Adam Reinwald",
        "adam.reinwald@kantorei.net",
        "Quick notes for a Saturday — Sunday Rehearsal Setlist & Small Groups",
        `Hello folks,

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
        "Rehearsal_Notes",
        "TRUE",
        "Pinned",
        "thread-2026-11-07-saturday-notes",
      ],
    ],
    validations: [
      {
        column: "Category",
        options: ["Rehearsal_Notes", "Part_Assignments", "Logistics", "Announcement", "Discussion"],
        message: "Select dispatch category",
      },
      {
        column: "Pinned",
        options: ["TRUE", "FALSE"],
        message: "Pin dispatch to top of bulletin board (TRUE / FALSE)",
      },
      {
        column: "Status",
        options: ["Published", "Pinned", "Archived"],
        message: "Select dispatch visibility status",
      },
    ],
  },
  Auditions: {
    headers: [
      "Submission_ID",
      "Timestamp",
      "Name",
      "Email",
      "Phone",
      "Voice_Part",
      "Prepared_Selection",
      "Experience",
      "Status",
    ],
    sampleRows: [],
    validations: [
      {
        column: "Voice_Part",
        options: ["S", "S1", "S2", "A", "A1", "A2", "T", "T1", "T2", "B", "B1", "B2"],
        message: "Select applicant voice part",
      },
      {
        column: "Status",
        options: ["New", "Scheduled", "Auditioned", "Archived"],
        message: "Select audition inquiry status",
      },
    ],
  },
};
