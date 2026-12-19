import { AlertCircle, CheckCircle2, Loader2, Mail, Sparkles } from "lucide-react";
import type { NewsletterVariantProps } from "./NewsletterCompactForm";

export default function NewsletterSpotlightForm({
  email,
  name,
  honeypot,
  status,
  errorMessage,
  title,
  description,
  buttonText,
  className,
  onEmailChange,
  onNameChange,
  onHoneypotChange,
  onSubmit,
  onReset,
}: NewsletterVariantProps) {
  return (
    <div
      className={`overflow-hidden rounded-2xl border border-stone-200/90 bg-[#FAF7F2] p-6 sm:p-8 md:p-9 shadow-sm ${className}`}
    >
      <div className="inline-flex items-center gap-2 rounded-full bg-copper-100 px-3 py-1 text-xs font-bold uppercase tracking-[0.16em] text-copper-700">
        <Sparkles className="h-3.5 w-3.5" />
        <span>Friends of Kantorei</span>
      </div>
      <h2 className="mt-2 font-editorial text-2xl sm:text-3xl lg:text-4xl font-medium leading-snug tracking-tight text-navy-950">
        {title || "Stay in Touch with Kantorei"}
      </h2>
      <p className="mt-2.5 text-sm sm:text-base leading-relaxed text-stone-700 max-w-2xl">
        {description ||
          "We don't have any upcoming concerts scheduled right now. Join Friends of Kantorei to receive season announcements, recording releases, and priority ticket access."}
      </p>

      {status === "success" ? (
        <div className="mt-6 flex flex-col sm:flex-row items-start sm:items-center gap-4 rounded-xl bg-white p-5 max-w-2xl shadow-xs">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <div className="flex-1">
            <h4 className="font-editorial text-xl font-bold text-navy-950">You’re on the list!</h4>
            <p className="mt-1 text-sm text-stone-700 leading-relaxed">
              Thank you for joining Friends of Kantorei. You’ll receive season announcements,
              recording releases, and priority ticket access directly in your inbox.
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={onReset}
                className="inline-flex min-h-[44px] sm:min-h-0 items-center cursor-pointer text-xs font-semibold text-copper-600 hover:text-navy-950 underline underline-offset-4 transition"
              >
                Sign up another email
              </button>
              <a
                href="/media"
                className="inline-flex min-h-[44px] sm:min-h-0 items-center text-xs font-medium uppercase tracking-[0.14em] text-stone-600 underline decoration-stone-300 underline-offset-4 hover:text-navy-950 hover:decoration-copper-500 transition-colors"
              >
                Explore Media Library &rarr;
              </a>
            </div>
          </div>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="mt-6 space-y-3.5 max-w-2xl">
          {/* Anti-spam honeypot */}
          <div className="hidden" aria-hidden="true">
            <input
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={honeypot}
              onChange={(e) => onHoneypotChange(e.target.value)}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="text"
              value={name}
              onChange={(e) => onNameChange(e.target.value)}
              placeholder="Your Name (optional)"
              aria-label="Your Name"
              disabled={status === "submitting"}
              className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-4 py-3 text-base sm:text-sm text-navy-950 placeholder-stone-400 outline-hidden transition focus:border-copper-500 focus:bg-white focus:ring-1 focus:ring-copper-500 disabled:opacity-50"
            />
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-stone-400" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => onEmailChange(e.target.value)}
                placeholder="Your Email address"
                aria-label="Email address"
                disabled={status === "submitting"}
                className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white py-3 pl-11 pr-4 text-base sm:text-sm text-navy-950 placeholder-stone-400 outline-hidden transition focus:border-copper-500 focus:bg-white focus:ring-1 focus:ring-copper-500 disabled:opacity-50"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
            <button
              type="submit"
              disabled={status === "submitting"}
              className="min-h-[44px] cursor-pointer rounded-sm bg-copper-600 py-3 px-6 text-xs sm:text-sm font-semibold uppercase tracking-[0.14em] text-white shadow-xs transition hover:bg-copper-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {status === "submitting" ? (
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
                  <span>Joining…</span>
                </span>
              ) : (
                <span>{buttonText}</span>
              )}
            </button>
            <a
              href="/media"
              className="inline-flex min-h-[44px] sm:min-h-0 items-center justify-center text-xs sm:text-sm font-medium uppercase tracking-[0.14em] text-stone-600 underline decoration-stone-300 underline-offset-4 hover:text-navy-950 hover:decoration-copper-500 transition-colors"
            >
              Explore Media Library &rarr;
            </a>
          </div>

          <div aria-live="polite">
            {status === "error" && (
              <p
                role="alert"
                className="flex items-center gap-1.5 text-xs sm:text-sm text-rose-600"
              >
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{errorMessage}</span>
              </p>
            )}
          </div>

          <p className="text-xs sm:text-sm text-stone-600">
            We respect your privacy. Unsubscribe anytime.
          </p>
        </form>
      )}
    </div>
  );
}
