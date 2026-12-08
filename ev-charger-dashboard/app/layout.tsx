import type { Metadata } from "next";
import { Barlow, Manrope } from "next/font/google";
import { GridwatchProvider } from "@/context/GridwatchContext";
import "./globals.css";

const barlow = Barlow({
  variable: "--font-barlow",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  display: "swap",
});

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Gridwatch — EV Charging Network Operations",
  description:
    "Operations workspace for monitoring electric vehicle charging infrastructure, inspecting network availability, and managing charger maintenance. Keep the network moving.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${barlow.variable} ${manrope.variable} h-full antialiased`}
    >
      <body className="min-h-dvh flex flex-col bg-[#F2F5F7] text-[#152C35] font-sans selection:bg-[#FFD43B] selection:text-[#152C35]">
        <GridwatchProvider>{children}</GridwatchProvider>
      </body>
    </html>
  );
}
