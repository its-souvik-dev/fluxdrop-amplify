"use client";
import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/controls";
import { useObjectUrl } from "@/hooks/use-object-url";
import { inspect, strip, type MetaReport } from "@/lib/image-metadata";
import { errorText } from "@/lib/job-worker";
import type { TrayFile } from "@/stores/tray";
import { formatBytes, plural } from "@/utils/format";
import { FilePicker } from "../shared/file-picker";
import { ResultActions } from "../shared/result-actions";
import { Workbench } from "../shared/tool-page";
import { useToolFiles } from "../shared/use-tool-files";

type State = { report?: MetaReport; error?: string };

export function MetadataTool() {
  const tool = useToolFiles(["image"]);
  const [state, setState] = useState<Record<string, State>>({});

  useEffect(() => {
    let live = true;
    (async () => {
      for (const f of tool.files) {
        if (state[f.id]) continue;
        let s: State;
        try {
          const report = inspect(new Uint8Array(await f.file.arrayBuffer()));
          s = report.format ? { report } : { error: "Only JPEG, PNG and WebP can be cleaned directly. Convert this one instead: converted copies leave these details out." };
        } catch (e) { s = { error: errorText(e) }; }
        if (!live) return;
        setState((x) => ({ ...x, [f.id]: s }));
      }
    })();
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tool.files]);

  if (!tool.files.length) return <FilePicker tool={tool} accept="image/*" what="photos" />;
  const usable = tool.files.filter((f) => state[f.id]?.report);
  const located = usable.filter((f) => state[f.id]!.report!.location).length;
  const total = usable.reduce((n, f) => n + state[f.id]!.report!.bytes, 0);

  return (
    <Workbench
      controls={
        <>
          <div className="border-y py-4">
            <p className="font-display text-2xl leading-tight font-semibold tracking-tight">{located ? `${plural(located, "photo")} with a location` : "No locations found"}</p>
            <p className="mt-2 text-[15px] text-soft">{total ? `${formatBytes(total)} of hidden details will be removed. The picture itself isn’t changed or recompressed.` : "There is nothing to remove from these files."}</p>
          </div>
          <ResultActions label={usable.length > 1 ? `Save ${usable.length} clean copies` : "Save clean copy"} disabled={!usable.length} zipName="clean-photos.zip"
            prepare={() => Promise.all(usable.map(async ({ file }) => ({ blob: new Blob([strip(new Uint8Array(await file.arrayBuffer()))], { type: file.type }), name: file.name })))} />
          <p className="text-sm text-soft">This can’t remove what the picture shows, such as a street sign or a face.</p>
        </>
      }
    >
      <ul className="border-t">
        {tool.files.map((f) => <Row key={f.id} f={f} s={state[f.id]} remove={() => tool.remove(f.id)} />)}
      </ul>
      <div className="mt-4"><FilePicker tool={tool} accept="image/*" what="photos" compact /></div>
    </Workbench>
  );
}

function Row({ f, s, remove }: { f: TrayFile; s?: State; remove: () => void }) {
  const url = useObjectUrl(f.file);
  const r = s?.report;
  return (
    <li className="flex gap-4 border-b py-5">
      <img src={url} alt="" className="size-20 shrink-0 bg-raised object-cover sm:size-28" />
      <div className="min-w-0 grow">
        <div className="flex items-start justify-between gap-2">
          <h2 className="truncate pt-2 text-lg font-medium">{f.file.name}</h2>
          <Button variant="ghost" size="icon" aria-label={`Remove ${f.file.name} from the list`} onClick={remove}><X /></Button>
        </div>
        {s?.error && <Notice tone="error">{s.error}</Notice>}
        {r && !r.location && !r.items.length && <p className="text-soft">{r.bytes ? "Only technical details found." : "No hidden details found."}</p>}
        {r && (
          <dl className="grid gap-x-6 gap-y-1 text-[15px] sm:grid-cols-2">
            {r.location && (
              <div className="mb-1 bg-lime px-2.5 py-1.5 text-on-lime sm:col-span-2" data-testid="gps">
                <dt className="inline font-medium">Location: </dt><dd className="inline font-mono">{r.location.lat.toFixed(4)}, {r.location.lon.toFixed(4)}</dd>
              </div>
            )}
            {r.items.map((i) => <div key={i.label} className="min-w-0"><dt className="text-sm text-soft">{i.label}</dt><dd className="break-words">{i.value}</dd></div>)}
          </dl>
        )}
      </div>
    </li>
  );
}
