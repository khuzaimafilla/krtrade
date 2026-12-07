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

// PUT /api/trades/[id] — update a trade
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;
    const body = await req.json();
    const {
      pair, type, entryPrice, exitPrice, stopLoss, takeProfit,
      lotSize, pnl, rrRatio, strategy, notes, screenshotUrl,
    } = body;

    // Ensure trade belongs to the current user
    const existing = await prisma.trade.findFirst({
      where: { id, userId: session.user.id },
    });
    if (!existing) {
      return NextResponse.json({ error: 'Trade not found' }, { status: 404 });
    }

    if (type !== undefined && type !== 'BUY' && type !== 'SELL') {
      return NextResponse.json({ error: 'Type harus BUY atau SELL' }, { status: 400 });
    }

    if (entryPrice !== undefined && !Number.isFinite(Number(entryPrice))) {
      return NextResponse.json({ error: 'Entry price tidak valid' }, { status: 400 });
    }
    if (exitPrice !== undefined && !Number.isFinite(Number(exitPrice))) {
      return NextResponse.json({ error: 'Exit price tidak valid' }, { status: 400 });
    }
    if (lotSize !== undefined && (!Number.isFinite(Number(lotSize)) || Number(lotSize) <= 0)) {
      return NextResponse.json({ error: 'Lot size tidak valid' }, { status: 400 });
    }
    if (pnl !== undefined && !Number.isFinite(Number(pnl))) {
      return NextResponse.json({ error: 'PnL tidak valid' }, { status: 400 });
    }
    if (screenshotUrl && typeof screenshotUrl === 'string' && screenshotUrl.trim() !== '' && !sanitizeChartUrl(screenshotUrl)) {
      return NextResponse.json({ error: 'URL chart harus berupa http:// atau https://' }, { status: 400 });
    }

    const numPnl = pnl !== undefined ? Number(pnl) : undefined;
    const status = numPnl !== undefined ? (numPnl > 0 ? 'WIN' : numPnl < 0 ? 'LOSS' : 'OPEN') : undefined;

    const updated = await prisma.trade.update({
      where: { id },
      data: {
        ...(typeof pair === 'string' && pair.trim() && { pair: pair.trim().slice(0, 32) }),
        ...(type && { type }),
        ...(entryPrice !== undefined && { entryPrice: Number(entryPrice) }),
        ...(exitPrice !== undefined && { exitPrice: Number(exitPrice) }),
        ...(stopLoss !== undefined && { stopLoss: stopLoss ? Number(stopLoss) : null }),
        ...(takeProfit !== undefined && { takeProfit: takeProfit ? Number(takeProfit) : null }),
        ...(lotSize !== undefined && { lotSize: Number(lotSize) }),
        ...(numPnl !== undefined && { pnl: numPnl, status }),
        ...(rrRatio !== undefined && Number.isFinite(Number(rrRatio)) && { rrRatio: Number(rrRatio) }),
        ...(typeof strategy === 'string' && { strategy: strategy.trim().slice(0, 100) || 'Manual' }),
        ...(typeof notes === 'string' && { notes: notes.slice(0, 2000) }),
        ...(screenshotUrl !== undefined && { chartUrl: sanitizeChartUrl(screenshotUrl) }),
      },
    });

    return NextResponse.json({
      trade: {
        id: updated.id,
        pair: updated.pair,
        type: updated.type as 'BUY' | 'SELL',
        entryPrice: updated.entryPrice,
        exitPrice: updated.exitPrice,
        lotSize: updated.lotSize,
        pnl: updated.pnl,
        rrRatio: updated.rrRatio ?? 0,
        strategy: updated.strategy ?? 'Manual',
        notes: updated.notes ?? '',
        screenshotUrl: updated.chartUrl ?? undefined,
        date: updated.createdAt.toISOString(),
      },
    });
  } catch (error) {
    console.error('PUT /api/trades/[id] error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

// DELETE /api/trades/[id] — delete a trade
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;

    // Ensure trade belongs to current user
    const existing = await prisma.trade.findFirst({
      where: { id, userId: session.user.id },
    });
    if (!existing) {
      return NextResponse.json({ error: 'Trade not found' }, { status: 404 });
    }

    await prisma.trade.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('DELETE /api/trades/[id] error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
