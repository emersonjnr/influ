"use client";
// Formulário de serviço de divulgação (novo ou edição).
// O campo de duração só aparece para formatos de vídeo.
import { useState } from "react";
import { ActionForm, SubmitButton } from "./forms";
import { ImageInput } from "./image-input";
import { saveOfferAction } from "@/app/actions";
import { OFFER_FORMATS, VIDEO_FORMATS, PLATFORM_LABEL } from "@/lib/constants";
import type { Offer } from "@/db/schema";

export function OfferForm({ offer, platforms }: { offer?: Offer; platforms: string[] }) {
  const [format, setFormat] = useState<string>(offer?.format ?? "Vídeo curto");
  const isVideo = VIDEO_FORMATS.includes(format);
  return (
    <ActionForm action={saveOfferAction} hidden={offer ? { id: offer.id } : undefined} className="grid grid-cols-1 gap-3 sm:grid-cols-6">
      <label className="field sm:col-span-2"><span>Rede</span>
        <select name="platform" className="input" defaultValue={offer?.platform ?? platforms[0]}>
          {platforms.map((p) => <option key={p} value={p}>{PLATFORM_LABEL[p]}</option>)}
        </select>
      </label>
      <label className="field sm:col-span-2"><span>Formato</span>
        <select name="format" className="input" value={format} onChange={(e) => setFormat(e.target.value)}>
          {OFFER_FORMATS.map((f) => <option key={f}>{f}</option>)}
        </select>
      </label>
      {isVideo ? (
        <label className="field sm:col-span-2"><span>Duração</span>
          <input name="duration" className="input" defaultValue={toInput(offer?.durationSec)} placeholder="30 (seg) ou 2:30 ou 3 min" required />
        </label>
      ) : <div className="hidden sm:col-span-2 sm:block" />}
      <label className="field sm:col-span-3"><span>Nome (opcional)</span><input name="title" className="input" defaultValue={offer?.title ?? ""} placeholder={`${format} no ${PLATFORM_LABEL[platforms[0]] ?? ""}`} /></label>
      <label className="field sm:col-span-1"><span>Preço (R$)</span><input name="price" className="input" inputMode="decimal" defaultValue={offer ? (offer.price / 100).toFixed(0) : ""} required /></label>
      <label className="field sm:col-span-2"><span>Prazo para publicar (dias)</span><input name="deliveryDays" className="input" inputMode="numeric" defaultValue={offer?.deliveryDays ?? 7} /></label>
      <div className="sm:col-span-2"><ImageInput name="image" label="Foto do serviço" current={offer?.imageUrl} shape="wide" /></div>
      <label className="field sm:col-span-4"><span>Tags (separadas por vírgula)</span><input name="tags" className="input" defaultValue={offer?.tags.join(", ") ?? ""} placeholder="gastronomia, review, joinville" /></label>
      <label className="field sm:col-span-6"><span>Breve descrição</span><input name="description" className="input" defaultValue={offer?.description ?? ""} placeholder="O que está incluso: roteiro, marcação, link na bio por 24h, 1 ajuste..." /></label>
      <div className="sm:col-span-6"><SubmitButton className={offer ? "btn btn-ghost" : "btn"} pending="Salvando…">{offer ? "Salvar alterações" : "Adicionar serviço"}</SubmitButton></div>
    </ActionForm>
  );
}

/** 30 -> "30"; 150 -> "2:30" (formato aceito de volta pelo servidor) */
function toInput(sec?: number | null) {
  if (!sec) return "";
  return sec < 60 ? String(sec) : `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}
