import { getEnv } from "../env";
import { addSubscriberToMailchimp } from "./mailchimp";
import { addSubscriberToMailerLite } from "./mailerlite";

export interface NewsletterSubscriberInput {
  email: string;
  name?: string;
  source?: string;
}

export interface NewsletterSubscribeResult {
  success: boolean;
  provider: "mailerlite" | "mailchimp";
  mode: "live" | "demo" | "disabled";
  subscriberId?: string;
  error?: string;
  message?: string;
}

function isLiveSecret(raw: string): boolean {
  const trimmed = raw.trim();
  return Boolean(trimmed) && trimmed !== "DEMO" && !trimmed.startsWith("demo_");
}

/**
 * Dispatches newsletter signups to whichever email marketing provider is configured in Worker secrets:
 * - MailerLite when `MAILERLITE_API_KEY` is configured (target post-migration platform)
 * - Mailchimp when `MAILCHIMP_API_KEY` is configured (active launch platform)
 * - Safe sandbox simulation in dev when neither key is configured
 */
export async function addNewsletterSubscriber(
  input: NewsletterSubscriberInput,
  locals?: App.Locals
): Promise<NewsletterSubscribeResult> {
  const mailerLiteKey = getEnv("MAILERLITE_API_KEY", locals);
  const mailchimpKey = getEnv("MAILCHIMP_API_KEY", locals);

  if (isLiveSecret(mailerLiteKey)) {
    const res = await addSubscriberToMailerLite(input, locals);
    return { ...res, provider: "mailerlite" };
  }

  if (isLiveSecret(mailchimpKey)) {
    return addSubscriberToMailchimp(input, locals);
  }

  const demoRes = await addSubscriberToMailerLite(input, locals);
  return { ...demoRes, provider: "mailerlite" };
}
