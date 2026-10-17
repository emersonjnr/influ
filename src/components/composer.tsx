"use client";
// "Compartilhe um anúncio..." — cria uma publicação no feed (texto + foto).
import { useState } from "react";
import { ActionForm, SubmitButton } from "./forms";
import { ImageInput } from "./image-input";
import { createPostAction } from "@/app/actions";
import { Avatar } from "./ui";

export function Composer({ name, avatarUrl }: { name: string; avatarUrl: string | null }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-2xl border border-line bg-white p-4 shadow-[0_2px_10px_rgba(16,39,43,.05)]">
      {!open ? (
        <button onClick={() => setOpen(true)} className="flex w-full items-center gap-3 text-left">
          <Avatar name={name} size={40} src={avatarUrl} />
          <span className="flex-1 rounded-full border-[1.5px] border-line px-4 py-2.5 text-mute hover:border-brand">Compartilhe um anúncio, um bastidor ou um resultado…</span>
        </button>
      ) : (
        <ActionForm action={createPostAction} className="flex flex-col gap-3">
          <div className="flex gap-3">
            <Avatar name={name} size={40} src={avatarUrl} />
            <label className="sr-only" htmlFor="post-text">Texto</label>
            <textarea id="post-text" name="text" autoFocus className="input min-h-24 flex-1" placeholder="O que você quer mostrar hoje?" />
          </div>
          <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-[1fr_auto]">
            <ImageInput name="image" label="Foto (opcional)" shape="wide" />
            <div className="flex gap-2">
              <button type="button" onClick={() => setOpen(false)} className="btn btn-ghost">Cancelar</button>
              <SubmitButton className="btn btn-hot" pending="Publicando…">Publicar</SubmitButton>
            </div>
          </div>
        </ActionForm>
      )}
    </div>
  );
}
