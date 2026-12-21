import type { PortalConfig } from "../../types/public";

/**
 * Extracts a clean numeric phone number formatted for tel: links (E.164).
 * Gracefully handles vanity formats like "612-21-SINGS (612-217-4647)".
 */
export function cleanPhoneNumber(phone?: string): string {
  if (!phone) return "";
  // Match standard 10-digit US number anywhere in the string (e.g. within parentheses or dashes)
  const standardMatch = phone.match(
    /(?:\+?1[\s.-]?)?\(?([2-9]\d{2})\)?[\s.-]?(\d{3})[\s.-]?(\d{4})\b/
  );
  if (standardMatch) {
    return `+1${standardMatch[1]}${standardMatch[2]}${standardMatch[3]}`;
  }
  const digits = phone.replace(/[^0-9+]/g, "");
  if (!digits) return phone;
  if (digits.startsWith("+")) return digits;
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  return `+${digits}`;
}

/**
 * Interpolates dynamic tokens into copy blurbs.
 *
 * Supported tokens (case-insensitive):
 * - `{Choir_Name}`, `{choir}`
 * - `{Contact_Email}`, `{email}`
 * - `{Contact_Phone}`, `{phone}`
 * - `{Contact_Phone_Clean}`, `{phone_clean}` (clean digits for tel: links)
 * - `{Contact_Address}`, `{address}`
 * - `{Conductor_Name}`, `{conductor}`, `{artistic_director}`
 * - `{Conductor_Email}`
 * - `{Manager_Email}`
 * - Any valid key from the PortalConfig object
 */
function interpolateConfigTokens(text: string, config: Partial<PortalConfig>): string {
  if (!text || typeof text !== "string") return text;

  const choirName = config.Choir_Name || "Kantorei";
  const email = config.Contact_Email || "info@kantorei.net";
  const phone = config.Contact_Phone || "612-21-SINGS (612-217-4647)";
  const cleanPhone = cleanPhoneNumber(phone);
  const address = config.Contact_Address || "660 23rd Ave NW, Saint Paul, MN 55112";
  const conductorName = config.Conductor_Name || "Adam Reinwald";
  const conductorEmail = config.Conductor_Email || "adam.reinwald@kantorei.net";
  const managerEmail = config.Manager_Email || "";

  let result = text;

  // Pre-process tel:{Contact_Phone} and tel:{phone} to avoid unescaped parens in URLs
  result = result.replace(/tel:\{(?:Contact_Phone|phone|contact_phone)\}/gi, `tel:${cleanPhone}`);

  const tokenMap: Record<string, string> = {
    choir_name: choirName,
    choir: choirName,
    contact_email: email,
    email: email,
    contact_phone: phone,
    phone: phone,
    contact_phone_clean: cleanPhone,
    phone_clean: cleanPhone,
    contact_address: address,
    address: address,
    conductor_name: conductorName,
    conductor: conductorName,
    artistic_director: conductorName,
    conductor_email: conductorEmail,
    manager_email: managerEmail,
  };

  // Replace tokens enclosed in {curly_braces}
  result = result.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, rawKey) => {
    const lowerKey = rawKey.toLowerCase();
    const tokenVal = tokenMap[lowerKey];
    if (tokenVal !== undefined) {
      return tokenVal;
    }
    const directVal = config[rawKey];
    if (typeof directVal === "string") {
      return directVal;
    }
    return match;
  });

  return result;
}

/**
 * Iterates through all string values in a PortalConfig object and dynamically
 * interpolates dynamic tokens ({Contact_Email}, {Choir_Name}, etc.).
 */
export function interpolateAllConfig(config: PortalConfig): PortalConfig {
  const result: PortalConfig = { ...config };
  for (const [key, val] of Object.entries(result)) {
    if (typeof val === "string" && val.includes("{")) {
      result[key] = interpolateConfigTokens(val, config);
    }
  }
  return result;
}

const ALLOWED_RICH_TEXT_PROTOCOLS = new Set(["https:", "http:", "mailto:", "tel:"]);
const RICH_LINK_CLASS =
  "font-semibold text-navy-900 underline decoration-copper-500 underline-offset-4 hover:text-copper-600";

function escapeHtmlText(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function sanitizeRichTextUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed || /[\r\n\t\0]/.test(trimmed)) return null;

  // Allow safe same-origin relative paths (reject protocol-relative //, backslashes, and normalized //)
  if (trimmed.startsWith("/")) {
    if (trimmed.startsWith("//") || trimmed.includes("\\")) return null;
    try {
      const parsed = new URL(trimmed, "https://kantoreimn.org");
      if (
        parsed.origin !== "https://kantoreimn.org" ||
        !parsed.pathname.startsWith("/") ||
        parsed.pathname.startsWith("//")
      ) {
        return null;
      }
      return `${parsed.pathname}${parsed.search}${parsed.hash}`;
    } catch {
      return null;
    }
  }

  let candidate = trimmed;
  if (/^tel:/i.test(candidate)) {
    const cleaned = cleanPhoneNumber(candidate.slice(4));
    if (!cleaned) return null;
    candidate = `tel:${cleaned}`;
  }

  try {
    const parsed = new URL(candidate);
    if (!ALLOWED_RICH_TEXT_PROTOCOLS.has(parsed.protocol.toLowerCase())) {
      return null;
    }
    return candidate;
  } catch {
    return null;
  }
}

function escapeAndAutolinkPlainSegment(segment: string): string {
  const escaped = escapeHtmlText(segment);
  return escaped.replace(
    /\b([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})\b/g,
    `<a href="mailto:$1" class="${RICH_LINK_CLASS}">$1</a>`
  );
}

/**
 * Safely transforms Markdown links ([label](url)) and plain email addresses from CMS copy
 * into accessible <a> tags. HTML-escapes all untrusted input and allowlists URL schemes
 * (`https:`, `http:`, `mailto:`, `tel:`, or same-origin relative `/`) to prevent stored XSS.
 */
export function formatRichText(text: string): string {
  if (!text) return "";

  const markdownLinkRe = /\[([^\]]+)\]\(([^)]+)\)/g;
  const output: string[] = [];
  let lastIndex = 0;

  for (const match of text.matchAll(markdownLinkRe)) {
    const matchIndex = match.index ?? 0;
    if (matchIndex > lastIndex) {
      output.push(escapeAndAutolinkPlainSegment(text.slice(lastIndex, matchIndex)));
    }

    const rawLabel = match[1] ?? "";
    const rawUrl = match[2] ?? "";
    const safeUrl = sanitizeRichTextUrl(rawUrl);

    if (safeUrl) {
      output.push(
        `<a href="${escapeHtmlText(safeUrl)}" class="${RICH_LINK_CLASS}">${escapeHtmlText(rawLabel)}</a>`
      );
    } else {
      // Drop disallowed URL scheme (e.g. javascript:, data:) and render escaped label only
      output.push(escapeHtmlText(rawLabel));
    }

    lastIndex = matchIndex + match[0].length;
  }

  if (lastIndex < text.length) {
    output.push(escapeAndAutolinkPlainSegment(text.slice(lastIndex)));
  }

  return output.join("");
}
