import { ExternalLink, X } from "lucide-react";

interface Props {
  onClose: () => void;
}

export default function BotSetupModal({ onClose }: Props) {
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
        aria-labelledby="bot-setup-title"
        className="relative z-10 max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-sm border border-stone-200 bg-[#FAF7F2] p-6 shadow-2xl sm:p-8"
      >
        <div className="flex items-start justify-between border-b border-stone-200/90 pb-4">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-copper-600">
              Zero-Database Email Ingestion
            </p>
            <h2
              id="bot-setup-title"
              className="mt-1 font-editorial text-2xl font-medium text-navy-950 sm:text-3xl"
            >
              Connecting <code className="text-xl">singers@kantorei.net</code> Bot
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

        <div className="mt-5 space-y-5 text-xs leading-relaxed text-stone-700 sm:text-sm">
          <p>
            The portal includes a ready-to-use webhook at{" "}
            <code className="rounded-xs bg-white px-1.5 py-0.5 font-mono text-xs text-navy-950 ring-1 ring-stone-200">
              POST /api/webhooks/incoming-email
            </code>{" "}
            that automatically parses emails sent to{" "}
            <strong className="font-semibold text-navy-950">singers@kantorei.net</strong> and
            appends them to the <strong className="font-semibold text-navy-950">Messages</strong>{" "}
            tab in the Choir Google Sheet.
          </p>

          <div className="space-y-3 rounded-sm bg-white/90 p-4">
            <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-copper-600">
              3-Step Setup (Cloudflare Email Routing or Google Groups)
            </h3>
            <ol className="list-decimal space-y-2.5 pl-5 text-xs sm:text-sm">
              <li>
                <strong>Create the Bot Address:</strong> In Cloudflare Dashboard →{" "}
                <em>Email → Email Routing → Email Workers</em>, route{" "}
                <code className="rounded-xs bg-[#f5efe8] px-1.5 py-0.5 font-mono text-xs text-navy-950">
                  bulletin-bot@kantorei.net
                </code>{" "}
                to forward parsed JSON (<code className="font-mono text-xs">from</code>,{" "}
                <code className="font-mono text-xs">subject</code>,{" "}
                <code className="font-mono text-xs">text</code>) to{" "}
                <code className="rounded-xs bg-[#f5efe8] px-1.5 py-0.5 font-mono text-xs text-navy-950">
                  https://kantorei.net/api/webhooks/incoming-email
                </code>{" "}
                with header{" "}
                <code className="font-mono text-xs">x-kantorei-bot-secret: YOUR_SECRET</code>.
              </li>
              <li>
                <strong>Add to Mailing List:</strong> Add{" "}
                <code className="rounded-xs bg-[#f5efe8] px-1.5 py-0.5 font-mono text-xs text-navy-950">
                  bulletin-bot@kantorei.net
                </code>{" "}
                as a member of <strong className="text-navy-950">singers@kantorei.net</strong> in
                Google Groups (set delivery to <em>All Email</em>).
              </li>
              <li>
                <strong>Zero Maintenance Moderation:</strong> Any email sent to the list appears on
                this board within seconds. Board members can pin or archive posts right from this
                page or edit rows directly in the Choir Sheet’s{" "}
                <code className="font-mono text-xs">Messages</code> tab.
              </li>
            </ol>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-200 pt-4">
            <a
              href="/portal/handbook?doc=admin-guide"
              className="inline-flex min-h-[44px] sm:min-h-[36px] items-center gap-1 text-xs font-semibold uppercase tracking-[0.14em] text-copper-600 hover:text-navy-950"
            >
              <span>Read Full Admin Operations Guide</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] sm:min-h-[38px] cursor-pointer rounded-sm bg-navy-950 px-5 py-2 text-xs font-semibold uppercase tracking-[0.15em] text-ivory-50 hover:bg-navy-900"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
