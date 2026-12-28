"use client";
import { createHMAC, createMD5, createSHA1, createSHA256, createSHA384, createSHA512, type IHasher } from "hash-wasm";
import { useEffect, useState } from "react";
import { Input, Segmented, Switch } from "@/components/ui/controls";
import { CodeBox, plainText, Rows } from "./parts";

const KINDS: [string, () => Promise<IHasher>][] = [["SHA-256", createSHA256], ["SHA-384", createSHA384], ["SHA-512", createSHA512], ["SHA-1", createSHA1], ["MD5", createMD5]];

export function HashTool() {
  const [text, setText] = useState("Hello");
  const [signed, setSigned] = useState(false);
  const [key, setKey] = useState("");
  const [form, setForm] = useState<"hex" | "base64">("hex");
  const [rows, setRows] = useState<[string, string][]>([]);
  useEffect(() => {
    let live = true;
    void Promise.all(KINDS.map(async ([name, make]): Promise<[string, string]> => {
      const h = await (signed ? createHMAC(make(), new TextEncoder().encode(key)) : make());
      const out = h.init().update(new TextEncoder().encode(text)).digest("binary");
      return [name, form === "hex" ? Array.from(out, (b) => b.toString(16).padStart(2, "0")).join("") : btoa(String.fromCharCode(...out))];
    })).then((r) => { if (live) setRows(r); });
    return () => { live = false; };
  }, [text, key, signed, form]);
  return (
    <div className="grid gap-6">
      <CodeBox label="Text" value={text} onChange={(e) => setText(e.target.value)} className="h-36" />
      <div className="flex flex-wrap items-start gap-x-10 gap-y-4">
        <Segmented label="Show as" value={form} onChange={setForm} options={[{ value: "hex", label: "Hex" }, { value: "base64", label: "Base64" }]} />
        <div className="w-full max-w-[380px]"><Switch label="Sign with a key" hint="HMAC, as used to check webhooks" checked={signed} onChange={setSigned} />{signed && <Input label="Secret key" {...plainText} value={key} onChange={(e) => setKey(e.target.value)} className="font-mono" />}</div>
      </div>
      <Rows rows={rows} />
      <p className="max-w-[70ch] text-sm text-soft">SHA-1 and MD5 can be forged, so use them only to match older systems. None of these is right for storing passwords. To hash a file, use File checksum.</p>
    </div>
  );
}
