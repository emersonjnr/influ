import { requireUser } from "@/lib/auth";
import { listNotifications } from "@/lib/notify";
import { PageTitle } from "@/components/ui";
import { NoticeRow } from "@/components/bell";
import { markAllReadAction } from "@/app/actions";

export const metadata = { title: "Notificações" };
export const dynamic = "force-dynamic";

export default async function Notificacoes() {
  const me = await requireUser();
  const all = await listNotifications(me.id, 100);
  const items = all.map((n) => ({ id: n.id, kind: n.kind, title: n.title, body: n.body, count: n.count,
    readAt: n.readAt?.toISOString() ?? null, createdAt: n.createdAt.toISOString() }));
  const startOfDay = new Date(); startOfDay.setHours(0, 0, 0, 0);
  const groups = [
    ["Hoje", items.filter((n) => new Date(n.createdAt) >= startOfDay)],
    ["Antes", items.filter((n) => new Date(n.createdAt) < startOfDay)],
  ] as const;
  const unread = items.filter((n) => !n.readAt).length;

  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle title="Notificações" sub={unread ? `${unread} não lida${unread > 1 ? "s" : ""}` : "Tudo em dia ✨"}
        action={unread > 0 && <form action={markAllReadAction}><button className="btn btn-ghost btn-sm">Marcar todas como lidas</button></form>} />
      {!items.length && (
        <div className="panel p-10 text-center">
          <p className="text-4xl">🔔</p>
          <p className="mt-2 font-bold">Nenhuma notificação ainda</p>
          <p className="text-sm text-mute">Propostas, pagamentos, entregas, curtidas e novos seguidores aparecem aqui.</p>
        </div>
      )}
      {groups.map(([label, list]) => list.length > 0 && (
        <section key={label} className="mb-6">
          <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-mute">{label}</h2>
          <div className="panel flex flex-col gap-1 p-2">{list.map((n) => <NoticeRow key={n.id} n={n} />)}</div>
        </section>
      ))}
    </div>
  );
}
