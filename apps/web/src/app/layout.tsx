import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Inter } from "next/font/google";
import "./globals.css";
import { LocaleProvider } from "@/components/LocaleProvider";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: "[YourBrand] - Property and home services in Islamabad",
  description: "Verified property listings and trusted home services in Islamabad and Rawalpindi.",
  openGraph: {
    title: "[YourBrand]",
    description: "Find your home and get it move-in ready.",
    type: "website",
  },
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const cookieStore = await cookies();
  const locale = cookieStore.get("locale")?.value === "ur" ? "ur" : "en";
  const messages = (await import(`../../messages/${locale}.json`)).default;

  return (
    <html lang={locale} dir={locale === "ur" ? "rtl" : "ltr"} className="h-full">
      <body className={`${inter.variable} min-h-full bg-white font-sans text-ink antialiased`}>
        <LocaleProvider locale={locale} messages={messages}>
          {children}
        </LocaleProvider>
      </body>
    </html>
  );
}
