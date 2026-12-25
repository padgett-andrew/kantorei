import { ArrowLeft } from "lucide-react";
import { useState } from "react";

interface DemoPersonaOption {
  email: string;
  label: string;
}

interface Props {
  currentEmail?: string;
  personas: readonly DemoPersonaOption[];
  showPortalLink?: boolean;
}

export default function DemoPersonaBar({ currentEmail, personas, showPortalLink = false }: Props) {
  const [switching, setSwitching] = useState(false);

  async function handleSelectRole(email: string) {
    if (switching) return;
    if (email === currentEmail && !showPortalLink) return;
    setSwitching(true);
    try {
      const res = await fetch("/api/auth/demo-persona", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      if (res.ok) {
        if (showPortalLink) {
          window.location.href = "/portal";
        } else {
          window.location.reload();
        }
      }
    } finally {
      setSwitching(false);
    }
  }

  return (
    <aside
      aria-label="Interactive Singer Portal Demo Controls"
      className="border-b border-stone-300/80 bg-[#f5efe8] text-stone-700"
    >
      <div className="mx-auto flex min-h-[36px] max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-1 text-xs sm:px-8 sm:py-0">
        <div className="flex flex-wrap items-center gap-2">
          <a
            href="https://apadgett.com/projects/kantorei"
            className="inline-flex min-h-[44px] sm:min-h-[36px] items-center gap-1 font-medium text-navy-950 transition hover:text-copper-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-copper-600 rounded-xs"
          >
            <ArrowLeft className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>apadgett.com</span>
          </a>
          <span className="text-stone-400" aria-hidden="true">
            ·
          </span>
          <span className="font-medium text-stone-700">Singer Portal Demo</span>
          {showPortalLink && (
            <>
              <span className="text-stone-400" aria-hidden="true">
                ·
              </span>
              <a
                href="/portal"
                className="inline-flex min-h-[44px] sm:min-h-[36px] items-center font-semibold text-copper-700 underline decoration-copper-500/60 underline-offset-4 transition hover:text-navy-950"
              >
                Open Portal
              </a>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Demo role">
          {personas.map((persona) => {
            const isActive = persona.email === currentEmail;
            return (
              <button
                key={persona.email}
                type="button"
                disabled={switching}
                aria-pressed={isActive}
                onClick={() => handleSelectRole(persona.email)}
                className={`inline-flex min-h-[44px] sm:min-h-[26px] cursor-pointer items-center rounded-xs px-2.5 py-1 sm:py-0.5 text-[11px] font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-copper-600 disabled:opacity-60 ${
                  isActive
                    ? "bg-navy-950 text-white"
                    : "border border-stone-300/90 bg-white/85 text-stone-700 hover:border-navy-950 hover:text-navy-950"
                }`}
              >
                {persona.label}
              </button>
            );
          })}
        </div>
      </div>
    </aside>
  );
}
