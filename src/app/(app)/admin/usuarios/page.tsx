// CONTAS E MODERAÇÃO — todas as contas num lugar só, com busca e filtros.
// Clique numa conta para ver o histórico e advertir, suspender, banir ou excluir.
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { listAccounts } from "@/lib/moderation-admin";
import { StatusBadge } from "@/components/admin-ui";
import { brl, dateBR, MAX_STRIKES } from "@/lib/constants";
import { Avatar, PageTitle } from "@/components/ui";

export const metadata = { title: "Contas e moderação" };
export const dynamic = "force-dynamic";

const ROLE: Record<string, string> = { INFLUENCER: "Influenciador", BRAND: "Marca", AGENCY: "Agência", ADMIN: "Admin" };

type SP = { q?: string; papel?: string; situacao?: string; advertidas?: string; p?: string; excluida?: string };

export default async function Accounts({ searchParams }: { searchParams: Promise<SP> }) {
  await requireUser("ADMIN");
  const sp = await searchParams;
  const { rows, hasMore, page, counts } = await listAccounts({ q: sp.q, role: sp.papel, status: sp.situacao, strikes: sp.advertidas === "1", page: Number(sp.p) || 1 });
  const qs = (extra: Record<string, string>) => "?" + new URLSearchParams(Object.entries({ ...sp, ...extra }).filter(([, v]) => v) as [string, string][]).toString();
  return (
    <div className="flex flex-col gap-5">
      <PageTitle title="Contas e moderação" sub="Busque qualquer conta. Advertências do chat aparecem aqui; a escada é: advertir → suspender → banir." />
      {sp.excluida && <p className="rounded-xl bg-jade-soft p-3 text-sm text-jade">Conta excluída e dados pessoais apagados.</p>}

      <dl className="grid grid-cols-3 gap-2 sm:gap-3">
        <Link href="/admin/usuarios" className="panel min-w-0 p-2.5 hover:ring-brand sm:p-4"><dt className="text-xs leading-tight text-mute [overflow-wrap:anywhere]">Contas</dt><dd className="display text-2xl font-extrabold">{counts.total}</dd></Link>
        <Link href={qs({ advertidas: "1", situacao: "", p: "" })} className="panel min-w-0 p-2.5 hover:ring-brand sm:p-4"><dt className="text-xs leading-tight text-mute [overflow-wrap:anywhere]">Com advertência</dt><dd className="display text-2xl font-extrabold text-amber-700">{counts.warned}</dd></Link>
        <Link href={qs({ situacao: "BLOQUEADAS", advertidas: "", p: "" })} className="panel min-w-0 p-2.5 hover:ring-brand sm:p-4"><dt className="text-xs leading-tight text-mute [overflow-wrap:anywhere]">Suspensas/banidas</dt><dd className="display text-2xl font-extrabold text-danger">{counts.blocked}</dd></Link>
      </dl>

      <form className="panel grid grid-cols-1 gap-3 p-4 sm:grid-cols-[1fr_auto_auto_auto]" role="search">
        <label className="sr-only" htmlFor="q">Buscar</label>
        <input id="q" name="q" defaultValue={sp.q} className="input" placeholder="Nome, e-mail, @ ou empresa" />
        <select name="papel" defaultValue={sp.papel ?? ""} className="input" aria-label="Tipo de conta">
          <option value="">Todos os tipos</option><option value="INFLUENCER">Influenciadores</option><option value="BRAND">Marcas</option><option value="AGENCY">Agências</option>
        </select>
        <select name="situacao" defaultValue={sp.situacao ?? ""} className="input" aria-label="Situação">
          <option value="">Qualquer situação</option><option value="ATIVAS">Ativas</option><option value="BLOQUEADAS">Suspensas ou banidas</option>
        </select>
        <button className="btn">Buscar</button>
        <label className="flex items-center gap-2 text-sm sm:col-span-4"><input type="checkbox" name="advertidas" value="1" defaultChecked={sp.advertidas === "1"} /> Só contas com advertência</label>
      </form>

      {rows.length ? (
        <ul className="panel divide-y divide-line">
          {rows.map((u) => (
            <li key={u.id}>
              <Link href={`/admin/usuarios/${u.id}`} className="flex flex-wrap items-center gap-3 px-4 py-3 hover:bg-brand-soft/40">
                <Avatar name={u.company ?? u.name} src={u.avatarUrl} size={40} />
                <div className="min-w-0 flex-1 basis-48">
                  <p className="truncate font-bold">{u.company ?? u.name}</p>{u.handle && <p className="truncate text-sm text-mute">{u.handle}</p>}
                  <p className="truncate text-xs text-mute">{ROLE[u.role]} · {u.email} · {u.city ?? "—"}/{u.state ?? "—"} · desde {dateBR(u.createdAt)}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {u.strikes > 0 && <span className={`badge ${u.strikes >= MAX_STRIKES ? "bg-danger-soft text-danger" : "bg-amber-100 text-amber-800"}`}>⚠️ {u.strikes}/{MAX_STRIKES}</span>}
                  {u.flagged > 0 && <span className="badge bg-violet-soft text-violet">{u.flagged} msg bloqueada{u.flagged > 1 ? "s" : ""}</span>}
                  {u.disputes > 0 && <span className="badge bg-bg">{u.disputes} disputa{u.disputes > 1 ? "s" : ""}</span>}
                  {u.balance > 0 && <span className="badge bg-bg">saldo {brl(u.balance)}</span>}
                  <StatusBadge u={u} />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      ) : <p className="panel p-8 text-center text-mute">Nenhuma conta encontrada.</p>}
      <div className="flex justify-between">
        {page > 1 ? <Link href={qs({ p: String(page - 1) })} className="btn btn-ghost btn-sm">← Anteriores</Link> : <span />}
        {hasMore && <Link href={qs({ p: String(page + 1) })} className="btn btn-ghost btn-sm">Próximas →</Link>}
      </div>
    </div>
  );
}
