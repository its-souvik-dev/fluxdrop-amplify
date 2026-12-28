import { encode } from "uqr";

/** One path for all dark squares, with the quiet border scanners need. */
export function qrPath(text: string, ecc: "L" | "M" | "Q" | "H" = "M", border = 4): { size: number; d: string } {
  const { data, size } = encode(text, { ecc, border });
  let d = "";
  data.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (!row[x]) continue;
      const from = x;
      while (row[x + 1]) x++;
      d += `M${from} ${y}h${x - from + 1}v1H${from}z`;
    }
  });
  return { size, d };
}

let reader: Promise<typeof import("zxing-wasm/reader")> | undefined;
function getReader() {
  reader ??= import("zxing-wasm/reader").then((z) => {
    z.prepareZXingModule({ overrides: { locateFile: (name: string) => `/engines/${name.split("/").pop()}` } });
    return z;
  });
  return reader;
}

export async function readQr(source: ImageData | Blob): Promise<string | null> {
  const z = await getReader();
  const found = await z.readBarcodes(source, { formats: ["QRCode"], maxNumberOfSymbols: 1, tryHarder: source instanceof Blob });
  return found.find((r) => r.isValid)?.text ?? null;
}
