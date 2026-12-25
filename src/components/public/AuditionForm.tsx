import { AlertCircle, ExternalLink } from "lucide-react";
import type React from "react";
import { useState } from "react";
import AuditionFormFields, { type AuditionFormValues } from "./audition/AuditionFormFields";
import AuditionSuccessPanel from "./audition/AuditionSuccessPanel";

interface Props {
  choirName?: string;
  conductorName?: string;
  currentSeason?: string;
  contactEmail?: string;
  googleFormUrl?: string;
}

const INITIAL_VALUES: AuditionFormValues = {
  name: "",
  email: "",
  phone: "",
  voicePart: "S",
  preparedSelection: "",
  experience: "",
  honeypot: "",
};

export default function AuditionForm({
  choirName = "Kantorei",
  conductorName = "our Artistic Director",
  currentSeason = "Upcoming",
  contactEmail = "info@kantorei.net",
  googleFormUrl,
}: Props) {
  const [values, setValues] = useState<AuditionFormValues>(INITIAL_VALUES);
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [confirmationEmailSent, setConfirmationEmailSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function updateField<K extends keyof AuditionFormValues>(field: K, value: AuditionFormValues[K]) {
    setValues((prev) => ({ ...prev, [field]: value }));
  }

  async function handleSubmit(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auditions/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: values.name,
          email: values.email,
          phone: values.phone,
          voicePart: values.voicePart,
          preparedSelection: values.preparedSelection,
          experience: values.experience,
          website_hp: values.honeypot,
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        confirmationEmailSent?: boolean;
      };

      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Failed to submit audition inquiry.");
      }

      setConfirmationEmailSent(Boolean(data.confirmationEmailSent));
      setSubmitted(true);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Network error submitting form.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  }

  function handleReset() {
    setValues(INITIAL_VALUES);
    setSubmitted(false);
    setError(null);
  }

  return (
    <div className="overflow-hidden rounded-sm border border-stone-200/90 border-t-2 border-t-navy-950 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200/80 bg-[#FAF7F2] px-5 py-4 sm:px-8">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-copper-600">
            {currentSeason} Season · Vocal Auditions
          </p>
          <h3 className="mt-0.5 font-editorial text-2xl font-semibold text-navy-950">
            {choirName} Audition Inquiry
          </h3>
        </div>

        {googleFormUrl && (
          <a
            href={googleFormUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] sm:min-h-[34px] items-center gap-1.5 text-xs font-semibold text-stone-600 underline decoration-stone-300 underline-offset-4 transition hover:text-navy-950"
          >
            <span>Open Google Form</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        )}
      </div>

      {googleFormUrl ? (
        <div className="w-full bg-[#FAF7F2]">
          <iframe
            src={googleFormUrl}
            width="100%"
            height="720"
            className="min-h-[680px] w-full border-0"
            title={`${choirName} Audition Form`}
          >
            Loading audition form…
          </iframe>
        </div>
      ) : submitted ? (
        <AuditionSuccessPanel
          name={values.name}
          email={values.email}
          conductorName={conductorName}
          confirmationEmailSent={confirmationEmailSent}
          onReset={handleReset}
        />
      ) : (
        <div className="space-y-5 p-5 sm:p-8">
          <div aria-live="polite">
            {error && (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-sm border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900 sm:text-sm"
              >
                <AlertCircle className="h-5 w-5 shrink-0 text-rose-700" aria-hidden="true" />
                <div>
                  <p className="font-semibold">Submission Notice</p>
                  <p className="mt-0.5">{error}</p>
                </div>
              </div>
            )}
          </div>

          <AuditionFormFields
            values={values}
            loading={loading}
            onChange={updateField}
            onSubmit={handleSubmit}
          />
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-200/80 bg-[#FAF7F2] px-5 py-3.5 text-xs text-stone-600 sm:px-8">
        <span>Auditions heard by {conductorName} · No singer dues or folder fees</span>
        <span>
          Questions?{" "}
          <a
            href={`mailto:${contactEmail}`}
            className="font-semibold text-navy-950 underline decoration-copper-500 underline-offset-2 hover:text-copper-700"
          >
            {contactEmail}
          </a>
        </span>
      </div>
    </div>
  );
}
