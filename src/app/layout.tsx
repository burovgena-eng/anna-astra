import type { Metadata, Viewport } from "next";
import type { CSSProperties } from "react";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
const assetStyles = {
  "--astra-grain": `url("${basePath}/astra/grain.png")`,
  "--astra-tarot-star": `url("${basePath}/astra/tarot-star.webp")`,
  "--astra-tarot-wide": `url("${basePath}/astra/tarot-spread-wide.webp")`,
  "--astra-tarot-portrait": `url("${basePath}/astra/tarot-spread-portrait.webp")`,
} as CSSProperties;

export const metadata: Metadata = {
  title: "Anna Astra — астролог · таро · руны",
  description:
    "Анна — практикующий астролог. Натальные карты, таро-расклады и рунические запросы. Запись на сеанс онлайн.",
  keywords: ["астролог", "таро", "руны", "натальная карта", "Анна Астра", "консультация"],
  authors: [{ name: "Anna Astra" }],
  icons: {
    icon: `${basePath}/favicon.svg`,
  },
  openGraph: {
    title: "Anna Astra — загляните внутрь, ответ уже там",
    description: "Астрология, таро и руны. Запись на сеанс.",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#050309",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ru" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Golos+Text:wght@400..700&family=Literata:ital,opsz,wght@0,7..72,400..600;1,7..72,400..600&family=Onest:wght@400..700&family=Prata&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="antialiased" style={assetStyles}>
        {children}
        <Toaster />
      </body>
    </html>
  );
}
