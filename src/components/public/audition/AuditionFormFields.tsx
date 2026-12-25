import { Send } from "lucide-react";
import type React from "react";
import { formatVoicePartLabel, type VoicePart } from "../../../types/portal";

export interface AuditionFormValues {
  name: string;
  email: string;
  phone: string;
  voicePart: VoicePart;
  preparedSelection: string;
  experience: string;
  honeypot: string;
}

interface Props {
  values: AuditionFormValues;
  loading: boolean;
  onChange: <K extends keyof AuditionFormValues>(field: K, value: AuditionFormValues[K]) => void;
  onSubmit: (e: React.SyntheticEvent<HTMLFormElement>) => void;
}

const GENERAL_SECTIONS: readonly VoicePart[] = ["S", "A", "T", "B"];
const SPLIT_PARTS: readonly VoicePart[] = ["S1", "S2", "A1", "A2", "T1", "T2", "B1", "B2"];

const INPUT_CLASS =
  "mt-1 w-full rounded-sm border border-stone-300 bg-white px-3.5 py-2.5 text-base sm:text-sm text-stone-900 focus:border-navy-950 focus:outline-none focus:ring-2 focus:ring-navy-950/25";

export default function AuditionFormFields({ values, loading, onChange, onSubmit }: Props) {
  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <div className="hidden" aria-hidden="true">
        <input
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={values.honeypot}
          onChange={(e) => onChange("honeypot", e.target.value)}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="audition-name"
            className="block text-xs font-semibold uppercase tracking-[0.14em] text-navy-950"
          >
            Full Name <span className="text-rose-700">*</span>
          </label>
          <input
            id="audition-name"
            type="text"
            required
            maxLength={120}
            value={values.name}
            onChange={(e) => onChange("name", e.target.value)}
            placeholder="e.g. Maria Johnson"
            className={INPUT_CLASS}
          />
        </div>

        <div>
          <label
            htmlFor="audition-email"
            className="block text-xs font-semibold uppercase tracking-[0.14em] text-navy-950"
          >
            Email Address <span className="text-rose-700">*</span>
          </label>
          <input
            id="audition-email"
            type="email"
            required
            maxLength={254}
            value={values.email}
            onChange={(e) => onChange("email", e.target.value)}
            placeholder="singer@example.com"
            className={INPUT_CLASS}
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="audition-phone"
            className="block text-xs font-semibold uppercase tracking-[0.14em] text-navy-950"
          >
            Phone Number <span className="text-rose-700">*</span>
          </label>
          <input
            id="audition-phone"
            type="tel"
            required
            maxLength={40}
            value={values.phone}
            onChange={(e) => onChange("phone", e.target.value)}
            placeholder="612-555-0100"
            className={INPUT_CLASS}
          />
        </div>

        <div>
          <span className="block text-xs font-semibold uppercase tracking-[0.14em] text-navy-950">
            Voice Part:{" "}
            <span className="font-bold text-copper-600">
              {formatVoicePartLabel(values.voicePart)}
            </span>
          </span>
          <div className="mt-1 grid grid-cols-4 gap-1.5">
            {GENERAL_SECTIONS.map((vp) => (
              <button
                key={vp}
                type="button"
                onClick={() => onChange("voicePart", vp)}
                className={`min-h-[44px] sm:min-h-[38px] cursor-pointer rounded-sm py-2 text-xs font-semibold transition ${
                  values.voicePart.startsWith(vp)
                    ? "bg-navy-950 text-white"
                    : "border border-stone-300 bg-white text-stone-700 hover:border-navy-950 hover:text-navy-950"
                }`}
              >
                {vp}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="space-y-2 rounded-sm border border-stone-200/80 bg-[#FAF7F2] p-3">
        <span className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-stone-600">
          Voice Part Split (Optional)
        </span>
        <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-8">
          {SPLIT_PARTS.map((split) => (
            <button
              key={split}
              type="button"
              onClick={() => onChange("voicePart", split)}
              className={`min-h-[44px] sm:min-h-[34px] cursor-pointer rounded-sm py-1.5 text-xs font-semibold transition ${
                values.voicePart === split
                  ? "bg-copper-600 text-white"
                  : "border border-stone-200/90 bg-white text-stone-700 hover:border-navy-950 hover:text-navy-950"
              }`}
            >
              {split}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label
          htmlFor="audition-prepared-piece"
          className="block text-xs font-semibold uppercase tracking-[0.14em] text-navy-950"
        >
          Prepared Solo Selection <span className="text-rose-700">*</span>
        </label>
        <input
          id="audition-prepared-piece"
          type="text"
          required
          maxLength={300}
          value={values.preparedSelection}
          onChange={(e) => onChange("preparedSelection", e.target.value)}
          placeholder="e.g. Fauré – Pie Jesu, Bach aria, or traditional hymn/folk song"
          className={INPUT_CLASS}
        />
      </div>

      <div>
        <label
          htmlFor="audition-experience"
          className="block text-xs font-semibold uppercase tracking-[0.14em] text-navy-950"
        >
          Choral &amp; Vocal Background <span className="text-rose-700">*</span>
        </label>
        <textarea
          id="audition-experience"
          required
          maxLength={4000}
          rows={4}
          value={values.experience}
          onChange={(e) => onChange("experience", e.target.value)}
          placeholder="Share recent collegiate, community, or professional ensemble experience, sight-reading background, and vocal study."
          className={INPUT_CLASS}
        />
      </div>

      <button
        type="submit"
        disabled={loading}
        className="flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-sm bg-copper-600 px-6 py-3.5 text-sm font-semibold uppercase tracking-[0.14em] text-white transition hover:bg-copper-700 disabled:opacity-50"
      >
        {loading ? (
          <span>Submitting…</span>
        ) : (
          <>
            <Send className="h-4 w-4" aria-hidden="true" />
            <span>Submit Audition Inquiry</span>
          </>
        )}
      </button>
    </form>
  );
}
