export interface HadithEntry {
  hadithnumber: number;
  text: string;
}

/** The reader never shows more than this many hadiths from one book. */
export const HADITH_OFFLINE_LIMIT = 300;

/**
 * Keeps only the hadiths whose text is really present in the bundled book.
 * Blank rows would otherwise render as cards holding just a number and the buttons.
 */
export function readHadithList(data: unknown): HadithEntry[] {
  const book = data as { hadiths?: unknown[]; hadith?: unknown[] } | null;
  const list = book?.hadiths ?? book?.hadith ?? [];
  return list
    .map((entry) => {
      const hadith = entry as { hadithnumber?: number; text?: string; arab?: string };
      return {
        hadithnumber: hadith.hadithnumber ?? 0,
        text: (hadith.text?.trim() || hadith.arab || "").trim(),
      };
    })
    .filter((hadith) => hadith.text.length > 0);
}
