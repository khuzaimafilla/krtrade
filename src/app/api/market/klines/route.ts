import { NextRequest, NextResponse } from 'next/server';
import { getSymbolMeta, TIMEFRAME_OPTIONS, ChartTimeframe } from '@/lib/chart/symbols';
import { generateRealisticFallbackCandles, OHLCVCandle } from '@/lib/chart/indicators';

export const dynamic = 'force-dynamic';

async function fetchBinanceKlines(binanceSymbol: string, interval: string): Promise<OHLCVCandle[] | null> {
  const hosts = ['https://data-api.binance.vision', 'https://api.binance.com'];
  for (const host of hosts) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 4500);
      const res = await fetch(
        `${host}/api/v3/klines?symbol=${encodeURIComponent(binanceSymbol)}&interval=${encodeURIComponent(interval)}&limit=240`,
        { signal: controller.signal, cache: 'no-store' }
      );
      clearTimeout(timeout);
      if (!res.ok) continue;
      const raw = await res.json();
      if (!Array.isArray(raw) || raw.length === 0) continue;

      return raw.map((item: unknown[]) => ({
        time: Math.floor(Number(item[0]) / 1000),
        open: Number(item[1]),
        high: Number(item[2]),
        low: Number(item[3]),
        close: Number(item[4]),
        volume: Number(item[5]),
      }));
    } catch {
      // try next host
    }
  }
  return null;
}

async function fetchYahooKlines(
  yahooSymbol: string,
  interval: string,
  range: string
): Promise<OHLCVCandle[] | null> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4500);
    const res = await fetch(
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSymbol)}?interval=${encodeURIComponent(interval)}&range=${encodeURIComponent(range)}`,
      {
        signal: controller.signal,
        cache: 'no-store',
        headers: {
          'User-Agent': 'Mozilla/5.0',
        },
      }
    );
    clearTimeout(timeout);
    if (!res.ok) return null;

    const json = await res.json();
    const result = json?.chart?.result?.[0];
    const timestamps: number[] = result?.timestamp;
    const quote = result?.indicators?.quote?.[0];
    if (!Array.isArray(timestamps) || !quote) return null;

    const candles: OHLCVCandle[] = [];
    for (let i = 0; i < timestamps.length; i++) {
      const open = quote.open?.[i];
      const high = quote.high?.[i];
      const low = quote.low?.[i];
      const close = quote.close?.[i];
      const volume = quote.volume?.[i] ?? 0;

      if (
        typeof open === 'number' &&
        typeof high === 'number' &&
        typeof low === 'number' &&
        typeof close === 'number' &&
        Number.isFinite(open) &&
        Number.isFinite(close)
      ) {
        candles.push({
          time: timestamps[i],
          open,
          high,
          low,
          close,
          volume: typeof volume === 'number' && Number.isFinite(volume) ? volume : 0,
        });
      }
    }

    // Deduplicate & ensure ascending time order for lightweight-charts
    const unique = new Map<number, OHLCVCandle>();
    candles.forEach((c) => unique.set(c.time, c));
    const sorted = Array.from(unique.values()).sort((a, b) => a.time - b.time);
    return sorted.length > 5 ? sorted : null;
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const symbolParam = searchParams.get('symbol') || 'BTC/USDT';
  const tfParam = (searchParams.get('tf') || '1d') as ChartTimeframe;

  const meta = getSymbolMeta(symbolParam);
  const tfMeta = TIMEFRAME_OPTIONS.find((t) => t.value === tfParam) ?? TIMEFRAME_OPTIONS[6]; // default D1

  let candles: OHLCVCandle[] | null = null;
  let source: 'live' | 'simulated' = 'simulated';

  if (meta.binanceSymbol) {
    candles = await fetchBinanceKlines(meta.binanceSymbol, tfMeta.binance);
    if (candles) source = 'live';
  }

  if (!candles && meta.yahooSymbol) {
    candles = await fetchYahooKlines(meta.yahooSymbol, tfMeta.yahooInterval, tfMeta.yahooRange);
    if (candles) source = 'live';
  }

  if (!candles) {
    const tfScale = Math.sqrt(tfMeta.seconds / 3600);
    candles = generateRealisticFallbackCandles(
      meta.basePrice,
      meta.volatility * Math.max(0.25, tfScale),
      tfMeta.seconds,
      200,
      `${meta.symbol}-${tfMeta.value}`
    );
    source = 'simulated';
  }

  return NextResponse.json({
    symbol: meta.symbol,
    timeframe: tfMeta.value,
    source,
    candles,
  });
}
