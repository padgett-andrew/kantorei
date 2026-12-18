import { z } from "zod";
import type { BoardMember, ConcertEvent, GivingTier, LeadershipMember } from "../../types/public";
import { processConcertDates, resolveConcertStatus } from "./dates-concerts";
import { trimmedString } from "./schemas-portal";
import { sanitizeHeroImageUrl } from "./utils";

export const ConcertRowSchema = z
  .array(trimmedString)
  .refine((arr) => arr.length >= 7, { message: "Concert row must have at least 7 columns" })
  .refine((arr) => Boolean(arr[0] && arr[0].trim().length > 0), { message: "Missing Concert_Slug" })
  .refine((arr) => Boolean(arr[1] && arr[1].trim().length > 0), {
    message: "Missing Concert Title",
  })
  .transform((row): ConcertEvent => {
    const slug = row[0] || "";
    const title = row[1] || "";
    const datesDisplay = row[2] || "";
    const venueName = row[3] || "";
    const venueAddress = row[4] || "";
    const description = row[5] || "";
    const ttEventSeriesId = row[6] || "DEMO_SERIES_ID";
    const rawStatus = row[7] || "";
    const heroImageUrl = row[8] || "";
    const boxOfficeNote = row[9] || undefined;
    const posterImageUrl = row[10] || "";

    const { datesDisplay: processedDates, performances } = processConcertDates(
      datesDisplay,
      venueName,
      venueAddress
    );

    const status = resolveConcertStatus(rawStatus, {
      datesDisplay: processedDates || datesDisplay,
      performances,
    });

    const heroImageSanitized = sanitizeHeroImageUrl(heroImageUrl);
    const posterImageSanitized = sanitizeHeroImageUrl(posterImageUrl);

    // If only one image format is provided, fall back gracefully to the other
    const resolvedHeroImage = heroImageSanitized || posterImageSanitized;
    const resolvedPosterImage = posterImageSanitized || heroImageSanitized;

    return {
      slug,
      title,
      datesDisplay: processedDates || datesDisplay,
      venueName,
      venueAddress,
      description,
      ttEventSeriesId: ttEventSeriesId || "DEMO_SERIES_ID",
      status,
      heroImageUrl: resolvedHeroImage,
      posterImageUrl: resolvedPosterImage,
      performances: performances.length > 0 ? performances : undefined,
      boxOfficeNote: boxOfficeNote ? boxOfficeNote.trim() : undefined,
    };
  });

export const MediaRowSchema = z
  .tuple([
    trimmedString.pipe(z.string().min(1, "Missing Media_ID")),
    trimmedString.pipe(z.string().min(1, "Missing Media Title")),
    trimmedString,
    trimmedString.pipe(z.string().url("Invalid YouTube_URL")),
    trimmedString,
    trimmedString,
  ])
  .transform(([id, title, subtitle, youtubeUrl, category, description]) => ({
    id,
    title,
    subtitle,
    youtubeUrl,
    category: category || "Performance Video",
    description: description || undefined,
  }));

export const BoardMemberRowSchema = z
  .tuple([
    trimmedString.pipe(z.string().min(1, "Missing Board Member Name")),
    trimmedString.pipe(z.string().min(1, "Missing Board Member Role")),
    trimmedString,
    trimmedString,
    trimmedString,
  ])
  .transform(([name, role, rawOrder, bioNotes, rawActive]): BoardMember => {
    const order = Number(rawOrder) || 999;
    const normActive = rawActive.trim().toLowerCase();
    const active = normActive === "" || ["true", "yes", "1", "y", "active"].includes(normActive);
    return {
      name,
      role,
      order,
      bioNotes: bioNotes || undefined,
      active,
    };
  });

export const LeadershipRowSchema = z
  .tuple([
    trimmedString.pipe(z.string().min(1, "Missing Leadership Name")),
    trimmedString.pipe(z.string().min(1, "Missing Leadership Title")),
    trimmedString.pipe(z.string().min(1, "Missing Leadership Bio")),
    trimmedString,
    trimmedString,
    trimmedString,
    trimmedString,
  ])
  .transform(([name, title, bio, rawOrder, email, imageUrl, rawActive]): LeadershipMember => {
    const order = Number(rawOrder) || 999;
    const normActive = rawActive.trim().toLowerCase();
    const active = normActive === "" || ["true", "yes", "1", "y", "active"].includes(normActive);
    return {
      name,
      title,
      bio,
      order,
      email: email || undefined,
      imageUrl: sanitizeHeroImageUrl(imageUrl),
      active,
    };
  });

export const GivingTierRowSchema = z
  .tuple([
    trimmedString.pipe(z.string().min(1, "Missing Giving Tier Name")),
    trimmedString.pipe(z.string().min(1, "Missing Giving Tier Amount/Range")),
    trimmedString.pipe(z.string().min(1, "Missing Giving Tier Description")),
    trimmedString,
    trimmedString,
  ])
  .transform(([name, range, description, rawOrder, rawActive]): GivingTier => {
    const order = Number(rawOrder) || 999;
    const normActive = rawActive.trim().toLowerCase();
    const active = normActive === "" || ["true", "yes", "1", "y", "active"].includes(normActive);
    return {
      name,
      range,
      description,
      order,
      active,
    };
  });

export const SubscribeRequestSchema = z.object({
  email: z
    .string()
    .trim()
    .email("Please enter a valid email address")
    .transform((e) => e.toLowerCase()),
  name: z.string().trim().max(120, "Name is too long").optional().default(""),
  source: z.string().trim().max(80).optional().default("Website"),
  website_hp: z.string().optional().default(""), // Honeypot field for anti-spam
});
