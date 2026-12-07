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

// GET /api/trades — fetch all trades for current user
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const trades = await prisma.trade.findMany({
      where: { userId: session.user.id },
      orderBy: { createdAt: 'desc' },
    });

    // Map Prisma Trade → KRTrade TradeLog interface
    const mapped = trades.map((t) => ({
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
    console.error('GET /api/trades error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

// POST /api/trades — create new trade
export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const {
      pair, type, entryPrice, exitPrice, stopLoss, takeProfit,
      lotSize, pnl, rrRatio, strategy, notes, screenshotUrl,
    } = body;

    if (typeof pair !== 'string' || !pair.trim()) {
      return NextResponse.json({ error: 'Pair wajib diisi' }, { status: 400 });
    }

    if (type !== 'BUY' && type !== 'SELL') {
      return NextResponse.json({ error: 'Type harus BUY atau SELL' }, { status: 400 });
    }

    const numEntry = Number(entryPrice);
    const numExit = Number(exitPrice);
    const numLot = Number(lotSize);
    const numPnl = Number(pnl ?? 0);

    if (
      !Number.isFinite(numEntry) ||
      !Number.isFinite(numExit) ||
      !Number.isFinite(numLot) ||
      numLot <= 0 ||
      !Number.isFinite(numPnl)
    ) {
      return NextResponse.json({ error: 'Nilai angka trade tidak valid' }, { status: 400 });
    }

    const numSl = stopLoss !== undefined && stopLoss !== null && stopLoss !== '' ? Number(stopLoss) : null;
    const numTp = takeProfit !== undefined && takeProfit !== null && takeProfit !== '' ? Number(takeProfit) : null;
    const numRr = rrRatio !== undefined && rrRatio !== null && rrRatio !== '' ? Number(rrRatio) : null;

    if (
      (numSl !== null && !Number.isFinite(numSl)) ||
      (numTp !== null && !Number.isFinite(numTp)) ||
      (numRr !== null && !Number.isFinite(numRr))
    ) {
      return NextResponse.json({ error: 'Nilai SL/TP/RR tidak valid' }, { status: 400 });
    }

    if (screenshotUrl && typeof screenshotUrl === 'string' && screenshotUrl.trim() !== '' && !sanitizeChartUrl(screenshotUrl)) {
      return NextResponse.json({ error: 'URL chart harus berupa http:// atau https://' }, { status: 400 });
    }

    const status = numPnl > 0 ? 'WIN' : numPnl < 0 ? 'LOSS' : 'OPEN';

    const trade = await prisma.trade.create({
      data: {
        userId: session.user.id,
        pair: pair.trim().slice(0, 32),
        type,
        entryPrice: numEntry,
        exitPrice: numExit,
        stopLoss: numSl,
        takeProfit: numTp,
        lotSize: numLot,
        pnl: numPnl,
        rrRatio: numRr,
        strategy: typeof strategy === 'string' && strategy.trim() ? strategy.trim().slice(0, 100) : 'Manual',
        notes: typeof notes === 'string' ? notes.slice(0, 2000) : '',
        chartUrl: sanitizeChartUrl(screenshotUrl),
        status,
      },
    });

    return NextResponse.json({
      trade: {
        id: trade.id,
        pair: trade.pair,
        type: trade.type as 'BUY' | 'SELL',
        entryPrice: trade.entryPrice,
        exitPrice: trade.exitPrice,
        lotSize: trade.lotSize,
        pnl: trade.pnl,
        rrRatio: trade.rrRatio ?? 0,
        strategy: trade.strategy ?? 'Manual',
        notes: trade.notes ?? '',
        screenshotUrl: trade.chartUrl ?? undefined,
        date: trade.createdAt.toISOString(),
      },
    }, { status: 201 });
  } catch (error) {
    console.error('POST /api/trades error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
