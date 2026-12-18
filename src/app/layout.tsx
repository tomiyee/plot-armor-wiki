import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import Navbar from "@/components/Navbar";
import { NavbarSerialProvider } from "@/contexts/NavbarSerialContext";
import { EditModeProvider } from "@/contexts/EditModeContext";
import { EditModeFAB } from "@/components/EditModeFAB";
import { TooltipProvider } from "@/components/ui/Tooltip";
import { ToastProvider } from "@/components/ui/Toast";
import { AuthControls } from "@/components/navbar/AuthControls";
import { ThemeProvider } from "@/components/ThemeProvider";
import { PreviewAuthBanner } from "@/components/PreviewAuthBanner";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

type RootLayoutProps = Readonly<{
  children: React.ReactNode;
}>;

export default function RootLayout(props: RootLayoutProps) {
  const { children } = props;
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body
        className="h-full overflow-hidden flex flex-col"
        suppressHydrationWarning
      >
        <ThemeProvider>
          <ToastProvider>
            <TooltipProvider>
              <EditModeProvider>
                <NavbarSerialProvider>
                  <a
                    href="#main-content"
                    className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:shadow-md focus:ring-2 focus:ring-ring"
                  >
                    Skip to content
                  </a>
                  <Navbar authSlot={<AuthControls />} />
                  <PreviewAuthBanner />
                  <div
                    id="main-content"
                    tabIndex={-1}
                    className="flex-1 min-h-0 overflow-hidden flex flex-col outline-none"
                  >
                    {children}
                  </div>
                  <EditModeFAB />
                </NavbarSerialProvider>
              </EditModeProvider>
            </TooltipProvider>
          </ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
