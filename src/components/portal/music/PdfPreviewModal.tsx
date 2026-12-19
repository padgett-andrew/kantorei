import { Download, ExternalLink, FileText, X } from "lucide-react";
import { useEffect, useState } from "react";
import type { DriveMusicFile } from "../../../types/portal";
import Dialog from "../../ui/Dialog";
import { prettifyScoreName, streamUrl } from "./utils";

export interface PreviewPdfState {
  pieceTitle: string;
  file: DriveMusicFile;
}

interface Props {
  previewPdf: PreviewPdfState | null;
  onClose: () => void;
}

function detectTouchPdfEnvironment(): boolean {
  if (typeof window === "undefined") return false;
  const ua = navigator.userAgent || "";
  const isIosOrIpadOs =
    /iPad|iPhone|iPod/i.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isCoarseSmallViewport =
    window.matchMedia?.("(pointer: coarse)").matches && window.innerWidth < 1024;
  return isIosOrIpadOs || Boolean(isCoarseSmallViewport);
}

export default function PdfPreviewModal({ previewPdf, onClose }: Props) {
  const [preferNativeViewer, setPreferNativeViewer] = useState(false);

  useEffect(() => {
    setPreferNativeViewer(detectTouchPdfEnvironment());
  }, []);

  if (!previewPdf) return null;

  const viewHref = streamUrl(previewPdf.file, false);
  const downloadHref = streamUrl(previewPdf.file, true);
  const scoreTitle = prettifyScoreName(previewPdf.file.name);

  return (
    <Dialog
      open={Boolean(previewPdf)}
      onClose={onClose}
      labelledBy="pdf-preview-modal-title"
      panelClassName="h-[88vh] w-full max-w-5xl overflow-hidden rounded-sm border border-stone-200 bg-white shadow-2xl"
    >
      <div className="flex items-center justify-between gap-3 border-b border-stone-200 bg-[#FAF7F2] px-5 py-3.5 sm:px-6">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-copper-600">
            {previewPdf.pieceTitle}
          </p>
          <h3
            id="pdf-preview-modal-title"
            className="mt-0.5 truncate font-editorial text-xl font-semibold text-navy-950"
          >
            {scoreTitle}
          </h3>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <a
            href={downloadHref}
            className="hidden sm:inline-flex min-h-[34px] items-center gap-1.5 rounded-sm border border-stone-300 bg-white px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-navy-950 transition hover:border-navy-950"
          >
            <Download className="h-3.5 w-3.5 text-copper-600" aria-hidden="true" />
            Download PDF
          </a>
          <a
            href={viewHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] sm:min-h-[34px] items-center gap-1.5 rounded-sm bg-navy-950 px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-white transition hover:bg-navy-900"
          >
            <span>Open Tab</span>
            <ExternalLink className="h-3 w-3 text-copper-300" aria-hidden="true" />
          </a>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close score preview"
            className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] cursor-pointer items-center justify-center rounded-sm text-stone-500 transition hover:bg-[#f5efe8] hover:text-navy-950"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {preferNativeViewer ? (
        <div className="flex flex-1 flex-col items-center justify-center bg-[#FAF7F2] px-6 py-10 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-copper-100 text-copper-700">
            <FileText className="h-7 w-7" aria-hidden="true" />
          </div>
          <h4 className="mt-4 font-editorial text-2xl font-semibold text-navy-950">
            Open Full Multi-Page Score
          </h4>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-stone-600">
            Mobile and tablet browsers restrict scrolling inside embedded PDF frames. Open this
            score in your device&apos;s native PDF viewer for smooth page turns, pinch-to-zoom, and{" "}
            <strong>Share &rarr; forScore / Books</strong>.
          </p>
          <div className="mt-6 flex w-full max-w-sm flex-col gap-3">
            <a
              href={viewHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-sm bg-copper-600 px-5 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-white shadow-xs transition hover:bg-copper-700"
            >
              <span>Open Score in New Tab</span>
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </a>
            <a
              href={downloadHref}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-sm border border-stone-300 bg-white px-5 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-navy-950 transition hover:border-navy-950"
            >
              <Download className="h-4 w-4 text-copper-600" aria-hidden="true" />
              <span>Download PDF Copy</span>
            </a>
          </div>
        </div>
      ) : (
        <iframe
          title={previewPdf.file.name}
          src={viewHref}
          className="h-full w-full flex-1 bg-stone-100"
        />
      )}
    </Dialog>
  );
}
