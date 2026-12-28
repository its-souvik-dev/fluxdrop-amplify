import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Space_Grotesk } from "next/font/google";
import type { ReactNode } from "react";
import { Footer } from "@/components/layout/footer";
import { Header } from "@/components/layout/header";
import { LiveBar } from "@/components/layout/live-bar";
import { OfflineSetup } from "@/components/layout/offline-setup";
import { PreviewHost } from "@/features/preview/preview-host";
import { SITE } from "@/config/site";
import "@/styles/globals.css";

const geist = Geist({ subsets: ["latin"], variable: "--font-geist" });
const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono", preload: false });
const space = Space_Grotesk({ subsets: ["latin"], variable: "--font-space" });

export const metadata: Metadata = {
  title: { default: `${SITE.name}: fix files and send them to any device`, template: `%s | ${SITE.name}` },
  description: SITE.description,
  applicationName: SITE.name,
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon.svg", apple: "/icon-180.png" },
};
export const viewport: Viewport = {
  themeColor: [{ media: "(prefers-color-scheme: dark)", color: "#111613" }, { media: "(prefers-color-scheme: light)", color: "#f4f5f0" }],
};

const themeScript = `try{var t=localStorage.getItem("fluxdrop-theme");document.documentElement.classList.toggle("dark",t?t==="dark":matchMedia("(prefers-color-scheme: dark)").matches)}catch(e){}`;

/**
 * If the page's styling doesn't arrive, load the page again, up to three times, and stay blank meanwhile.
 * It can fail while a new release is going out. The address keeps its #, which can hold a share's key.
 */
const styleScript = `(function(){var d=document,h=d.documentElement,k="fluxdrop-retry",done;function n(){try{return+sessionStorage.getItem(k)||0}catch(e){return 9}}function fail(){if(done)return;done=1;var c=n();if(c>2||!navigator.onLine){try{sessionStorage.removeItem(k)}catch(e){}return}try{sessionStorage.setItem(k,c+1)}catch(e){return}h.style.visibility="hidden";setTimeout(function(){location.reload()},[0,1500,4000][c])}function look(){var l=d.querySelectorAll('link[rel="stylesheet"]');for(var i=0;i<l.length;i++)if(!l[i].sheet)return fail()}addEventListener("error",function(e){var t=e.target;if(t&&t.rel==="stylesheet"&&d.readyState!=="complete")fail()},true);d.addEventListener("DOMContentLoaded",look);addEventListener("load",function(){look();if(!done)try{sessionStorage.removeItem(k)}catch(e){}})})()`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${geist.variable} ${mono.variable} ${space.variable} dark`} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: themeScript + ";" + styleScript }} /></head>
      {/* Browser extensions add their own attributes here before the page starts. */}
      <body className="flex min-h-dvh flex-col" suppressHydrationWarning>
        <a href="#main" className="sr-only z-50 bg-main px-4 py-3 text-on-main focus:not-sr-only focus:fixed focus:top-3 focus:left-3">Skip to content</a>
        <Header />
        <LiveBar />
        {children}
        <Footer />
        <PreviewHost />
        <OfflineSetup />
      </body>
    </html>
  );
}
