import { Send, X } from "lucide-react";
import type { BulletinCategory } from "../../../types/portal";

interface Props {
  draftSubject: string;
  onDraftSubjectChange: (value: string) => void;
  draftCategory: BulletinCategory;
  onDraftCategoryChange: (value: BulletinCategory) => void;
  draftBody: string;
  onDraftBodyChange: (value: string) => void;
  draftPinned: boolean;
  onDraftPinnedChange: (value: boolean) => void;
  isSubmitting: boolean;
  composeError: string | null;
  onSubmit: (e: { preventDefault: () => void }) => void;
  onClose: () => void;
}

export default function ComposeDispatchModal({
  draftSubject,
  onDraftSubjectChange,
  draftCategory,
  onDraftCategoryChange,
  draftBody,
  onDraftBodyChange,
  draftPinned,
  onDraftPinnedChange,
  isSubmitting,
  composeError,
  onSubmit,
  onClose,
}: Props) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-navy-950/60 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="compose-dispatch-title"
        className="relative z-10 max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-sm border border-stone-200 bg-[#FAF7F2] p-6 shadow-2xl sm:p-8"
      >
        <div className="flex items-start justify-between border-b border-stone-200/90 pb-4">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-copper-600">
              Ensemble Bulletin Board
            </p>
            <h2
              id="compose-dispatch-title"
              className="mt-1 font-editorial text-2xl font-medium text-navy-950 sm:text-3xl"
            >
              Post Ensemble Dispatch
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-sm text-stone-400 hover:bg-stone-200/60 hover:text-navy-950"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={onSubmit} className="mt-5 space-y-4">
          {composeError && (
            <div className="border-l-2 border-rose-500 bg-rose-50 px-4 py-2.5 text-xs text-rose-900">
              {composeError}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label
                htmlFor="dispatch-subject"
                className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-stone-700"
              >
                Subject Line
              </label>
              <input
                id="dispatch-subject"
                type="text"
                required
                value={draftSubject}
                onChange={(e) => onDraftSubjectChange(e.target.value)}
                placeholder="e.g., Quick notes for a Saturday — Sunday Rehearsal Notes"
                className="mt-1.5 min-h-[44px] sm:min-h-[38px] w-full rounded-sm border border-stone-300 bg-white px-3.5 py-2 text-base sm:text-sm text-navy-950 focus:border-copper-500 focus:outline-none focus:ring-2 focus:ring-copper-500/30"
              />
            </div>

            <div>
              <label
                htmlFor="dispatch-category"
                className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-stone-700"
              >
                Category
              </label>
              <select
                id="dispatch-category"
                value={draftCategory}
                onChange={(e) => onDraftCategoryChange(e.target.value as BulletinCategory)}
                className="mt-1.5 min-h-[44px] sm:min-h-[38px] w-full rounded-sm border border-stone-300 bg-white px-3 py-2 text-base sm:text-sm text-navy-950 focus:border-copper-500 focus:outline-none focus:ring-2 focus:ring-copper-500/30"
              >
                <option value="Rehearsal_Notes">Rehearsal Notes</option>
                <option value="Part_Assignments">Voicing &amp; Small Groups</option>
                <option value="Logistics">Venue &amp; Logistics</option>
                <option value="Announcement">Announcement</option>
                <option value="Discussion">Ensemble Thread</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="dispatch-body"
              className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-stone-700"
            >
              Message Body
            </label>
            <textarea
              id="dispatch-body"
              required
              rows={10}
              value={draftBody}
              onChange={(e) => onDraftBodyChange(e.target.value)}
              placeholder="Paste or write your message to the ensemble..."
              className="mt-1.5 w-full rounded-sm border border-stone-300 bg-white p-3.5 font-sans text-base sm:text-sm leading-relaxed text-navy-950 focus:border-copper-500 focus:outline-none focus:ring-2 focus:ring-copper-500/30"
            />
          </div>

          <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:items-center sm:justify-between">
            <label className="inline-flex min-h-[44px] sm:min-h-0 cursor-pointer items-center gap-2 text-xs font-medium text-stone-700">
              <input
                type="checkbox"
                checked={draftPinned}
                onChange={(e) => onDraftPinnedChange(e.target.checked)}
                className="h-4 w-4 rounded-xs border-stone-300 text-navy-950 focus:ring-copper-500"
              />
              <span>Pin to top of Bulletin Board &amp; Portal Overview</span>
            </label>

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] sm:min-h-[38px] cursor-pointer rounded-sm border border-stone-300 bg-white px-4 py-2 text-xs font-semibold uppercase tracking-[0.14em] text-stone-700 hover:bg-stone-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex min-h-[44px] sm:min-h-[38px] cursor-pointer items-center gap-1.5 rounded-sm bg-navy-950 px-5 py-2 text-xs font-semibold uppercase tracking-[0.16em] text-ivory-50 transition hover:bg-navy-900 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5 text-copper-400" />
                <span>{isSubmitting ? "Publishing..." : "Publish Dispatch"}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
