export function generateDemoPdfBytes(title: string): Uint8Array {
  const safeTitle = title.replace(/[()\\]/g, "");
  const streamContent = [
    "BT",
    "/F1 20 Tf",
    "54 730 Td",
    `(Kantorei Rehearsal Score Edition) Tj`,
    "/F1 13 Tf",
    "0 -28 Td",
    `(${safeTitle}) Tj`,
    "/F1 10 Tf",
    "0 -24 Td",
    "(ForScore / Tablet Ready Stream - Sandbox Demo Preview) Tj",
    "0 -32 Td",
    "(Connect Repertoire_Drive_Folder_ID in Config to stream live PDFs from Google Drive.) Tj",
    "ET",
    "0.6 w",
    "54 610 m 558 610 l S",
    "54 602 m 558 602 l S",
    "54 594 m 558 594 l S",
    "54 586 m 558 586 l S",
    "54 578 m 558 578 l S",
    "54 530 m 558 530 l S",
    "54 522 m 558 522 l S",
    "54 514 m 558 514 l S",
    "54 506 m 558 506 l S",
    "54 498 m 558 498 l S",
    "54 578 m 54 610 l S",
    "306 578 m 306 610 l S",
    "558 578 m 558 610 l S",
    "54 498 m 54 530 l S",
    "306 498 m 306 530 l S",
    "558 498 m 558 530 l S",
  ].join("\n");

  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n",
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Times-Roman >>\nendobj\n",
    `5 0 obj\n<< /Length ${streamContent.length} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj;
  }
  const xrefStart = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;

  return new TextEncoder().encode(pdf);
}

export function generateDemoWavBytes(fileId: string): Uint8Array {
  const sampleRate = 22050;
  const durationSeconds = 4;
  const numSamples = sampleRate * durationSeconds;
  const dataSize = numSamples * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  const lower = fileId.toLowerCase();
  const leadFreq = lower.includes("soprano")
    ? 587.33
    : lower.includes("alto")
      ? 440.0
      : lower.includes("tenor")
        ? 369.99
        : 146.83;

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, dataSize, true);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const envelope = Math.min(1, t / 0.15) * Math.min(1, (durationSeconds - t) / 0.35);
    const lead =
      0.55 * Math.sin(2 * Math.PI * leadFreq * t) + 0.15 * Math.sin(4 * Math.PI * leadFreq * t);
    const chord =
      0.12 * Math.sin(2 * Math.PI * 293.66 * t) +
      0.1 * Math.sin(2 * Math.PI * 369.99 * t) +
      0.1 * Math.sin(2 * Math.PI * 440.0 * t);
    const sample = Math.max(-1, Math.min(1, (lead + chord) * envelope * 0.75));
    view.setInt16(44 + i * 2, Math.round(sample * 32767), true);
  }

  return new Uint8Array(buffer);
}
