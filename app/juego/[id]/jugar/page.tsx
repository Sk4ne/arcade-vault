import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { GamePlayer } from "@/components/game-player";
import { GAMES, getGame } from "@/lib/data";

export function generateStaticParams() {
  return GAMES.map((g) => ({ id: g.id }));
}

export async function generateMetadata({ params }: PageProps<"/juego/[id]/jugar">): Promise<Metadata> {
  const { id } = await params;
  const game = getGame(id);
  if (!game) return { title: "Juego no encontrado" };
  return { title: `Jugando ${game.title} · Arcade Vault` };
}

// The page itself stays URL-independent (shared App Shell); `params` is only
// awaited inside <Suspense>, as required by Partial Prefetching.
export default function PlayPage({ params }: PageProps<"/juego/[id]/jugar">) {
  return (
    <Suspense fallback={<div className="fade-in" style={{ padding: 40, textAlign: "center" }}>CARGANDO…</div>}>
      <Player params={params} />
    </Suspense>
  );
}

async function Player({ params }: Pick<PageProps<"/juego/[id]/jugar">, "params">) {
  const { id } = await params;
  const game = getGame(id);
  if (!game) notFound();

  return <GamePlayer game={game} />;
}
