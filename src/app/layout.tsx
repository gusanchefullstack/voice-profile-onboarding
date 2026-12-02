import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Profile onboarding experiment",
  description: "Voice-first profile creation and provider suggestions",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-zinc-50 text-zinc-900 antialiased">
        <main className="mx-auto max-w-2xl px-4 py-10">{children}</main>
      </body>
    </html>
  );
}
