import { AlertCircle, CheckCircle2, Loader2, Mail, Sparkles } from "lucide-react";
import type React from "react";
import { useState } from "react";
import NewsletterBannerForm from "./newsletter/NewsletterBannerForm";
import NewsletterCompactForm from "./newsletter/NewsletterCompactForm";
import NewsletterSpotlightForm from "./newsletter/NewsletterSpotlightForm";

interface Props {
  variant?: "compact" | "card" | "banner" | "spotlight";
  source?: string;
  title?: string;
  description?: string;
  buttonText?: string;
  className?: string;
}

export default function NewsletterForm({
  variant = "compact",
  source = "Website_Footer",
  title,
  description,
  buttonText = "Join Friends of Kantorei",
  className = "",
}: Props) {
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [status, setStatus] = useState<"idle" | "submitting" | "success" | "error">("idle");
  const [errorMessage, setErrorMessage] = useState("");

  const handleSubmit = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes("@")) {
      setStatus("error");
      setErrorMessage("Please enter a valid email address.");
      return;
    }

    setStatus("submitting");
    setErrorMessage("");

    try {
      const res = await fetch("/api/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: cleanEmail,
          name: name.trim(),
          source,
          website_hp: honeypot,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        message?: string;
      };

      if (!res.ok || data.ok === false) {
        setStatus("error");
        setErrorMessage(
          data.error || "Something went wrong. Please try again or email info@kantorei.net."
        );
        return;
      }

      setStatus("success");
      setEmail("");
      setName("");
    } catch {
      setStatus("error");
      setErrorMessage("Network connection error. Please try again.");
    }
  };

  const handleReset = () => {
    setStatus("idle");
    setEmail("");
    setName("");
  };

  const sharedProps = {
    email,
    name,
    honeypot,
    status,
    errorMessage,
    title,
    description,
    buttonText,
    className,
    onEmailChange: setEmail,
    onNameChange: setName,
    onHoneypotChange: setHoneypot,
    onSubmit: handleSubmit,
    onReset: handleReset,
  };

  if (variant === "compact") {
    return <NewsletterCompactForm {...sharedProps} />;
  }

  if (variant === "banner") {
    return <NewsletterBannerForm {...sharedProps} />;
  }

  if (variant === "spotlight") {
    return <NewsletterSpotlightForm {...sharedProps} />;
  }

  // Card Variant (Optimized for Concerts Page & About Page)
  return (
    <div
      className={`rounded-2xl sm:rounded-3xl border border-stone-200 bg-white p-6 sm:p-9 shadow-sm ${className}`}
    >
      <div className="inline-flex items-center gap-2 rounded-full bg-copper-100 px-3 py-1 text-xs font-bold uppercase tracking-[0.16em] text-copper-700">
        <Sparkles className="h-3.5 w-3.5" />
        <span>Friends of Kantorei</span>
      </div>
      <h3 className="mt-3 font-editorial text-2xl font-bold text-navy-950 sm:text-3xl">
        {status === "success"
          ? "Welcome to Friends of Kantorei!"
          : title || "Never Miss a Concert Announcement"}
      </h3>
      <p className="mt-2 text-sm sm:text-base leading-relaxed text-stone-700">
        {status === "success"
          ? "Thank you for joining our patron circle. You’ll receive early box office announcements, artistic director listening guides, and recordings directly in your inbox."
          : description ||
            "Be the first to hear about upcoming season programs, early-access ticket sales, and guest artist appearances."}
      </p>

      {status === "success" ? (
        <div className="mt-6 flex flex-col sm:flex-row items-start sm:items-center gap-4 rounded-2xl bg-[#FAF7F2] p-5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 shadow-xs">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <div className="flex-1">
            <p className="text-sm font-semibold text-navy-950">You’re officially on the list!</p>
            <p className="mt-0.5 text-sm sm:text-base text-stone-700 leading-relaxed">
              We respect your privacy—instant 1-click unsubscribe anytime.
            </p>
            <button
              type="button"
              onClick={handleReset}
              className="mt-2 inline-flex min-h-[44px] sm:min-h-0 items-center cursor-pointer text-xs font-semibold text-copper-600 hover:text-navy-950 underline underline-offset-4 transition"
            >
              Sign up another email &rarr;
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-6 space-y-3.5">
          {/* Anti-spam honeypot */}
          <div className="hidden" aria-hidden="true">
            <input
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={honeypot}
              onChange={(e) => setHoneypot(e.target.value)}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your Name (optional)"
              aria-label="Your Name"
              disabled={status === "submitting"}
              className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-stone-50/50 px-4 py-3 text-base sm:text-sm text-navy-950 placeholder-stone-400 outline-hidden transition focus:border-copper-500 focus:bg-white focus:ring-1 focus:ring-copper-500 disabled:opacity-50"
            />
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-stone-400" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Your Email address"
                aria-label="Email address"
                disabled={status === "submitting"}
                className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-stone-50/50 py-3 pl-11 pr-4 text-base sm:text-sm text-navy-950 placeholder-stone-400 outline-hidden transition focus:border-copper-500 focus:bg-white focus:ring-1 focus:ring-copper-500 disabled:opacity-50"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={status === "submitting"}
            className="min-h-[44px] w-full cursor-pointer rounded-xl bg-navy-950 py-3.5 px-6 text-xs sm:text-sm font-bold uppercase tracking-wider text-white shadow-md transition hover:bg-copper-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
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

          {status === "error" && (
            <p className="flex items-center gap-1.5 text-xs sm:text-sm text-rose-600">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </p>
          )}

          <p className="text-center text-xs sm:text-sm text-stone-600">
            We respect your privacy. Instant 1-click unsubscribe anytime.
          </p>
        </form>
      )}
    </div>
  );
}
