import { CheckCircle2, Heart, Sparkles, Ticket } from "lucide-react";
import { useState } from "react";

export default function TicketTailorDemoCard() {
  const [passTierQty, setPassTierQty] = useState(1);
  const [addOnDonation, setAddOnDonation] = useState<number>(0);
  const [completedOrder, setCompletedOrder] = useState<string | null>(null);

  const passSubtotal = passTierQty * 65 + addOnDonation;

  return (
    <div className="rounded-2xl border border-copper-400/50 bg-white p-6 text-zinc-900 shadow-lg">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-4">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-copper-500" />
          <span className="text-xs font-bold uppercase tracking-wider text-navy-900">
            Ticket Tailor Flex-Pass Box Office (Sandbox Preview)
          </span>
        </div>
        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
          50% Nonprofit Fee Discount Active
        </span>
      </div>

      {completedOrder ? (
        <div className="mt-5 rounded-xl bg-emerald-50 p-5">
          <div className="flex items-center gap-2 font-semibold text-emerald-900">
            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
            Season Pass Issued!
          </div>
          <p className="mt-1.5 text-sm text-emerald-800">
            Your personal Pass Code is{" "}
            <code className="rounded bg-white px-2 py-0.5 font-mono font-bold text-navy-950">
              {completedOrder}
            </code>
            . Copy it and try unlocking a <strong>$0.00 Season Pass VIP</strong> seat on any concert
            card below!
          </p>
          <button
            type="button"
            onClick={() => setCompletedOrder(null)}
            className="mt-2 inline-flex min-h-[44px] sm:min-h-[32px] items-center cursor-pointer text-xs font-semibold text-emerald-900 underline"
          >
            Reset preview
          </button>
        </div>
      ) : (
        <div className="mt-5 space-y-4">
          <div className="flex items-center justify-between gap-3 rounded-xl bg-ivory-50 px-4 py-3.5">
            <div>
              <p className="font-semibold text-navy-950">
                2026–2027 All-Season Flex Pass (3 Concerts)
              </p>
              <p className="text-xs text-zinc-600">
                Includes 1 reserved VIP admission per concert cycle + priority sanctuary seating
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-bold text-navy-950">$65</span>
              <select
                aria-label="Season Pass Quantity"
                value={passTierQty}
                onChange={(e) => setPassTierQty(Number(e.target.value))}
                className="min-h-[44px] rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-base sm:text-sm font-semibold"
              >
                {[1, 2, 3, 4].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#f5efe8]/70 px-4 py-3">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-zinc-700">
              <Heart className="h-3.5 w-3.5 text-rose-600" />
              Add a tax-deductible season gift:
            </span>
            <div className="flex flex-wrap gap-1.5">
              {[0, 15, 35, 75].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setAddOnDonation(amt)}
                  className={`min-h-[44px] sm:min-h-[32px] cursor-pointer rounded-lg px-3 py-2 sm:px-2.5 sm:py-1 text-xs font-semibold transition ${
                    addOnDonation === amt
                      ? "bg-navy-900 text-white"
                      : "bg-white text-zinc-700 hover:bg-zinc-100"
                  }`}
                >
                  {amt === 0 ? "None" : `+$${amt}`}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setCompletedOrder("KANTOREI-VIP-2026")}
            className="flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-navy-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-navy-800"
          >
            <Ticket className="h-4 w-4 text-copper-400" />
            Purchase Flex Season Pass — ${passSubtotal.toFixed(2)} (Demo)
          </button>
        </div>
      )}
    </div>
  );
}
