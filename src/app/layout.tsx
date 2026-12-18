import type { Metadata, Viewport } from "next";
import "./globals.css";
import { CookieNotice } from "@/components/cookie-notice";

export const metadata: Metadata = {
  title: { default: "Influ — influenciadores e marcas do seu tamanho", template: "%s · Influ" },
  description: "Encontre a parceria certa, negocie com contrato e receba com pagamento protegido.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml" }, { url: "/icon-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180" }],
  },
  appleWebApp: { capable: true, title: "Influ", statusBarStyle: "default" },
  // em modo demonstração, o Google não indexa o site
  ...(process.env.DEMO_MODE === "1" ? { robots: { index: false, follow: false } } : {}),
};
export const viewport: Viewport = { themeColor: "#00b2bd", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
        />
      </head>
      <body>
        {process.env.DEMO_MODE === "1" && (
          <div className="bg-ink px-4 py-1.5 text-center text-xs font-semibold text-white">
            Ambiente de demonstração · dados fictícios · {process.env.ASAAS_API_KEY
              ? (process.env.ASAAS_ENV === "production" ? "pagamentos REAIS ativos" : "pagamentos no ambiente de testes do Asaas (sem dinheiro real)")
              : "pagamentos simulados"}
          </div>
        )}
        {children}
        <CookieNotice />
      </body>
    </html>
  );
}
