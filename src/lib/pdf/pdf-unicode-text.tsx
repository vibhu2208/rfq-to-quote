import React from "react";
import { Text, type TextProps } from "@react-pdf/renderer";
import {
  PDF_FONT_FAMILY,
  PDF_FONT_FAMILY_DEVANAGARI,
  pdfFontBoldDevanagari,
  pdfFontBoldLatin,
} from "@/lib/pdf/fonts";

const DEVANAGARI_RE = /[\u0900-\u097F]/;

type Run = { script: "latin" | "devanagari"; text: string };

/** Split plain text into Latin vs Devanagari runs for embedded PDF fonts. */
export function splitPdfUnicodeRuns(text: string): Run[] {
  if (!text) return [];
  const runs: Run[] = [];
  let buf = "";
  let script: Run["script"] | null = null;

  const flush = () => {
    if (!buf) return;
    runs.push({ script: script || "latin", text: buf });
    buf = "";
  };

  for (const char of text) {
    const next: Run["script"] = DEVANAGARI_RE.test(char) ? "devanagari" : "latin";
    if (script != null && next !== script) flush();
    script = next;
    buf += char;
  }
  flush();
  return runs.length ? runs : [{ script: "latin", text }];
}

type PdfUnicodeTextProps = TextProps & {
  children: string;
  bold?: boolean;
};

/** Renders mixed Latin + Devanagari with appropriate embedded fonts. */
export function PdfUnicodeText({ children, bold, style, ...rest }: PdfUnicodeTextProps) {
  const runs = splitPdfUnicodeRuns(children);
  if (runs.length === 1 && runs[0].script === "latin") {
    return (
      <Text style={bold ? { ...pdfFontBoldLatin, ...style } : style} {...rest}>
        {children}
      </Text>
    );
  }
  return (
    <Text style={style} {...rest}>
      {runs.map((run, i) => {
        const fontStyle =
          run.script === "devanagari"
            ? bold
              ? pdfFontBoldDevanagari
              : { fontFamily: PDF_FONT_FAMILY_DEVANAGARI, fontWeight: 400 as const }
            : bold
              ? pdfFontBoldLatin
              : { fontFamily: PDF_FONT_FAMILY, fontWeight: 400 as const };
        return (
          <Text key={i} style={fontStyle}>
            {run.text}
          </Text>
        );
      })}
    </Text>
  );
}