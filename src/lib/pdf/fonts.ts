import path from "node:path";
import { Font } from "@react-pdf/renderer";

/** Embedded Unicode TTF family (public/fonts/) used for Quote and Invoice PDFs. */
export const PDF_FONT_FAMILY = "DejaVuSans";

/** Devanagari glyphs for Hindi text in PDF line descriptions. */
export const PDF_FONT_FAMILY_DEVANAGARI = "NotoSansDevanagari";

/** Break overlong unbroken tokens so @react-pdf/textkit can wrap lines (avoids silent truncation). */
export const PDF_LONG_TOKEN_CHUNK = 22;

/**
 * Split long tokens (no whitespace) into syllable-sized chunks for line breaking.
 * Normal words are returned intact; react-pdf's built-in hyphenator is not used here.
 */
export function pdfHyphenationCallback(word: string): string[] {
  if (word.length <= PDF_LONG_TOKEN_CHUNK) return [word];
  if (/^\s+$/.test(word)) return [word];

  const chunks: string[] = [];
  for (let i = 0; i < word.length; i += PDF_LONG_TOKEN_CHUNK) {
    chunks.push(word.slice(i, i + PDF_LONG_TOKEN_CHUNK));
  }
  return chunks;
}

let pdfFontsRegistered = false;

export function registerPdfFonts(): void {
  if (pdfFontsRegistered) return;
  pdfFontsRegistered = true;

  const fontsDir = path.join(process.cwd(), "public", "fonts");
  Font.register({
    family: PDF_FONT_FAMILY,
    fonts: [
      {
        src: path.join(fontsDir, "DejaVuSans.ttf"),
        fontWeight: 400,
        fontStyle: "normal",
      },
      {
        src: path.join(fontsDir, "DejaVuSans-Bold.ttf"),
        fontWeight: 700,
        fontStyle: "normal",
      },
    ],
  });
  Font.register({
    family: PDF_FONT_FAMILY_DEVANAGARI,
    fonts: [
      {
        src: path.join(fontsDir, "NotoSansDevanagari-Regular.ttf"),
        fontWeight: 400,
        fontStyle: "normal",
      },
      {
        src: path.join(fontsDir, "NotoSansDevanagari-Bold.ttf"),
        fontWeight: 700,
        fontStyle: "normal",
      },
    ],
  });
  Font.registerHyphenationCallback(pdfHyphenationCallback);
}

/** Bold weight for inline styles (replaces legacy Helvetica-Bold). */
export const pdfFontBold = {
  fontFamily: PDF_FONT_FAMILY,
  fontWeight: 700 as const,
};

export const pdfFontBoldLatin = pdfFontBold;

export const pdfFontBoldDevanagari = {
  fontFamily: PDF_FONT_FAMILY_DEVANAGARI,
  fontWeight: 700 as const,
};

registerPdfFonts();