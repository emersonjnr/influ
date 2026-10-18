"use client";
// Assistente "Anunciar" em 3 passos, igual ao Figma.
// Todos os campos ficam no mesmo formulário; os passos só escondem/mostram partes.
import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/forms";
import { ImageInput } from "@/components/image-input";
import { PlatformIcon } from "@/components/cards";
import { anunciarAction } from "@/app/actions";
import { AiTextArea, ScheduleField } from "@/components/ai-text";
import { ProductPicker, type PickerProduct } from "@/components/product-picker";
import { OFFER_FORMATS, PLATFORMS, PLATFORM_LABEL, VIDEO_FORMATS } from "@/lib/constants";

const STEPS = ["Começando bem…", "Colocando os pontos nos i's…", "Fechando com chave de ouro…"];

export function Wizard({ role, platforms, canSchedule, minDate, products = [] }: { role: "INFLUENCER" | "BRAND"; platforms: string[]; canSchedule: boolean; minDate: string; products?: PickerProduct[] }) {
  const [step, setStep] = useState(0);
  const [title, setTitle] = useState("");
  const [format, setFormat] = useState<string>(role === "INFLUENCER" ? "Vídeo curto" : "Reels");
  const [unit, setUnit] = useState<"d" | "h">("d");
  const [addons, setAddons] = useState<number[]>([]);
  const [plats, setPlats] = useState<string[]>(platforms.slice(0, 1));
  const [err, setErr] = useState<string | null>(null);

  function next() {
    if (step === 0 && title.trim().length < 4) return setErr("Dê um título ao anúncio.");
    if (step === 1 && !plats.length) return setErr("Escolha ao menos uma plataforma.");
    setErr(null); setStep((s) => Math.min(2, s + 1));
  }

  return (
    <ActionForm action={anunciarAction} className="rounded-3xl border border-line bg-white p-5 sm:p-7">
      {/* progresso */}
      <div className="mb-6">
        <div className="flex items-center justify-between text-sm font-bold"><span className="text-ink-soft">{STEPS[step]}</span><span className="text-brand-deep">{step + 1} / 3</span></div>
        <div className="mt-2 h-3 overflow-hidden rounded-full bg-bg ring-1 ring-line">
          <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${((step + 1) / 3) * 100}%` }} />
        </div>
      </div>

      {/* passo 1 */}
      <div className={step === 0 ? "flex flex-col gap-5" : "hidden"}>
        <label className="field"><span className="!text-base !text-ink">Título</span>
          <input name="title" value={title} onChange={(e) => setTitle(e.target.value)} className="input" maxLength={80}
            placeholder={role === "INFLUENCER" ? "Ex.: Reels de 30s mostrando seu produto na rotina" : "Ex.: Lançamento do cardápio de verão"} />
        </label>
        <AiTextArea name="about" label="Sobre" kind={role === "INFLUENCER" ? "servico" : "campanha"} max={500} rows={5}
          summary={role === "BRAND" ? { name: "summary", label: "Resumo (1 frase)" } : undefined}
          placeholder={role === "INFLUENCER" ? "Fale um pouco sobre o que você entrega, seu público e seu estilo." : "Conte o objetivo da campanha, o público e o que precisa ser divulgado."} />
        <ImageInput name="image" label="Imagem de fundo" shape="wide" />
        {role === "BRAND" && <ProductPicker products={products} />}
      </div>

      {/* passo 2 */}
      <div className={step === 1 ? "flex flex-col gap-5" : "hidden"}>
        <label className="field"><span className="!text-base !text-ink">{role === "INFLUENCER" ? "Serviço" : "Formato que você procura"}</span>
          <select name="format" value={format} onChange={(e) => setFormat(e.target.value)} className="input">
            {OFFER_FORMATS.map((f) => <option key={f}>{f}</option>)}
          </select>
        </label>
        {role === "INFLUENCER" && VIDEO_FORMATS.includes(format) && (
          <label className="field"><span className="!text-base !text-ink">Duração do vídeo</span>
            <input name="duration" className="input" placeholder="30 (segundos) ou 2:30" />
          </label>
        )}
        <label className="field"><span className="!text-base !text-ink">Tipo de anúncio</span>
          <select className="input" disabled value={role}>
            <option value="INFLUENCER">Contratando — ofereço meu serviço</option>
            <option value="BRAND">Contratante — quero contratar influenciadores</option>
          </select>
        </label>
        <fieldset>
          <legend className="mb-2 text-base font-bold">Plataforma</legend>
          <div className="flex flex-wrap gap-2">
            {(role === "INFLUENCER" ? platforms : PLATFORMS).map((p) => {
              const on = plats.includes(p);
              return (
                <label key={p} className={`flex w-24 cursor-pointer flex-col items-center gap-1 rounded-2xl border-[1.5px] p-3 text-xs font-semibold ${on ? "border-brand bg-brand-soft text-brand-deep shadow" : "border-line text-mute"}`}>
                  <input type="checkbox" name="platforms" value={p} checked={on} className="sr-only"
                    onChange={(e) => setPlats((x) => (e.target.checked ? [...x, p] : x.filter((y) => y !== p)))} />
                  <PlatformIcon p={p} size={30} />{PLATFORM_LABEL[p]}
                </label>
              );
            })}
          </div>
        </fieldset>
        <label className="field"><span className="!text-base !text-ink">Tags</span>
          <input name="tags" className="input" placeholder="gastronomia, joinville, lançamento" />
          <span className="text-xs font-normal text-mute">Separe por vírgula. Ajudam a aparecer nas buscas.</span>
        </label>
      </div>

      {/* passo 3 */}
      <div className={step === 2 ? "flex flex-col gap-5" : "hidden"}>
        <div>
          <div className="flex items-center justify-between">
            <span className="text-base font-bold">Prazo em</span>
            <div className="flex rounded-xl ring-1 ring-line" role="radiogroup" aria-label="Unidade do prazo">
              {(["d", "h"] as const).map((x) => (
                <label key={x} className={`cursor-pointer px-3 py-1 text-sm font-bold ${unit === x ? "rounded-xl bg-ink text-white" : "text-mute"}`}>
                  <input type="radio" name="unidade" value={x} checked={unit === x} onChange={() => setUnit(x)} className="sr-only" />{x === "d" ? "dias" : "horas"}
                </label>
              ))}
            </div>
          </div>
          <input name="prazo" inputMode="numeric" className="input mt-2 w-36" placeholder={unit === "d" ? "Dias" : "Horas"} />
        </div>

        <fieldset>
          <legend className="mb-2 text-base font-bold">Adicionais</legend>
          <p className="-mt-1 mb-2 text-xs text-mute">{role === "INFLUENCER" ? "Extras que a marca pode somar ao pedido (ex.: link na bio 24h)." : "Entregas extras desejadas."}</p>
          <ul className="flex flex-col gap-2">
            {addons.map((k) => (
              <li key={k} className="grid grid-cols-[1fr_7rem_auto] gap-2">
                <input name="addonName" className="input" placeholder="Ex.: Link na bio por 24h" aria-label="Nome do adicional" />
                <input name="addonPrice" className="input" inputMode="decimal" placeholder="R$" aria-label="Preço do adicional" />
                <button type="button" onClick={() => setAddons((a) => a.filter((x) => x !== k))} className="px-2 text-mute hover:text-danger" aria-label="Remover adicional">✕</button>
              </li>
            ))}
          </ul>
          <button type="button" onClick={() => setAddons((a) => [...a, Date.now()])} className="mt-2 grid size-11 place-items-center rounded-xl bg-bg text-2xl text-mute ring-1 ring-line hover:text-brand" aria-label="Adicionar adicional">+</button>
        </fieldset>

        <label className="field"><span className="!text-base !text-ink">{role === "INFLUENCER" ? "Preço" : "Orçamento"}</span>
          <span className="flex items-center gap-2"><b className="text-jade">R$</b><input name="price" inputMode="decimal" className="input w-40" placeholder="0,00" /></span>
        </label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="publicar" defaultChecked className="size-4 accent-brand" /> Publicar também no feed{role === "BRAND" ? " (campanhas agendadas não vão para o feed)" : ""}</label>
        {role === "BRAND" && <ScheduleField allowed={canSchedule} min={minDate} />}
      </div>

      {err && <p role="alert" className="mt-4 rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">{err}</p>}

      <div className="mt-7 flex items-center justify-between gap-3">
        {step > 0 ? <button type="button" onClick={() => setStep(step - 1)} className="btn btn-ghost">Voltar</button> : <span />}
        {step < 2
          ? <button type="button" onClick={next} className="grid size-12 place-items-center rounded-2xl border-2 border-brand text-xl text-brand-deep hover:bg-brand-soft" aria-label="Próximo passo">→</button>
          : <SubmitButton className="btn btn-hot h-12 px-8" pending="Publicando…">Finalizar</SubmitButton>}
      </div>
    </ActionForm>
  );
}
