import type { Metadata } from "next";
import { Manrope } from "next/font/google";
import { Providers } from "@/components/providers";
import { BuildStampLog } from "@/components/build-stamp";
import { getCachedServerSession } from "@/lib/auth-session";
import { cursorBrowserHydrationScript } from "@/lib/cursor-browser-hydration";
import "./globals.css";

const buildSha =
  process.env.NEXT_PUBLIC_BUILD_SHA?.trim() ||
  process.env.RENDER_GIT_COMMIT?.trim() ||
  "dev";

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "QuoteFlow — RFQ to Quote",
  description: "Product catalog, quote builder, and PDF export",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await getCachedServerSession();
  return (
    <html lang="en" className={`${manrope.variable} h-full overflow-hidden antialiased`}>
      <head>
        <meta name="build-sha" content={buildSha} />
        <script
          dangerouslySetInnerHTML={{
            __html: `window.__QUOTEFLOW_BUILD__=${JSON.stringify(buildSha)};`,
          }}
        />
        {process.env.NODE_ENV !== "production" ? (
          <script
            dangerouslySetInnerHTML={{
              __html: cursorBrowserHydrationScript(),
            }}
          />
        ) : null}
      </head>
      <body className={`${manrope.className} h-full overflow-hidden font-sans text-dark-primary`}>
        <BuildStampLog />
        <Providers session={session}>{children}</Providers>
      </body>
    </html>
  );
}
