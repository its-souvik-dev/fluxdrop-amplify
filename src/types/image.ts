export type ImageFormat = "jpeg" | "png" | "webp" | "avif";
export interface Crop { x: number; y: number; w: number; h: number }
export interface ImageJob {
  file: File;
  /** "auto" keeps the file's own format where it can be written, otherwise WebP. */
  format: ImageFormat | "auto";
  quality: number;
  crop?: Crop;
  width?: number;
  height?: number;
  maxSide?: number;
  /** If the new file isn't smaller, return the original without its metadata. */
  keepSmaller?: boolean;
}
export interface ImageResult { blob: Blob; width: number; height: number; format: ImageFormat; keptOriginal: boolean }
