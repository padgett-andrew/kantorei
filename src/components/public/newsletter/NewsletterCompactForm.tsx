import { AlertCircle, CheckCircle2, Loader2, Mail } from "lucide-react";
import type React from "react";

export interface NewsletterVariantProps {
  email: string;
  name: string;
  honeypot: string;
  status: "idle" | "submitting" | "success" | "error";
  errorMessage: string;
  title?: string;
  description?: string;
  buttonText: string;
  className: string;
  onEmailChange: (value: string) => void;
  onNameChange: (value: string) => void;
  onHoneypotChange: (value: string) => void;
  onSubmit: (e: React.SyntheticEvent<HTMLFormElement>) => void;
  onReset: () => void;
}

export default function NewsletterCompactForm({
  email,
  honeypot,
  status,
  errorMessage,
  buttonText,
  className,
  onEmailChange,
  onHoneypotChange,
  onSubmit,
  onReset,
}: NewsletterVariantProps) {
  if (status === "success") {
    return (
      <div
        className={`space-y-1.5 rounded-2xl border border-white/10 bg-white/5 p-4 text-ivory-100 backdrop-blur-xs ${className}`}
      >
        <div className="flex items-start gap-3">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
            <CheckCircle2 className="h-4 w-4" />
          </div>
          <div>
            <p className="text-xs font-semibold text-white">Welcome to Friends of Kantorei!</p>
            <p className="mt-0.5 text-xs text-zinc-300 leading-relaxed">
              Thank you for subscribing. You’ll receive concert announcements and recordings
              directly in your inbox.
            </p>
            <button
              type="button"
              onClick={onReset}
              className="mt-1 inline-flex min-h-[44px] sm:min-h-0 items-center cursor-pointer text-[11px] font-semibold text-copper-300 hover:text-white underline underline-offset-4 transition"
            >
              Sign up another email
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className={`space-y-2.5 ${className}`}>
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

      <div className="relative flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="email"
            required
            value={email}
            onChange={(e) => onEmailChange(e.target.value)}
            placeholder="Enter your email"
            aria-label="Email address for Friends of Kantorei newsletter"
            disabled={status === "submitting"}
            className="min-h-[44px] w-full rounded-full border border-zinc-700 bg-navy-900/90 py-2.5 pl-10 pr-4 text-base sm:text-sm text-ivory-100 placeholder-zinc-400 shadow-inner outline-hidden transition focus:border-copper-400 focus:ring-1 focus:ring-copper-400 disabled:opacity-50"
          />
        </div>
        <button
          type="submit"
          disabled={status === "submitting"}
          className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-copper-600 px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white shadow-md transition hover:bg-copper-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {status === "submitting" ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" />
              <span>Joining…</span>
            </>
          ) : (
            <span>{buttonText}</span>
          )}
        </button>
      </div>

      <div aria-live="polite">
        {status === "error" && (
          <p role="alert" className="flex items-center gap-1.5 text-xs text-rose-300">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </p>
        )}
      </div>
    </form>
  );
}
