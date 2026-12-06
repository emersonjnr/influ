"use client";
// Publicação do feed (rede social): curtir, comentar, compartilhar e seguir.
import { useState, useTransition } from "react";
import Link from "next/link";
import { Avatar } from "./ui";
import { addCommentAction, listCommentsAction, sharePostAction, toggleFollowAction, toggleLikeAction, deletePostAction } from "@/app/actions";
import { brl } from "@/lib/constants";

export type PostView = {
  id: string; text: string; imageUrl: string | null; createdAt: string; likesCount: number; commentsCount: number; sharesCount: number;
  authorId: string; authorName: string; authorRole: string; authorAvatar: string | null;
  likedByMe: boolean; followingAuthor: boolean; lastComment: { name: string; text: string } | null;
  offer: { id: string; title: string; price: number } | null; campaign: { id: string; title: string; budget: number } | null;
};
type Comment = { id: string; text: string; name: string; avatarUrl: string | null };

function ago(iso: string) {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return "agora";
  if (m < 60) return `${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h`;
  const d = Math.round(h / 24);
  return d < 30 ? `${d} d` : new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
}

const Ico = ({ d, filled }: { d: string; filled?: boolean }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>
);

export function PostCard({ p, meId }: { p: PostView; meId: string }) {
  const [liked, setLiked] = useState(p.likedByMe);
  const [likes, setLikes] = useState(p.likesCount);
  const [shares, setShares] = useState(p.sharesCount);
  const [following, setFollowing] = useState(p.followingAuthor);
  const [open, setOpen] = useState(false);
  const [comments, setComments] = useState<Comment[] | null>(null);
  const [count, setCount] = useState(p.commentsCount);
  const [text, setText] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [, start] = useTransition();
  const profile = p.authorRole === "BRAND" ? `/marcas/${p.authorId}` : `/influenciadores/${p.authorId}`;

  function like() {
    setLiked(!liked); setLikes(likes + (liked ? -1 : 1)); // resposta imediata
    start(async () => { const r = await toggleLikeAction(p.id); setLiked(r.liked); setLikes(r.likes); });
  }
  function openComments() {
    setOpen(!open);
    if (!comments) start(async () => setComments(await listCommentsAction(p.id)));
  }
  function send(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    const t = text; setText("");
    start(async () => {
      const r = await addCommentAction(p.id, t);
      if (r.ok) { setComments((c) => [r.comment, ...(c ?? [])]); setCount((n) => n + 1); } else setMsg(r.error);
    });
  }
  function share() {
    const url = `${location.origin}/feed#post-${p.id}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setMsg("Link copiado!"); setTimeout(() => setMsg(null), 2000);
    start(async () => setShares(await sharePostAction(p.id)));
  }

  return (
    <article id={`post-${p.id}`} className="overflow-hidden rounded-2xl border border-line bg-white shadow-[0_2px_10px_rgba(16,39,43,.05)]">
      <header className="flex items-center gap-3 p-4 pb-2">
        <Link href={profile}><Avatar name={p.authorName} size={42} src={p.authorAvatar} /></Link>
        <div className="min-w-0 flex-1">
          <Link href={profile} className="block truncate font-bold hover:text-brand-deep">{p.authorName}</Link>
          <p className="text-xs text-mute">{p.authorRole === "BRAND" ? "Marca" : "Influenciador"} · <time dateTime={p.createdAt} suppressHydrationWarning>{ago(p.createdAt)}</time></p>
        </div>
        {p.authorId !== meId ? (
          <button onClick={() => start(async () => setFollowing(await toggleFollowAction(p.authorId)))}
            className={`rounded-full px-3 py-1 text-sm font-bold ${following ? "bg-bg text-mute" : "bg-brand-soft text-brand-deep hover:bg-brand hover:text-white"}`}>
            {following ? "Seguindo" : "+ Seguir"}
          </button>
        ) : (
          <form action={deletePostAction}><input type="hidden" name="postId" value={p.id} /><button className="text-xs text-mute underline hover:text-danger">Apagar</button></form>
        )}
      </header>

      {p.text && <p className="whitespace-pre-line px-4 pb-3 text-[.95rem]">{p.text}</p>}
      {p.imageUrl && <img src={p.imageUrl} alt="" className="max-h-[360px] w-full bg-bg object-cover" loading="lazy" />}

      {(p.offer || p.campaign) && (
        <Link href={p.offer ? `/servicos/${p.offer.id}` : `/campanhas/${p.campaign!.id}`}
          className="flex items-center justify-between gap-3 border-b border-line bg-brand-soft px-4 py-2.5 text-sm hover:bg-[#cdf2f2]">
          <span className="min-w-0 truncate font-semibold text-brand-deep">{p.offer ? `Serviço: ${p.offer.title}` : `Campanha: ${p.campaign!.title}`}</span>
          <span className="shrink-0 font-bold text-jade">{brl(p.offer ? p.offer.price : p.campaign!.budget)} ›</span>
        </Link>
      )}

      <div className="flex items-center justify-between px-2 py-1 text-sm text-ink-soft">
        <button onClick={like} aria-pressed={liked} className={`flex items-center gap-1.5 rounded-full px-3 py-2 hover:bg-pink-soft ${liked ? "text-pink" : ""}`}>
          <Ico filled={liked} d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />
          <span className="font-semibold">{likes.toLocaleString("pt-BR")}</span><span className="sr-only">curtidas</span>
        </button>
        <button onClick={openComments} aria-expanded={open} className="flex items-center gap-1.5 rounded-full px-3 py-2 hover:bg-brand-soft">
          <Ico d="M4 5h16v11H8l-4 4z" /><span className="font-semibold">{count.toLocaleString("pt-BR")}</span><span className="sr-only">comentários</span>
        </button>
        <button onClick={share} className="flex items-center gap-1.5 rounded-full px-3 py-2 hover:bg-brand-soft">
          <Ico d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M16 6l-4-4-4 4M12 2v13" /><span className="font-semibold">{shares.toLocaleString("pt-BR")}</span><span className="sr-only">compartilhamentos</span>
        </button>
        {(p.offer || p.campaign) ? (
          <Link href={p.offer ? `/servicos/${p.offer.id}` : `/campanhas/${p.campaign!.id}`} className="rounded-full bg-hot px-3 py-1.5 text-xs font-bold text-white hover:bg-[#e9560a]">
            {p.offer ? "Contratar" : "Participar"}
          </Link>
        ) : <span className="w-8" />}
      </div>
      {msg && <p role="status" className="px-4 pb-2 text-xs font-semibold text-brand-deep">{msg}</p>}

      {!open && p.lastComment && (
        <button onClick={openComments} className="block w-full px-4 pb-3 text-left text-sm">
          <b>{p.lastComment.name}</b> <span className="text-ink-soft">{p.lastComment.text}</span>
          {count > 1 && <span className="mt-0.5 block text-xs text-mute">Ver todos os {count} comentários</span>}
        </button>
      )}
      {open && (
        <div className="border-t border-line px-4 py-3">
          <form onSubmit={send} className="flex gap-2">
            <label className="sr-only" htmlFor={`c-${p.id}`}>Comentar</label>
            <input id={`c-${p.id}`} value={text} onChange={(e) => setText(e.target.value)} placeholder="Escreva um comentário" className="input rounded-full py-2" />
            <button className="btn btn-sm" disabled={!text.trim()}>Enviar</button>
          </form>
          <ul className="mt-3 flex max-h-72 flex-col gap-2.5 overflow-y-auto">
            {comments === null && <li className="text-sm text-mute">Carregando…</li>}
            {comments?.length === 0 && <li className="text-sm text-mute">Seja o primeiro a comentar.</li>}
            {comments?.map((c) => (
              <li key={c.id} className="flex gap-2 text-sm">
                <Avatar name={c.name} size={28} src={c.avatarUrl} />
                <p className="rounded-2xl bg-bg px-3 py-1.5"><b>{c.name}</b> {c.text}</p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </article>
  );
}
