export type ZipJob =
  | { op: "zip"; files: { path: string; file: File }[]; level: 0 | 6 }
  | { op: "unzip"; file: File };
export type ZipResult = { op: "zip"; blob: Blob } | { op: "unzip"; files: { path: string; blob: Blob }[] };
