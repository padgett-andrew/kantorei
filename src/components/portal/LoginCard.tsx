import { ArrowRight, CheckCircle2, KeyRound, Mail, RotateCw } from "lucide-react";
import { useEffect, useState } from "react";
import { sanitizeNextPath } from "../../lib/domain/utils";

interface DevPersonaOption {
  email: string;
  shortLabel: string;
}

interface Props {
  oauthError?: string;
  nextPath?: string;
  isDevPreviewAvailable?: boolean;
  devPersonas?: DevPersonaOption[];
}

const ERROR_MESSAGES: Record<string, string> = {
  oauth_not_configured:
    "Google OAuth credentials are not configured yet in .env. Use the 6-digit Email Code below (or Dev Preview Mode).",
  oauth_state_mismatch: "Your Google sign-in session expired. Please try again.",
  unverified_email: "Your Google account email must be verified.",
  not_on_roster:
    "That Google email is not currently listed as Active on the choir Roster sheet. Try your roster email below or contact the Choir Manager.",
  oauth_exchange_failed: "Could not complete Google sign-in. Please try again.",
};

const RESEND_COOLDOWN_SECONDS = 30;

export default function LoginCard({
  oauthError,
  nextPath = "/portal",
  isDevPreviewAvailable = false,
  devPersonas,
}: Props) {
  const safeNext = sanitizeNextPath(nextPath, "/portal");
  const googleAuthHref = `/api/auth/google?next=${encodeURIComponent(safeNext)}`;

  const quickEntryPersonas: DevPersonaOption[] =
    devPersonas && devPersonas.length > 0
      ? devPersonas
      : [
          { email: "alex.morgan@example.com", shortLabel: "Admin (B2)" },
          { email: "elena.rostova@example.com", shortLabel: "Sec. Leader (S1)" },
          { email: "claire.lindqvist@example.com", shortLabel: "Singer (S1)" },
        ];
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [devPreviewCode, setDevPreviewCode] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(
    oauthError ? (ERROR_MESSAGES[oauthError] ?? "Sign-in error.") : null
  );
  const [loading, setLoading] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => setResendCooldown((prev) => Math.max(0, prev - 1)), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  async function requestOtpCode() {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/otp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        message?: string;
        devPreviewCode?: string;
      };
      if (!res.ok) {
        setError(data.error ?? "Could not send login code.");
        return;
      }
      setStatusMessage(data.message ?? "Check your inbox for a 6-digit login code.");
      setDevPreviewCode(data.devPreviewCode ?? null);
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
      setStep("code");
    } catch {
      setError("Network error sending code.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSendOtp(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    await requestOtpCode();
  }

  async function handleVerifyOtp(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; redirectTo?: string };
      if (!res.ok) {
        setError(data.error ?? "Invalid or expired code.");
        return;
      }
      window.location.href = sanitizeNextPath(safeNext || data.redirectTo, "/portal");
    } catch {
      setError("Network error verifying code.");
    } finally {
      setLoading(false);
    }
  }

  async function enterDevPreview(demoEmail: string) {
    setLoading(true);
    try {
      const res = await fetch("/api/auth/dev-bypass", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: demoEmail }),
      });
      if (res.ok) {
        window.location.href = safeNext;
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="w-full rounded-sm border border-stone-200/90 bg-white p-6 sm:p-7">
      <div aria-live="polite">
        {error && (
          <div
            role="alert"
            className="mb-5 rounded-sm border-l-2 border-[#84372d] bg-[#f7ebe8] px-3.5 py-2.5 text-xs text-[#84372d] sm:text-sm"
          >
            {error}
          </div>
        )}
      </div>

      {/* Option 1: Google OAuth */}
      <a
        href={googleAuthHref}
        className="flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-sm border border-stone-300 bg-white px-4 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-navy-950 transition hover:border-navy-950 hover:bg-[#FAF7F2]"
      >
        <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="#4285F4"
            d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
          />
          <path
            fill="#34A853"
            d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
          />
          <path
            fill="#FBBC05"
            d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
          />
          <path
            fill="#EA4335"
            d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
          />
        </svg>
        Continue with Google
      </a>

      <div className="my-5 flex items-center gap-3">
        <div className="h-px flex-1 bg-stone-200" />
        <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-stone-500">
          Or any roster email
        </span>
        <div className="h-px flex-1 bg-stone-200" />
      </div>

      {/* Option 2: Stateless 6-Digit Email OTP */}
      {step === "email" ? (
        <form onSubmit={handleSendOtp} className="space-y-4">
          <div>
            <label
              htmlFor="singer-email"
              className="block text-[11px] font-semibold uppercase tracking-[0.15em] text-stone-600"
            >
              Roster Email Address
            </label>
            <div className="relative mt-1.5">
              <Mail
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-stone-400"
                aria-hidden="true"
              />
              <input
                id="singer-email"
                type="email"
                autoComplete="email"
                required
                placeholder="name@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="min-h-[44px] w-full rounded-sm border border-stone-300 bg-[#FAF7F2]/50 py-2.5 pr-4 pl-10 text-base text-navy-950 placeholder:text-stone-400 transition focus:border-navy-950 focus:bg-white focus:outline-none focus:ring-2 focus:ring-navy-950/25 sm:text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-sm bg-navy-950 px-4 py-3 text-xs font-semibold uppercase tracking-[0.16em] text-white transition hover:bg-navy-900 disabled:opacity-60"
          >
            {loading ? "Sending Code…" : "Send 6-Digit Login Code"}
            <ArrowRight className="h-3.5 w-3.5 text-copper-400" aria-hidden="true" />
          </button>
        </form>
      ) : (
        <form onSubmit={handleVerifyOtp} className="space-y-4">
          {statusMessage && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-sm bg-[#f5efe8] p-3.5 text-xs text-navy-950"
            >
              <div className="flex items-start gap-2">
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-copper-600"
                  aria-hidden="true"
                />
                <span>{statusMessage}</span>
              </div>
              {devPreviewCode && (
                <div className="mt-2.5 flex items-center justify-between gap-2 rounded-sm bg-white px-3 py-1.5">
                  <span className="text-stone-600">
                    Sandbox Code:{" "}
                    <strong className="font-mono text-sm text-navy-950">{devPreviewCode}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setCode(devPreviewCode)}
                    className="min-h-[44px] sm:min-h-[28px] cursor-pointer rounded-sm bg-[#f5efe8] px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-navy-950 hover:bg-stone-200/80"
                  >
                    Auto-fill
                  </button>
                </div>
              )}
            </div>
          )}

          <div>
            <label
              htmlFor="otp-code"
              className="block text-[11px] font-semibold uppercase tracking-[0.15em] text-stone-600"
            >
              6-Digit Code for {email}
            </label>
            <div className="relative mt-1.5">
              <KeyRound
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-stone-400"
                aria-hidden="true"
              />
              <input
                id="otp-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="\d{6}"
                maxLength={6}
                required
                placeholder="123456"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                className="min-h-[44px] w-full rounded-sm border border-stone-300 bg-[#FAF7F2]/50 py-2.5 pr-4 pl-10 font-mono text-base tracking-[0.3em] text-navy-950 placeholder:text-stone-400 transition focus:border-navy-950 focus:bg-white focus:outline-none focus:ring-2 focus:ring-navy-950/25"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading || code.length !== 6}
            className="flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-sm bg-copper-600 px-4 py-3 text-xs font-semibold uppercase tracking-[0.16em] text-white transition hover:bg-copper-700 disabled:opacity-60"
          >
            {loading ? "Verifying…" : "Verify & Open Portal"}
          </button>

          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <button
              type="button"
              disabled={loading || resendCooldown > 0}
              onClick={() => void requestOtpCode()}
              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 text-xs font-semibold text-copper-600 transition hover:text-navy-950 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
              {resendCooldown > 0 ? `Resend code in ${resendCooldown}s` : "Resend 6-digit code"}
            </button>

            <button
              type="button"
              onClick={() => {
                setStep("email");
                setCode("");
                setDevPreviewCode(null);
              }}
              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center text-xs font-medium text-stone-500 transition hover:text-navy-950"
            >
              ← Use a different email
            </button>
          </div>
        </form>
      )}

      {isDevPreviewAvailable && (
        <div className="mt-6 border-t border-stone-200/80 pt-5">
          <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.16em] text-stone-500">
            <span>Sandbox Persona Entry</span>
            <span className="text-stone-400">Local Preview</span>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {quickEntryPersonas.map((p) => (
              <button
                key={p.email}
                type="button"
                onClick={() => enterDevPreview(p.email)}
                className="min-h-[44px] flex-1 cursor-pointer rounded-sm bg-[#f5efe8] px-3 py-2 text-xs font-medium text-navy-950 transition hover:bg-[#f9efe8] hover:text-copper-600"
              >
                {p.shortLabel}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
