export type PdfJob =
  | { op: "merge"; files: File[] }
  | { op: "extract"; file: File; groups: number[][] }
  | { op: "organize"; file: File; pages: { index: number; turn: number }[] }
  | { op: "images"; files: File[]; size: "fit" | "a4" | "letter"; margin: number };
