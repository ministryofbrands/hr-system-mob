import type { Metadata } from "next";
import "@fontsource-variable/inter";
import StoreProvider from "@/lib/store";
import { ToastProvider } from "@/components/ui/Toast";
import { ThemeProvider } from "@/components/ThemeProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: "MOB HR | Sri Lanka",
  description: "MOB HR — Premium workforce hub for Sri Lankan organizations.",
  icons: {
    icon: "/nexahr-logo.png",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{document.cookie="nexahr_csrf=;path=/;expires=Thu, 01 Jan 1970 00:00:00 GMT;max-age=0;";localStorage.removeItem("nexahr_theme_mode");document.documentElement.classList.remove("dark");document.documentElement.removeAttribute("data-theme");}catch(e){}})();`,
          }}
        />
      </head>
      <body className="font-sans antialiased bg-[#0f172a] dark:bg-[#0f172a] min-h-screen text-slate-100 relative">
        <div className="fixed inset-0 overflow-hidden pointer-events-none -z-10 bg-[#0f172a] dark:bg-[#0f172a]">
          <div className="absolute -top-40 -left-40 w-[560px] h-[560px] rounded-full bg-blue-500/10 blur-[140px]" />
          <div className="absolute top-1/3 -right-40 w-[600px] h-[600px] rounded-full bg-indigo-500/10 blur-[160px]" />
          <div className="absolute bottom-[-200px] left-1/4 w-[520px] h-[520px] rounded-full bg-teal-500/10 blur-[150px]" />
        </div>
        <ThemeProvider>
          <ToastProvider>
            <StoreProvider>{children}</StoreProvider>
          </ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
