/** @type {import('next').NextConfig} */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },          // não deixa o navegador "adivinhar" tipos de arquivo
  { key: "X-Frame-Options", value: "DENY" },                    // impede que o Influ seja aberto dentro de outro site (clickjacking)
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }, // força HTTPS
  // CSP: de onde a página pode carregar coisas. Scripts só do próprio site; nada de formulários
  // enviando para outros sites; ninguém pode abrir o Influ dentro de um iframe.
  { key: "Content-Security-Policy", value: [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https:",
    "connect-src 'self'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    "base-uri 'self'",
    "object-src 'none'",
  ].join("; ") },
];

const nextConfig = {
  serverExternalPackages: ["pg", "bcryptjs"],
  // permite enviar fotos de perfil, capa e portfólio pelos formulários
  // (na Vercel o limite real é 4,5 MB; o navegador já reduz as fotos antes)
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};
export default nextConfig;
