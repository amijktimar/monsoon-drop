import { db } from "@/db";
import { scores } from "@/db/schema";
import { desc } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const rows = await db.select().from(scores).orderBy(desc(scores.score)).limit(10);
    return Response.json({ scores: rows });
  } catch {
    return Response.json({ scores: [] });
  }
}

export async function POST(req: Request) {
  try {
    const b = (await req.json()) as Record<string, unknown>;
    const clamp = (v: unknown, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.floor(Number(v) || 0)));
    const name = String(b.name ?? "খেলোয়াড়").trim().slice(0, 20) || "খেলোয়াড়";
    const map = String(b.map ?? "dhaka").slice(0, 20);
    const kills = clamp(b.kills, 0, 60);
    const placement = clamp(b.placement, 1, 30) || 30;
    const survivalSec = clamp(b.survivalSec, 0, 7200);
    const score = kills * 100 + (31 - placement) * 20 + (placement === 1 ? 300 : 0) + Math.floor(survivalSec / 10);
    await db.insert(scores).values({ name, map, kills, placement, survivalSec, score });
    return Response.json({ ok: true, score });
  } catch {
    return Response.json({ ok: false }, { status: 400 });
  }
}
