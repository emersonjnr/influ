import { isBlocked } from "@/lib/account-status";
import { dateBR } from "@/lib/constants";

export function StatusBadge({ u }: { u: { status: string; suspendedUntil: Date | null } }) {
  if (u.status === "BANIDO") return <span className="badge bg-danger-soft text-danger">Banida</span>;
  if (isBlocked({ ...u })) return <span className="badge bg-amber-100 text-amber-800">Suspensa até {dateBR(u.suspendedUntil!)}</span>;
  return <span className="badge bg-jade-soft text-jade">Ativa</span>;
}

