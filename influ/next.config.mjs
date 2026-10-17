/** @type {import('next').NextConfig} */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },          // não deixa o navegador "adivinhar" tipos de arquivo
  { key: "X-Frame-Options", value: "DENY" },                    // impede que o Influ seja aberto dentro de outro site (clickjacking)
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }, // força HTTPS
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
