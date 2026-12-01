import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import Navbar from "@/components/NavbarWrapper";
import Footer from "@/components/Footer";
import Analytics from '@/components/analytics/Analytics';
import { analyticsConfig } from '@/lib/analytics-policy';
import AuthContext from '@/components/AuthContext';
import PwaSupport from '@/components/pwa/PwaSupport';


const inter = Inter({ subsets: ["latin"] });
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "볼링매니저 | 동호회 · 볼링장 운영과 볼링 정보",
  description: "동호회 정기전과 기록, 볼링장 리그와 대회 운영부터 볼링 정보와 커뮤니티까지 한곳에서 이용하세요.",
  applicationName: "볼링매니저",
  appleWebApp: {
    capable: true,
    title: "볼링매니저",
    statusBarStyle: "default",
  },
  icons: {
    apple: [{ url: "/icons/icon-180.png", sizes: "180x180", type: "image/png" }],
  },
  formatDetection: { telephone: false },
  other: {
    "google-adsense-account": "ca-pub-7555847394586550",
  },
};

export const viewport: Viewport = {
  themeColor: "#172e47",
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ko">
      <body className={inter.className}>
        <AuthContext>
          <div className="site-shell min-h-screen bg-background text-foreground flex flex-col justify-between">
            <div>
              <Navbar />
              <main id="main-content" className="site-main container mx-auto px-4 py-8">
                {children}
              </main>
            </div>
            <Footer />
            <Analytics config={analyticsConfig()} />
            <PwaSupport />
          </div>
        </AuthContext>
      </body>
    </html>
  );
}
