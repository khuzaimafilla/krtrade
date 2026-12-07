import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

function sanitizeChartUrl(url: unknown): string | null {
  if (typeof url !== 'string' || !url.trim()) return null;
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

// POST /api/trades/restore — replace current user's trades from backup JSON
export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const rawTrades = body?.trades;

    if (!Array.isArray(rawTrades)) {
      return NextResponse.json({ error: 'Format data trades tidak valid' }, { status: 400 });
    }

    if (rawTrades.length > 5000) {
      return NextResponse.json({ error: 'Maksimal 5000 transaksi per restore' }, { status: 400 });
    }

    const userId = session.user.id;
    const prepared = rawTrades
      .filter((t) => t && typeof t === 'object' && typeof t.pair === 'string' && t.pair.trim() !== '')
      .map((t) => {
        const type = t.type === 'SELL' ? 'SELL' : 'BUY';
        const entryPrice = Number.isFinite(Number(t.entryPrice)) ? Number(t.entryPrice) : 0;
        const exitPrice = Number.isFinite(Number(t.exitPrice)) ? Number(t.exitPrice) : 0;
        const lotSize = Number.isFinite(Number(t.lotSize)) && Number(t.lotSize) > 0 ? Number(t.lotSize) : 0.01;
        const pnl = Number.isFinite(Number(t.pnl)) ? Number(t.pnl) : 0;
        const rrRatio = Number.isFinite(Number(t.rrRatio)) ? Number(t.rrRatio) : 0;
        const status = pnl > 0 ? 'WIN' : pnl < 0 ? 'LOSS' : 'OPEN';
        const parsedDate = t.date ? new Date(t.date) : new Date();
        const createdAt = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;

        return {
          userId,
          pair: String(t.pair).trim().slice(0, 32),
          type,
          entryPrice,
          exitPrice,
          lotSize,
          pnl,
          rrRatio,
          strategy: typeof t.strategy === 'string' && t.strategy.trim() ? t.strategy.trim().slice(0, 100) : 'Manual',
          notes: typeof t.notes === 'string' ? t.notes.slice(0, 2000) : '',
          chartUrl: sanitizeChartUrl(t.screenshotUrl),
          status,
          createdAt,
        };
      });

    await prisma.$transaction(async (tx) => {
      await tx.trade.deleteMany({ where: { userId } });
      if (prepared.length > 0) {
        await tx.trade.createMany({ data: prepared });
      }
    });

    const restored = await prisma.trade.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });

    const mapped = restored.map((t) => ({
      id: t.id,
      pair: t.pair,
      type: t.type as 'BUY' | 'SELL',
      entryPrice: t.entryPrice,
      exitPrice: t.exitPrice,
      lotSize: t.lotSize,
      pnl: t.pnl,
      rrRatio: t.rrRatio ?? 0,
      strategy: t.strategy ?? 'Manual',
      notes: t.notes ?? '',
      screenshotUrl: t.chartUrl ?? undefined,
      date: t.createdAt.toISOString(),
    }));

    return NextResponse.json({ trades: mapped });
  } catch (error) {
    console.error('POST /api/trades/restore error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
