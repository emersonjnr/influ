"use client";
// Último recurso: quando até o layout principal quebra. Precisa ter <html> e <body> próprios.
import "./globals.css";
import { ErrorScreen } from "@/components/error-screen";

export default function GlobalError(props: { error: Error & { digest?: string }; reset: () => void }) {
  return <html lang="pt-BR"><body><ErrorScreen {...props} /></body></html>;
}
