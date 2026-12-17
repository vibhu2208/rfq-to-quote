import path from "node:path";
import { Font } from "@react-pdf/renderer";

/** Embedded Unicode TTF family (public/fonts/) used for Quote and Invoice PDFs. */
export const PDF_FONT_FAMILY = "DejaVuSans";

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
}

/** Bold weight for inline styles (replaces legacy Helvetica-Bold). */
export const pdfFontBold = {
  fontFamily: PDF_FONT_FAMILY,
  fontWeight: 700 as const,
};

registerPdfFonts();