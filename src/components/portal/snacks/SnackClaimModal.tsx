import { X } from "lucide-react";
import { formatEventDate } from "../../../lib/domain/utils";
import type { Singer } from "../../../types/portal";
import type { EventType } from "../../../types/schedule";

export type SlotNumber = 1 | 2 | 3 | 4;

export interface ClaimModalState {
  eventId: string;
  slot: SlotNumber;
  action: "claim" | "update_item";
  eventTitle: string;
  eventDate: string;
  eventType: EventType;
  initialItem: string;
}

const CONCERT_DUTY_SUGGESTIONS = [
  "Concert Setup & Stage (Early Call)",
  "Concert Strike & Teardown",
  "Box Office & Will-Call Check-in",
  "Patron Reception & Greeting",
  "Program Usher & Greeter",
  "Transport Equipment & Banners",
];

const REHEARSAL_SNACK_SUGGESTIONS = [
  "Fresh fruit (grapes, clementines, berries)",
  "Cookies or brownies (nut-free)",
  "Cheese & crackers",
  "Sparkling water or juice",
  "Pretzels, chips & salsa",
  "Room & Chair Setup (early call)",
  "End-of-Rehearsal Cleanup",
];

interface Props {
  modalState: ClaimModalState | null;
  singer: Singer;
  itemInput: string;
  onItemInputChange: (val: string) => void;
  onSubmit: () => void;
  onClose: () => void;
}

export default function SnackClaimModal({
  modalState,
  singer,
  itemInput,
  onItemInputChange,
  onSubmit,
  onClose,
}: Props) {
  if (!modalState) return null;

  const isConcertCall = modalState.eventType === "Concert" || modalState.eventType === "Dress";
  const suggestions = isConcertCall ? CONCERT_DUTY_SUGGESTIONS : REHEARSAL_SNACK_SUGGESTIONS;

  const inputLabel = isConcertCall ? "Duty or Crew Role" : "Snack Item or Custom Task";

  const placeholderText = isConcertCall
    ? "e.g. Stage Setup, Box Office Check-in, Strike…"
    : "e.g. Clementines & cheese, cookies (nut-free), sparkling water, room setup…";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <button
        type="button"
        aria-label="Close sign-up modal"
        tabIndex={-1}
        onClick={onClose}
        className="fixed inset-0 cursor-default"
      />
      <div className="relative z-10 flex w-full max-w-lg flex-col overflow-hidden rounded-sm border border-stone-300 bg-[#FAF7F2] shadow-2xl">
        {/* Modal Header */}
        <div className="flex items-start justify-between border-b border-stone-200/90 bg-white px-6 py-5">
          <div>
            <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-copper-600">
              {modalState.action === "claim"
                ? isConcertCall
                  ? "Concert Crew Signup"
                  : "Rehearsal Snack Signup"
                : "Update Commitment"}{" "}
              · Slot 0{modalState.slot}
            </span>
            <h3 className="mt-1 font-editorial text-2xl font-normal text-navy-950">
              {formatEventDate(modalState.eventDate)} — {modalState.eventTitle}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] cursor-pointer items-center justify-center rounded-sm text-stone-400 transition hover:bg-stone-100 hover:text-navy-950"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="space-y-5 p-6">
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-[0.15em] text-stone-500">
              Member
            </label>
            <div className="mt-1.5 rounded-sm bg-[#f5efe8] px-3.5 py-2.5 text-sm font-medium text-navy-950">
              {singer.name} <span className="text-stone-500">· {singer.voicePart}</span>
            </div>
          </div>

          <div>
            <label
              htmlFor="duty-item"
              className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.15em] text-stone-600"
            >
              <span>{inputLabel}</span>
              <span className="font-normal lowercase tracking-normal text-stone-400">
                Custom text welcome
              </span>
            </label>
            <input
              id="duty-item"
              type="text"
              maxLength={100}
              value={itemInput}
              onChange={(e) => onItemInputChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  onSubmit();
                }
              }}
              placeholder={placeholderText}
              className="mt-1.5 min-h-[44px] w-full rounded-sm border border-stone-300 bg-white px-3.5 py-2.5 text-base sm:text-sm text-navy-950 focus:border-navy-950 focus:outline-none focus:ring-2 focus:ring-navy-950/25"
              autoFocus
            />
            <p className="mt-1.5 text-xs text-stone-500">
              {isConcertCall
                ? "Helps concert managers and section leaders coordinate stage setup, doors, and strike."
                : "Standard rehearsal break snacks for ~45 singers. Enter your snack item or custom task."}
            </p>
          </div>

          {/* Quick suggestion chips */}
          <div>
            <span className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-stone-500">
              {isConcertCall ? "Suggested Crew Roles" : "Suggested Snack Ideas & Tasks"}
            </span>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {suggestions.map((suggestion) => {
                const isSelected = itemInput === suggestion;
                return (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => onItemInputChange(suggestion)}
                    className={`min-h-[44px] sm:min-h-[32px] cursor-pointer rounded-sm px-3 py-2 sm:px-2.5 sm:py-1 text-xs transition ${
                      isSelected
                        ? "bg-navy-950 font-medium text-white"
                        : "bg-white text-stone-700 hover:bg-[#f5efe8] hover:text-navy-950"
                    }`}
                  >
                    {suggestion}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Modal Actions */}
        <div className="flex items-center justify-end gap-2.5 border-t border-stone-200/90 bg-white px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] sm:min-h-[38px] cursor-pointer rounded-sm border border-stone-300 bg-white px-4 py-2 text-xs font-semibold uppercase tracking-[0.14em] text-stone-700 transition hover:border-navy-950 hover:text-navy-950"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onSubmit}
            className="min-h-[44px] sm:min-h-[38px] cursor-pointer rounded-sm bg-navy-950 px-5 py-2 text-xs font-semibold uppercase tracking-[0.14em] text-white transition hover:bg-navy-900"
          >
            {modalState.action === "claim" ? "Confirm Signup" : "Save Changes"}
          </button>
        </div>
      </div>
    </div>
  );
}
