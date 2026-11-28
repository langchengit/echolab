import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { BenchlogProvider } from "@/context/BenchlogProvider";
import { Toast } from "@/components/ui/Toast";
import { siteConfig } from "@/lib/config";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const mono = JetBrains_Mono({ variable: "--font-jetbrains", subsets: ["latin"], weight: ["400", "500"] });

export const metadata: Metadata = {
  title: { default: siteConfig.name, template: `%s · ${siteConfig.name}` },
  description: siteConfig.description,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${mono.variable}`}>
      <body>
        <BenchlogProvider>
          {children}
          <Toast />
        </BenchlogProvider>
      </body>
    </html>
  );
}
