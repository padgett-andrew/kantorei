import { AlertCircle, CheckCircle2, Loader2, Mail, Sparkles } from "lucide-react";
import type { NewsletterVariantProps } from "./NewsletterCompactForm";

export default function NewsletterBannerForm({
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
      className={`relative overflow-hidden rounded-3xl border border-copper-500/20 bg-gradient-to-br from-navy-950 via-navy-900 to-navy-950 p-7 sm:p-10 text-ivory-100 shadow-xl ${className}`}
    >
      <div className="kantorei-banner-glow pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full opacity-20 blur-2xl" />

      <div className="relative grid gap-8 lg:grid-cols-12 lg:items-center">
        <div className="lg:col-span-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-copper-400/30 bg-copper-500/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.16em] text-copper-300">
            <Sparkles className="h-3 w-3" />
            <span>Patron Community</span>
          </div>
          <h3 className="mt-3 font-editorial text-2xl font-bold text-white sm:text-3xl">
            {title || "Stay in Tune with Friends of Kantorei"}
          </h3>
          <p className="mt-2 text-sm sm:text-base leading-relaxed text-zinc-200">
            {description ||
              "Join our circle of patrons, alumni, and choral enthusiasts. Get early box office access, conductor Adam Reinwald’s listening guides, and recordings delivered directly to your inbox."}
          </p>
        </div>

        <div className="lg:col-span-6">
          {status === "success" ? (
            <div className="rounded-2xl border border-white/15 bg-white/5 p-6 backdrop-blur-xs">
              <div className="flex items-start gap-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 shadow-inner">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <div>
                  <h4 className="font-editorial text-xl font-bold text-white">
                    Welcome to Friends of Kantorei!
                  </h4>
                  <p className="mt-1.5 text-sm sm:text-base leading-relaxed text-zinc-200">
                    Thank you for joining our community. You’ll receive early box office access,
                    conductor Adam Reinwald’s listening guides, and recordings delivered directly to
                    your inbox.
                  </p>
                  <button
                    type="button"
                    onClick={onReset}
                    className="mt-2 inline-flex min-h-[44px] sm:min-h-0 items-center cursor-pointer text-xs sm:text-sm font-semibold text-copper-300 hover:text-white underline underline-offset-4 transition"
                  >
                    Sign up another email &rarr;
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <form onSubmit={onSubmit} className="space-y-3">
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

              <div className="grid gap-2.5 sm:grid-cols-2">
                <input
                  type="text"
                  value={name}
                  onChange={(e) => onNameChange(e.target.value)}
                  placeholder="Your Name (optional)"
                  aria-label="Your Name"
                  disabled={status === "submitting"}
                  className="min-h-[44px] w-full rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-base sm:text-sm text-white placeholder-zinc-400 outline-hidden transition focus:border-copper-400 focus:ring-1 focus:ring-copper-400 disabled:opacity-50"
                />
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => onEmailChange(e.target.value)}
                    placeholder="Your Email address"
                    aria-label="Email address"
                    disabled={status === "submitting"}
                    className="min-h-[44px] w-full rounded-xl border border-white/15 bg-white/5 py-2.5 pl-10 pr-4 text-base sm:text-sm text-white placeholder-zinc-400 outline-hidden transition focus:border-copper-400 focus:ring-1 focus:ring-copper-400 disabled:opacity-50"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={status === "submitting"}
                className="min-h-[44px] w-full cursor-pointer rounded-xl bg-copper-600 py-3 text-xs font-bold uppercase tracking-wider text-white shadow-lg transition hover:bg-copper-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {status === "submitting" ? (
                  <span className="inline-flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
                    <span>Joining the Circle…</span>
                  </span>
                ) : (
                  <span>{buttonText}</span>
                )}
              </button>

              <div aria-live="polite">
                {status === "error" && (
                  <p role="alert" className="flex items-center gap-1.5 text-xs text-rose-300">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{errorMessage}</span>
                  </p>
                )}
              </div>

              <p className="text-center text-[11px] text-zinc-400">
                Zero spam. You can unsubscribe at any time with one click.
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
