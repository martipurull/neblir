import "./globals.css";
import { catalogueEnvironmentFrame } from "@/app/lib/catalogueEnvironmentFrame";
import { getThisCatalogueEnvironment } from "@/app/lib/catalogueSyncEnv";
import { loadDocumentTheme } from "@/app/lib/loadDocumentTheme";
import { themeDocumentStyle, themeTokens } from "@/app/lib/theme";
import type { Metadata, Viewport } from "next";
import type { CSSProperties } from "react";
import { Providers } from "./providers";
import { SerwistProvider } from "./serwist-provider";

export const metadata: Metadata = {
  applicationName: "Neblir",
  title: {
    default: "Neblir",
    template: "%s | Neblir",
  },
  description: "A homebrewed sci-fi TTRPG set in a starless world.",
  manifest: "/manifest.webmanifest",
  icons: {
    apple: "/icons/apple-touch-icon.png",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Neblir",
  },
};

export async function generateViewport(): Promise<Viewport> {
  const theme = await loadDocumentTheme();
  return {
    width: "device-width",
    initialScale: 1,
    viewportFit: "cover",
    themeColor: themeTokens(theme).toolbar,
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const theme = await loadDocumentTheme();
  const catalogueEnvironment = getThisCatalogueEnvironment();
  const frame = catalogueEnvironmentFrame(catalogueEnvironment);
  return (
    <html lang="en" data-theme={theme} style={themeDocumentStyle(theme)}>
      <body
        {...(frame && catalogueEnvironment
          ? {
              "data-catalogue-environment": catalogueEnvironment,
              style: {
                "--catalogue-environment-frame": frame.color,
              } as CSSProperties,
            }
          : {})}
      >
        {frame ? (
          <div className="catalogue-environment-frame-name">{frame.label}</div>
        ) : null}
        <SerwistProvider swUrl="/serwist/sw.js">
          <Providers>{children}</Providers>
        </SerwistProvider>
      </body>
    </html>
  );
}
