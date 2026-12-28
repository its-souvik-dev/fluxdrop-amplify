"use client";
import { useState } from "react";
import { Progress, Segmented, Slider } from "@/components/ui/controls";
import { useJobWorker } from "@/hooks/use-job-worker";
import type { PdfJob } from "@/types/pdf";
import { plural, splitName } from "@/utils/format";
import { pdfWorker } from "@/workers/create";
import { FileList } from "../shared/file-list";
import { FilePicker } from "../shared/file-picker";
import { ResultActions } from "../shared/result-actions";
import { Workbench } from "../shared/tool-page";
import { useToolFiles } from "../shared/use-tool-files";

export function MergePdfTool() {
  const tool = useToolFiles(["pdf"]);
  const worker = useJobWorker<PdfJob, Blob[]>(pdfWorker);
  const [progress, setProgress] = useState<number | null>(null);
  if (!tool.files.length) return <FilePicker tool={tool} accept="application/pdf,.pdf" what="PDFs" />;
  const enough = tool.files.length > 1;
  return (
    <Workbench
      controls={
        <>
          <p className="text-lg">{enough ? `${plural(tool.files.length, "PDF")} will be joined from top to bottom.` : "Add at least one more PDF to join."}</p>
          {progress !== null && <Progress value={progress} label="Merging" />}
          <ResultActions label="Save merged PDF" disabled={!enough} prepare={async () => {
            setProgress(0);
            try {
              const [blob] = await worker.run({ op: "merge", files: tool.files.map((f) => f.file) }, setProgress);
              return [{ blob: blob!, name: `${splitName(tool.files[0]!.file.name)[0]}-merged.pdf` }];
            } finally { setProgress(null); }
          }} />
          <p className="text-sm text-soft">Bookmarks aren’t carried over, and digital signatures won’t stay valid.</p>
        </>
      }
    >
      <FileList files={tool.files} remove={tool.remove} move={tool.move} />
      <div className="mt-4"><FilePicker tool={tool} accept="application/pdf,.pdf" what="PDFs" compact /></div>
    </Workbench>
  );
}

export function ImagesToPdfTool() {
  const tool = useToolFiles(["image"]);
  const worker = useJobWorker<PdfJob, Blob[]>(pdfWorker);
  const [size, setSize] = useState<"fit" | "a4" | "letter">("a4");
  const [margin, setMargin] = useState(24);
  const [progress, setProgress] = useState<number | null>(null);
  if (!tool.files.length) return <FilePicker tool={tool} accept="image/*" what="images" />;
  return (
    <Workbench
      controls={
        <>
          <Segmented label="Page size" value={size} onChange={setSize} options={[{ value: "a4", label: "A4" }, { value: "letter", label: "Letter" }, { value: "fit", label: "Fit image" }]} />
          <Slider label="Margin" value={margin} onChange={setMargin} min={0} max={72} step={6} format={(v) => `${Math.round((v / 72) * 25.4)} mm`} />
          {progress !== null && <Progress value={progress} label="Making PDF" />}
          <ResultActions label="Save PDF" prepare={async () => {
            setProgress(0);
            try {
              const [blob] = await worker.run({ op: "images", files: tool.files.map((f) => f.file), size, margin }, setProgress);
              return [{ blob: blob!, name: `${splitName(tool.files[0]!.file.name)[0]}.pdf` }];
            } finally { setProgress(null); }
          }} />
          <p className="text-sm text-soft">One image per page. Location and camera details are left out.</p>
        </>
      }
    >
      <FileList files={tool.files} remove={tool.remove} move={tool.move} />
      <div className="mt-4"><FilePicker tool={tool} accept="image/*" what="images" compact /></div>
    </Workbench>
  );
}
