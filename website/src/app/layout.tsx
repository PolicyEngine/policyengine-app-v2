import type { Metadata } from "next";
import Script from "next/script";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/next";
import "./globals.css";

const GA_MEASUREMENT_ID = "G-2YHG89FY0N";
const SITE_DESCRIPTION =
  "Free, open-source tools to understand tax and benefit policies. Calculate your taxes and benefits, or analyze policy reforms.";
const SOCIAL_PREVIEW_IMAGE = {
  url: "/assets/policyengine-social-preview.png",
  width: 1200,
  height: 630,
  alt: "PolicyEngine",
};

export const metadata: Metadata = {
  metadataBase: new URL("https://www.policyengine.org"),
  title: {
    template: "%s | PolicyEngine",
    default: "PolicyEngine",
  },
  description: SITE_DESCRIPTION,
  icons: {
    icon: "/favicon.svg",
    apple: "/assets/logos/policyengine/teal-square.png",
  },
  openGraph: {
    title: "PolicyEngine",
    description: SITE_DESCRIPTION,
    siteName: "PolicyEngine",
    type: "website",
    images: [SOCIAL_PREVIEW_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    site: "@ThePolicyEngine",
    title: "PolicyEngine",
    description: SITE_DESCRIPTION,
    images: [
      {
        url: SOCIAL_PREVIEW_IMAGE.url,
        alt: SOCIAL_PREVIEW_IMAGE.alt,
      },
    ],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <Script
          src={`https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`}
          strategy="afterInteractive"
        />
        <Script id="google-analytics" strategy="afterInteractive">
          {`
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            window.gtag = gtag;
            gtag('js', new Date());
            gtag('config', '${GA_MEASUREMENT_ID}');
          `}
        </Script>
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@100;300;400;500;600;700&family=JetBrains+Mono:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body
        style={{
          fontFamily:
            'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
          margin: 0,
        }}
      >
        {children}
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
