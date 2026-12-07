import { NextResponse } from 'next/server';
import { MARKET_SYMBOLS } from '@/lib/chart/symbols';

export const dynamic = 'force-dynamic';

export interface TickerQuote {
  symbol: string;
  price: number;
  changePercent: number;
  source: 'live' | 'simulated';
}

let cachedTickers: { timestamp: number; data: Record<string, TickerQuote> } | null = null;
const CACHE_TTL_MS = 8000;

async function fetchBinanceTickers(): Promise<Record<string, { price: number; changePercent: number }>> {
  const binanceSymbols = MARKET_SYMBOLS.filter((m) => m.binanceSymbol).map((m) => m.binanceSymbol!);
  if (binanceSymbols.length === 0) return {};

  const hosts = ['https://data-api.binance.vision', 'https://api.binance.com'];
  const symbolsParam = encodeURIComponent(JSON.stringify(binanceSymbols));

  for (const host of hosts) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3500);
      const res = await fetch(`${host}/api/v3/ticker/24hr?symbols=${symbolsParam}`, {
        signal: controller.signal,
        cache: 'no-store',
      });
      clearTimeout(timeout);
      if (!res.ok) continue;
      const arr = await res.json();
      if (!Array.isArray(arr)) continue;

      const map: Record<string, { price: number; changePercent: number }> = {};
      arr.forEach((item: { symbol?: string; lastPrice?: string; priceChangePercent?: string }) => {
        if (item.symbol) {
          map[item.symbol] = {
            price: Number(item.lastPrice) || 0,
            changePercent: Number(item.priceChangePercent) || 0,
          };
        }
      });
      return map;
    } catch {
      // try next host
    }
  }
  return {};
}

async function fetchYahooSingleQuote(yahooSymbol: string): Promise<{ price: number; changePercent: number } | null> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSymbol)}?interval=1d&range=2d`,
      {
        signal: controller.signal,
        cache: 'no-store',
        headers: { 'User-Agent': 'Mozilla/5.0' },
      }
    );
    clearTimeout(timeout);
    if (!res.ok) return null;
    const json = await res.json();
    const meta = json?.chart?.result?.[0]?.meta;
    const price = Number(meta?.regularMarketPrice);
    const prevClose = Number(meta?.chartPreviousClose ?? meta?.previousClose);
    if (!Number.isFinite(price) || price <= 0) return null;
    const changePercent =
      Number.isFinite(prevClose) && prevClose > 0
        ? ((price - prevClose) / prevClose) * 100
        : 0;
    return { price, changePercent };
  } catch {
    return null;
  }
}

export async function GET() {
  if (cachedTickers && Date.now() - cachedTickers.timestamp < CACHE_TTL_MS) {
    return NextResponse.json({ tickers: cachedTickers.data });
  }

  const binanceMap = await fetchBinanceTickers();

  // Fetch non-crypto (Metals & Forex) concurrently
  const nonCrypto = MARKET_SYMBOLS.filter((m) => !m.binanceSymbol && m.yahooSymbol);
  const yahooEntries = await Promise.all(
    nonCrypto.map(async (m) => {
      const q = await fetchYahooSingleQuote(m.yahooSymbol!);
      return [m.symbol, q] as const;
    })
  );
  const yahooMap = new Map(yahooEntries);

  const tickers: Record<string, TickerQuote> = {};
  const tickMinute = Math.floor(Date.now() / 15000);

  MARKET_SYMBOLS.forEach((m, idx) => {
    if (m.binanceSymbol && binanceMap[m.binanceSymbol]?.price) {
      const b = binanceMap[m.binanceSymbol];
      tickers[m.symbol] = {
        symbol: m.symbol,
        price: b.price,
        changePercent: Number(b.changePercent.toFixed(2)),
        source: 'live',
      };
      return;
    }

    const y = yahooMap.get(m.symbol);
    if (y && y.price) {
      tickers[m.symbol] = {
        symbol: m.symbol,
        price: y.price,
        changePercent: Number(y.changePercent.toFixed(2)),
        source: 'live',
      };
      return;
    }

    // Smooth simulated fallback oscillation
    const wave = Math.sin(tickMinute * 0.4 + idx * 1.7) * 0.008;
    const price = Number((m.basePrice * (1 + wave)).toFixed(m.decimals));
    const changePercent = Number((wave * 100 * 1.8).toFixed(2));
    tickers[m.symbol] = {
      symbol: m.symbol,
      price,
      changePercent,
      source: 'simulated',
    };
  });

  cachedTickers = { timestamp: Date.now(), data: tickers };
  return NextResponse.json({ tickers });
}
