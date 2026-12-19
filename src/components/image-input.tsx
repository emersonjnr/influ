"use client";
// Campo de imagem com pré-visualização. Antes de enviar, reduz a foto
// no próprio navegador (1600 px nas largas, 1200 px nas demais, JPEG) — upload rápido e banco leve.
import { useRef, useState } from "react";

export function ImageInput({ name, label, current, shape = "square", maxPx }: { name: string; label: string; current?: string | null; shape?: "square" | "round" | "wide"; maxPx?: number }) {
  const [preview, setPreview] = useState<string | null>(current ?? null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  async function onChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const img = await createImageBitmap(file);
      const max = maxPx ?? (shape === "wide" ? 1600 : 1200); // nitidez em telas de alta densidade; prints de tela pedem mais (texto pequeno)
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
      const blob: Blob = await new Promise((r) => canvas.toBlob((b) => r(b!), "image/jpeg", 0.85));
      const small = new File([blob], "foto.jpg", { type: "image/jpeg" });
      const dt = new DataTransfer();
      dt.items.add(small);
      input.current!.files = dt.files;
      setPreview(URL.createObjectURL(small));
    } catch {
      setPreview(URL.createObjectURL(file)); // se não der para reduzir, envia o original
    }
    setBusy(false);
  }

  const box = shape === "round" ? "size-24 rounded-full" : shape === "wide" ? "h-28 w-full rounded-2xl" : "size-24 rounded-2xl";
  return (
    <div className="field">
      <span>{label}</span>
      <label className={`${box} relative grid cursor-pointer place-items-center overflow-hidden border-[1.5px] border-dashed border-line bg-bg text-center text-xs text-mute hover:border-plum`}>
        {preview
          ? <img src={preview} alt="" className="absolute inset-0 size-full object-cover" />
          : <span className="px-2">{busy ? "Preparando…" : "Escolher imagem"}</span>}
        <input ref={input} type="file" name={name} accept="image/jpeg,image/png,image/webp" onChange={onChange} className="sr-only" />
      </label>
      {preview && <span className="text-xs font-normal text-mute">Clique na imagem para trocar.</span>}
    </div>
  );
}
