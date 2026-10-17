"use client";
import { useState, useTransition } from "react";
import { toggleFollowAction } from "@/app/actions";

export function FollowButton({ targetId, initial, big = false }: { targetId: string; initial: boolean; big?: boolean }) {
  const [on, setOn] = useState(initial);
  const [pending, start] = useTransition();
  return (
    <button type="button" disabled={pending} aria-pressed={on}
      onClick={() => start(async () => { setOn(!on); setOn(await toggleFollowAction(targetId)); })}
      className={`shrink-0 rounded-full font-bold ${big ? "px-4 py-2 text-sm" : "px-3 py-1 text-xs"} ${on ? "bg-bg text-mute ring-1 ring-line" : "bg-brand text-white hover:bg-brand-deep"}`}>
      {on ? "Seguindo" : "Seguir"}
    </button>
  );
}
