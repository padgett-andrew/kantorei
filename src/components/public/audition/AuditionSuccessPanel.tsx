import { CheckCircle2, Sparkles } from "lucide-react";

interface Props {
  name: string;
  email: string;
  conductorName: string;
  confirmationEmailSent: boolean;
  onReset: () => void;
}

export default function AuditionSuccessPanel({
  name,
  email,
  conductorName,
  confirmationEmailSent,
  onReset,
}: Props) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-[320px] flex-col items-center justify-center p-6 text-center sm:p-10"
    >
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
        <CheckCircle2 className="h-8 w-8" aria-hidden="true" />
      </div>
      <h3 className="mt-4 font-editorial text-3xl font-bold text-navy-950 sm:text-4xl">
        Audition Inquiry Received
      </h3>
      <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-stone-700 sm:text-base">
        Thank you, <strong>{name}</strong>. Artistic Director {conductorName} and our section
        leaders have received your audition information and will follow up regarding upcoming
        audition calls.
      </p>
      <div className="mt-6 inline-flex items-center gap-2 rounded-sm border border-stone-200 bg-[#FAF7F2] px-4 py-2 text-xs font-medium text-stone-700">
        <Sparkles className="h-4 w-4 shrink-0 text-copper-600" aria-hidden="true" />
        <span>
          {confirmationEmailSent
            ? `A confirmation email has been sent to ${email}.`
            : `Our artistic team will follow up with you at ${email}.`}
        </span>
      </div>
      <div className="mt-7">
        <button
          type="button"
          onClick={onReset}
          className="inline-flex min-h-[44px] cursor-pointer items-center rounded-sm border border-stone-300 bg-white px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-navy-950 transition hover:border-navy-950"
        >
          Submit Another Inquiry
        </button>
      </div>
    </div>
  );
}
