import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";

export const metadata: Metadata = {
  title: "Anna Astra — астролог · таро · руны",
  description:
    "Анна — практикующий астролог. Натальные карты, таро-расклады и рунические запросы. Запись на сеанс онлайн.",
  keywords: ["астролог", "таро", "руны", "натальная карта", "Анна Астра", "консультация"],
  authors: [{ name: "Anna Astra" }],
  icons: {
    icon: "/favicon.svg",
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
          href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,300;0,400;0,500;0,600;1,300;1,400;1,500;1,600&family=Manrope:wght@300;400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="antialiased">
        {children}
        <Toaster />
      </body>
    </html>
  );
}
