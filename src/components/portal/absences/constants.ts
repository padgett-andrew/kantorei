export interface QuickReasonOption {
  label: string;
  text: string;
}

export interface AbsenceFeedback {
  type: "success" | "error";
  text: string;
}

export interface AbsenceRecipientsSummary {
  summaryText: string;
  formattedList: string[];
}

export const LATE_OPTIONS: QuickReasonOption[] = [
  { label: "10–15 min late", text: "Running 10–15 minutes late (traffic / commute)" },
  { label: "~30 min late", text: "Running ~30 minutes late, arriving during rehearsal" },
  { label: "Arriving by 7:30 PM", text: "Delayed, arriving by 7:30 PM" },
  { label: "Work running late", text: "Work call running late, on my way shortly" },
  { label: "Weather / Transit", text: "Delayed due to weather or transit delay" },
];

export const ABSENCE_OPTIONS: QuickReasonOption[] = [
  { label: "Illness / Vocal rest", text: "Feeling unwell / resting voice" },
  { label: "Travel / Out of town", text: "Out of town / travel conflict" },
  { label: "Work / Family conflict", text: "Work or family commitment" },
  { label: "Medical appointment", text: "Medical appointment conflict" },
];
