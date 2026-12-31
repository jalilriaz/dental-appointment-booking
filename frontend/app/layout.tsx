import type { Metadata } from "next";
import { Cinzel, Poppins } from "next/font/google";
import { Toaster } from "sonner";
import "./globals.css";
import Providers from "./providers";

const cinzel = Cinzel({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-cinzel",
  display: "swap",
});

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-poppins",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Elite Dental Centre | Premier Dental Care",
  description: "Advanced dental implants, laser whitening, and painless treatments in Islamabad.",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/logo.svg", type: "image/svg+xml" },
    ],
    shortcut: "/favicon.ico",
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning className={`overflow-x-hidden ${poppins.variable} ${cinzel.variable}`}>
      <head>
        <link rel="icon" href="/favicon.ico" sizes="any" />
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
      </head>
      <body
        suppressHydrationWarning
        className="font-sans antialiased bg-[#FAFAF9] text-[#111111] selection:bg-[#FFD700] selection:text-black overflow-x-hidden min-h-screen"
      >
        <Providers>
          {children}
          <Toaster
            position="bottom-right"
            richColors
            toastOptions={{
              className:
                "!bg-[#0A0A0A]/95 !backdrop-blur-xl !border !border-[#FFD700]/30 !text-neutral-100 !shadow-2xl !rounded-xl",
              style: {
                background: "rgba(10, 10, 10, 0.94)",
                border: "1px solid rgba(255, 215, 0, 0.28)",
                color: "#fafaf9",
              },
            }}
          />
        </Providers>
      </body>
    </html>
  );
}
