import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sheetMocks = vi.hoisted(() => ({
  readSheetValues: vi.fn(),
  writeSheetValues: vi.fn(),
  appendSheetValues: vi.fn(),
}));

vi.mock("../src/lib/providers/google/client", async () => {
  const actual = await vi.importActual<typeof import("../src/lib/providers/google/client")>(
    "../src/lib/providers/google/client"
  );
  return {
    ...actual,
    readSheetValues: sheetMocks.readSheetValues,
    writeSheetValues: sheetMocks.writeSheetValues,
    appendSheetValues: sheetMocks.appendSheetValues,
  };
});

import { clearMemoryCache } from "../src/lib/cache";
import {
  buildBulletinSenderRoles,
  filterDirectoryRoster,
  formatDevPersonaLabel,
  formatRosterSenderRole,
  resolveBulletinSenderRole,
} from "../src/lib/domain/portal-privacy";
import { ConflictError, NotFoundError } from "../src/lib/providers/google/client";
import { demoStore } from "../src/lib/providers/google/demo-store";
import { upsertRosterSinger } from "../src/lib/providers/google/mutations-roster-schedule";
import { GET as messagesGet } from "../src/pages/api/messages";
import { POST as rosterPost, PUT as rosterPut } from "../src/pages/api/roster";
import type { BulletinMessage, Singer } from "../src/types/portal";
import type { LeadershipMember } from "../src/types/public";

const ROOT_DIR = path.resolve(import.meta.dirname, "..");

const ADMIN_CALLER: Singer = {
  email: "director@example.com",
  name: "Jordan Mercer",
  voicePart: "",
  sectionGroup: "",
  role: "Admin",
  phone: "",
  active: true,
  status: "Active",
};

const SINGER_CALLER: Singer = {
  email: "claire.lindqvist@example.com",
  name: "Claire Lindqvist",
  voicePart: "S1",
  sectionGroup: "Soprano",
  role: "Singer",
  phone: "",
  active: true,
  status: "Active",
};

function makeLiveLocals(singer?: Singer): App.Locals {
  return {
    requestOrigin: "https://kantorei.net",
    env: {
      ENVIRONMENT: "production",
      GOOGLE_SHEET_ID: "1LiveSheetIdExample123456",
      GOOGLE_SERVICE_ACCOUNT_EMAIL: "bot@example.iam.gserviceaccount.com",
      GOOGLE_PRIVATE_KEY: "FAKE_KEY",
    },
    ...(singer ? { singer } : {}),
  } as unknown as App.Locals;
}

function makeSandboxLocals(singer?: Singer): App.Locals {
  return {
    requestOrigin: "http://localhost:4321",
    env: {
      ENVIRONMENT: "development",
      GOOGLE_SHEET_ID: "DEMO",
    },
    ...(singer ? { singer } : {}),
  } as unknown as App.Locals;
}

describe("Phase 0 — Portal Privacy, Access Revocation & Display Fixes", () => {
  let originalDemoRoster: Singer[];

  beforeEach(() => {
    vi.clearAllMocks();
    clearMemoryCache();
    originalDemoRoster = demoStore.roster.map((s) => ({ ...s }));
  });

  afterEach(() => {
    demoStore.roster = originalDemoRoster;
    vi.restoreAllMocks();
  });

  describe("1. Directory Inactive Former-Member Privacy (P0)", () => {
    const mixedRoster: Singer[] = [
      {
        email: "active.singer@example.com",
        name: "Active Singer",
        voicePart: "S1",
        sectionGroup: "Soprano",
        role: "Singer",
        phone: "612-555-0101",
        active: true,
        status: "Active",
      },
      {
        email: "leave.singer@example.com",
        name: "Leave Singer",
        voicePart: "A1",
        sectionGroup: "Alto",
        role: "Singer",
        phone: "612-555-0102",
        active: false,
        status: "On_Leave",
      },
      {
        email: "former.singer@example.com",
        name: "Former Singer",
        voicePart: "T1",
        sectionGroup: "Tenor",
        role: "Singer",
        phone: "612-555-0199",
        active: false,
        status: "Inactive",
      },
    ];

    it("strips Inactive former singers server-side for non-admins while keeping Active and On_Leave members", () => {
      const nonAdminView = filterDirectoryRoster(mixedRoster, false);
      expect(nonAdminView.map((s) => s.email)).toEqual([
        "active.singer@example.com",
        "leave.singer@example.com",
      ]);
      expect(JSON.stringify(nonAdminView)).not.toContain("former.singer@example.com");
      expect(JSON.stringify(nonAdminView)).not.toContain("612-555-0199");
    });

    it("retains Inactive members for Admin roster management", () => {
      const adminView = filterDirectoryRoster(mixedRoster, true);
      expect(adminView).toHaveLength(3);
      expect(adminView.some((s) => s.status === "Inactive")).toBe(true);
    });

    it("wires server-side filterDirectoryRoster into src/pages/portal/directory.astro", () => {
      const src = fs.readFileSync(path.join(ROOT_DIR, "src/pages/portal/directory.astro"), "utf8");
      expect(src).toContain("filterDirectoryRoster");
      expect(src).toContain("initialRoster={visibleRoster}");
      expect(src).not.toContain("initialRoster={roster}");
    });
  });

  describe("2. Bulletin Board Minimal Server-Side senderRoles & Zero Hardcoded Leadership Names (P0)", () => {
    const leadership: LeadershipMember[] = [
      {
        name: "Jordan Mercer",
        title: "Artistic & Executive Director",
        bio: "Director bio",
        order: 1,
        email: "director@example.com",
        active: true,
      },
      {
        name: "Taylor Brooks",
        title: "Assistant Conductor",
        bio: "Assistant bio",
        order: 2,
        active: true,
      },
      {
        name: "Former Leader",
        title: "Emeritus",
        bio: "Inactive entry",
        order: 3,
        email: "former.leader@example.com",
        active: false,
      },
    ];

    const roster: Singer[] = [
      ADMIN_CALLER,
      {
        email: "elena.rostova@example.com",
        name: "Elena Rostova",
        voicePart: "S1",
        sectionGroup: "Soprano",
        role: "Section_Leader",
        phone: "612-555-0101",
        active: true,
        status: "Active",
      },
      {
        email: "claire.lindqvist@example.com",
        name: "Claire Lindqvist",
        voicePart: "S1",
        sectionGroup: "Soprano",
        role: "Singer",
        phone: "612-555-0144",
        active: true,
        status: "Active",
      },
      {
        email: "private.inactive@example.com",
        name: "Private Former Member",
        voicePart: "B2",
        sectionGroup: "Bass",
        role: "Singer",
        phone: "612-555-0188",
        active: false,
        status: "Inactive",
      },
    ];

    const messages: BulletinMessage[] = [
      {
        id: "msg-1",
        timestamp: "2026-11-01T12:00:00Z",
        fromName: "Jordan Mercer",
        fromEmail: "director@example.com",
        subject: "Director Notes",
        bodyText: "Rehearsal plan",
        category: "Rehearsal_Notes",
        pinned: true,
        status: "Pinned",
      },
      {
        id: "msg-2",
        timestamp: "2026-11-02T12:00:00Z",
        fromName: "Taylor Brooks",
        fromEmail: "singers@kantorei.net",
        subject: "Warmups",
        bodyText: "Warmup order",
        category: "Rehearsal_Notes",
        pinned: false,
        status: "Published",
      },
      {
        id: "msg-3",
        timestamp: "2026-11-03T12:00:00Z",
        fromName: "Elena Rostova",
        fromEmail: "elena.rostova@example.com",
        subject: "Soprano Sectional",
        bodyText: "Bring pencils",
        category: "Logistics",
        pinned: false,
        status: "Published",
      },
      {
        id: "msg-4",
        timestamp: "2026-11-04T12:00:00Z",
        fromName: "Claire Lindqvist",
        fromEmail: "claire.lindqvist@example.com",
        subject: "Carpool",
        bodyText: "Anyone driving?",
        category: "Discussion",
        pinned: false,
        status: "Published",
      },
      {
        id: "msg-5",
        timestamp: "2026-11-05T12:00:00Z",
        fromName: "Guest Accompanist",
        fromEmail: "guest@example.org",
        subject: "Dress Rehearsal",
        bodyText: "See you Sunday",
        category: "Announcement",
        pinned: false,
        status: "Published",
      },
    ];

    it("computes minimal message-ID-keyed senderRoles from Leadership + Roster without leaking unreferenced roster PII", () => {
      const roles = buildBulletinSenderRoles(messages, roster, leadership);
      expect(roles).toEqual({
        "msg-1": "Artistic & Executive Director",
        "msg-2": "Assistant Conductor",
        "msg-3": "Soprano Section Leader",
        "msg-4": "Soprano · S1",
        "msg-5": "Kantorei Mailing List",
      });

      const serialized = JSON.stringify(roles);
      expect(serialized).not.toContain("private.inactive@example.com");
      expect(serialized).not.toContain("612-555-0188");
      expect(serialized).not.toContain("612-555-0144");
      expect(serialized).not.toContain("elena.rostova@example.com");
    });

    it("handles staff Admin without leadership entry and singers without voicePart cleanly", () => {
      expect(
        resolveBulletinSenderRole(
          { fromEmail: "director@example.com", fromName: "Jordan Mercer" },
          roster,
          []
        )
      ).toBe("Managing Director / Board");

      expect(formatRosterSenderRole({ role: "Singer", sectionGroup: "", voicePart: "" })).toBe(
        "Ensemble Member"
      );
      expect(
        formatRosterSenderRole({ role: "Section_Leader", sectionGroup: "", voicePart: "" })
      ).toBe("Section Leader");
    });

    it("drops the roster prop from messages.astro and removes hardcoded leadership names from BulletinBoard.tsx", () => {
      const messagesPageSrc = fs.readFileSync(
        path.join(ROOT_DIR, "src/pages/portal/messages.astro"),
        "utf8"
      );
      expect(messagesPageSrc).toContain("buildBulletinSenderRoles");
      expect(messagesPageSrc).toContain("senderRoles={senderRoles}");
      expect(messagesPageSrc).not.toMatch(/\broster=\{roster\}/);

      const boardSrc = fs.readFileSync(
        path.join(ROOT_DIR, "src/components/portal/BulletinBoard.tsx"),
        "utf8"
      );
      expect(boardSrc).toContain("senderRoles: Record<string, string>");
      expect(boardSrc).not.toMatch(/\broster\s*:\s*Singer\[\]/);
      expect(boardSrc.toLowerCase()).not.toContain("adam reinwald");
      expect(boardSrc.toLowerCase()).not.toContain("tony rangel");
    });

    it("returns senderRoles without exposing roster in GET /api/messages", async () => {
      const res = await messagesGet({
        locals: makeSandboxLocals(SINGER_CALLER),
      } as unknown as Parameters<typeof messagesGet>[0]);
      expect(res.status).toBe(200);
      const data = (await res.json()) as {
        messages: BulletinMessage[];
        senderRoles: Record<string, string>;
        roster?: unknown;
      };
      expect(data.roster).toBeUndefined();
      expect(data.messages.length).toBeGreaterThan(0);
      expect(Object.keys(data.senderRoles)).toEqual(data.messages.map((m) => m.id));
    });
  });

  describe("3. Roster originalEmail In-Place Updates & Revocation Integrity (P0)", () => {
    it("updates an existing singer's email in place on Google Sheets via PUT /api/roster without leaving the old email active or appending duplicates", async () => {
      const locals = makeLiveLocals(ADMIN_CALLER);
      sheetMocks.readSheetValues.mockResolvedValueOnce([
        ["director@example.com", "Jordan Mercer", "", "", "Admin", "", "Active"],
        [
          "old.singer@example.com",
          "Elena Rostova",
          "S1",
          "Soprano",
          "Section_Leader",
          "612-555-0101",
          "Active",
        ],
        ["other.singer@example.com", "Claire Lindqvist", "S1", "Soprano", "Singer", "", "Active"],
      ]);
      sheetMocks.writeSheetValues.mockResolvedValueOnce(undefined);

      const res = await rosterPut({
        request: new Request("https://kantorei.net/api/roster", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            originalEmail: "OLD.SINGER@example.com",
            email: "new.singer@example.com",
            name: "Elena Rostova",
            voicePart: "S1",
            sectionGroup: "Soprano",
            role: "Section_Leader",
            phone: "612-555-0101",
            status: "Active",
          }),
        }),
        locals,
      } as unknown as Parameters<typeof rosterPut>[0]);

      expect(res.status).toBe(200);
      const body = (await res.json()) as { ok: boolean; singer: Singer };
      expect(body.ok).toBe(true);
      expect(body.singer.email).toBe("new.singer@example.com");

      // Row index 1 in A2:G corresponds to sheet row 3
      expect(sheetMocks.writeSheetValues).toHaveBeenCalledTimes(1);
      expect(sheetMocks.writeSheetValues).toHaveBeenCalledWith(
        "Roster!A3:G3",
        [
          [
            "new.singer@example.com",
            "Elena Rostova",
            "S1",
            "Soprano",
            "Section_Leader",
            "612-555-0101",
            "Active",
          ],
        ],
        locals
      );
      expect(sheetMocks.appendSheetValues).not.toHaveBeenCalled();
    });

    it("returns 404 NotFoundError when PUT /api/roster targets a nonexistent originalEmail instead of appending", async () => {
      const locals = makeLiveLocals(ADMIN_CALLER);
      sheetMocks.readSheetValues.mockResolvedValueOnce([
        ["director@example.com", "Jordan Mercer", "", "", "Admin", "", "Active"],
      ]);

      const res = await rosterPut({
        request: new Request("https://kantorei.net/api/roster", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            originalEmail: "missing.singer@example.com",
            email: "new.email@example.com",
            name: "Ghost Singer",
            voicePart: "S1",
            role: "Singer",
            phone: "",
            status: "Active",
          }),
        }),
        locals,
      } as unknown as Parameters<typeof rosterPut>[0]);

      expect(res.status).toBe(404);
      expect(sheetMocks.writeSheetValues).not.toHaveBeenCalled();
      expect(sheetMocks.appendSheetValues).not.toHaveBeenCalled();
    });

    it("returns 409 ConflictError when renaming a singer's email to another existing member's email", async () => {
      const locals = makeLiveLocals(ADMIN_CALLER);
      sheetMocks.readSheetValues.mockResolvedValueOnce([
        ["singer.a@example.com", "Singer A", "S1", "Soprano", "Singer", "", "Active"],
        ["singer.b@example.com", "Singer B", "A1", "Alto", "Singer", "", "Active"],
      ]);

      const res = await rosterPut({
        request: new Request("https://kantorei.net/api/roster", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            originalEmail: "singer.a@example.com",
            email: "singer.b@example.com",
            name: "Singer A",
            voicePart: "S1",
            role: "Singer",
            phone: "",
            status: "Active",
          }),
        }),
        locals,
      } as unknown as Parameters<typeof rosterPut>[0]);

      expect(res.status).toBe(409);
      expect(sheetMocks.writeSheetValues).not.toHaveBeenCalled();
      expect(sheetMocks.appendSheetValues).not.toHaveBeenCalled();
    });

    it("allows updating staff/admin members with empty voicePart and sectionGroup and rejects non-admin mutations", async () => {
      const locals = makeLiveLocals(ADMIN_CALLER);
      sheetMocks.readSheetValues.mockResolvedValueOnce([
        ["director@example.com", "Jordan Mercer", "", "", "Admin", "", "Active"],
      ]);
      sheetMocks.writeSheetValues.mockResolvedValueOnce(undefined);

      const okRes = await rosterPut({
        request: new Request("https://kantorei.net/api/roster", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            originalEmail: "director@example.com",
            email: "director@example.com",
            name: "Jordan Mercer",
            voicePart: "",
            sectionGroup: "",
            role: "Admin",
            phone: "",
            status: "Active",
          }),
        }),
        locals,
      } as unknown as Parameters<typeof rosterPut>[0]);
      expect(okRes.status).toBe(200);

      const forbiddenRes = await rosterPut({
        request: new Request("https://kantorei.net/api/roster", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            originalEmail: "director@example.com",
            email: "attacker@example.com",
            name: "Attacker",
            role: "Admin",
          }),
        }),
        locals: makeLiveLocals(SINGER_CALLER),
      } as unknown as Parameters<typeof rosterPut>[0]);
      expect(forbiddenRes.status).toBe(403);
    });

    it("rejects duplicate emails on POST /api/roster with 409", async () => {
      const locals = makeLiveLocals(ADMIN_CALLER);
      sheetMocks.readSheetValues.mockResolvedValueOnce([
        ["existing@example.com", "Existing", "S1", "Soprano", "Singer", "", "Active"],
      ]);

      const res = await rosterPost({
        request: new Request("https://kantorei.net/api/roster", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: "EXISTING@example.com",
            name: "Duplicate",
            voicePart: "S1",
            role: "Singer",
          }),
        }),
        locals,
      } as unknown as Parameters<typeof rosterPost>[0]);

      expect(res.status).toBe(409);
      expect(sheetMocks.appendSheetValues).not.toHaveBeenCalled();
    });

    it("enforces in-place email rename, NotFoundError, and ConflictError in sandbox demoStore mode", async () => {
      const locals = makeSandboxLocals(ADMIN_CALLER);
      const beforeCount = demoStore.roster.length;

      const updated = await upsertRosterSinger({
        singer: {
          email: "elena.updated@example.com",
          name: "Elena Rostova",
          voicePart: "S1",
          sectionGroup: "Soprano",
          role: "Section_Leader",
          phone: "612-555-0101",
          active: true,
          status: "Active",
        },
        mode: "update",
        originalEmail: "elena.rostova@example.com",
        locals,
      });

      expect(updated.email).toBe("elena.updated@example.com");
      expect(demoStore.roster).toHaveLength(beforeCount);
      expect(demoStore.roster.some((s) => s.email === "elena.rostova@example.com")).toBe(false);
      expect(demoStore.roster.filter((s) => s.email === "elena.updated@example.com")).toHaveLength(
        1
      );

      await expect(
        upsertRosterSinger({
          singer: { ...updated, email: "nobody@example.com" },
          mode: "update",
          originalEmail: "nonexistent@example.com",
          locals,
        })
      ).rejects.toBeInstanceOf(NotFoundError);

      await expect(
        upsertRosterSinger({
          singer: { ...updated, email: "claire.lindqvist@example.com" },
          mode: "update",
          originalEmail: "elena.updated@example.com",
          locals,
        })
      ).rejects.toBeInstanceOf(ConflictError);
    });

    it("enables email editing in MemberModal and passes originalEmail from RosterDirectory", () => {
      const modalSrc = fs.readFileSync(
        path.join(ROOT_DIR, "src/components/portal/admin/MemberModal.tsx"),
        "utf8"
      );
      expect(modalSrc).not.toContain('disabled={mode === "update"}');

      const dirSrc = fs.readFileSync(
        path.join(ROOT_DIR, "src/components/portal/RosterDirectory.tsx"),
        "utf8"
      );
      expect(dirSrc).toContain("originalEmail: editingOriginalEmail || memberFormState.email");
    });
  });

  describe("4. Portal Display Glitches & Root MIT License", () => {
    it("omits stray separator in dev persona labels when voicePart is empty", () => {
      expect(formatDevPersonaLabel({ name: "Jordan Mercer", voicePart: "", role: "Admin" })).toBe(
        "Jordan Mercer (Admin)"
      );
      expect(
        formatDevPersonaLabel({
          name: "Elena Rostova",
          voicePart: "S1",
          role: "Section_Leader",
        })
      ).toBe("Elena Rostova (S1 · Section Leader)");
      expect(
        formatDevPersonaLabel({ name: "Claire Lindqvist", voicePart: "S1", role: "Singer" })
      ).toBe("Claire Lindqvist (S1 · Singer)");
    });

    it("passes strict Admin-only isAdmin flag to MobileBottomNav and guards empty voicePart in MusicLibrary", () => {
      const layoutSrc = fs.readFileSync(
        path.join(ROOT_DIR, "src/layouts/PortalLayout.astro"),
        "utf8"
      );
      expect(layoutSrc).toContain("formatDevPersonaLabel(s)");
      expect(layoutSrc).not.toContain(
        "isAdmin={singer.role === 'Admin' || singer.role === 'Section_Leader'}"
      );
      expect(layoutSrc).toMatch(/<MobileBottomNav[\s\S]*?isAdmin=\{isAdmin\}/);

      const musicSrc = fs.readFileSync(
        path.join(ROOT_DIR, "src/components/portal/MusicLibrary.tsx"),
        "utf8"
      );
      expect(musicSrc).toContain("const hasVoicePart = Boolean(singer.voicePart?.trim())");
      expect(musicSrc).toContain("{hasVoicePart && (");

      const docModalSrc = fs.readFileSync(
        path.join(ROOT_DIR, "src/components/portal/music/DocMarkingsModal.tsx"),
        "utf8"
      );
      expect(docModalSrc).toContain("{singer.voicePart && (");
    });

    it("includes a root MIT LICENSE file for 2026 Andrew Padgett", () => {
      const license = fs.readFileSync(path.join(ROOT_DIR, "LICENSE"), "utf8");
      expect(license).toContain("MIT License");
      expect(license).toContain("Copyright (c) 2026 Andrew Padgett");
    });
  });
});
