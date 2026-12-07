export type AssetCategory = 'KRIPTO' | 'LOGAM' | 'FOREX';

export type ChartTimeframe = '1m' | '5m' | '15m' | '30m' | '1h' | '4h' | '1d' | '1w';

export interface MarketSymbol {
  symbol: string;       // e.g. 'BTC/USDT'
  name: string;         // e.g. 'Bitcoin'
  category: AssetCategory;
  binanceSymbol?: string;
  yahooSymbol?: string;
  decimals: number;
  basePrice: number;
  volatility: number;
  contractSize: number; // units per 1.0 lot for PnL simulation
  spread: number;
}

export const TIMEFRAME_OPTIONS: { value: ChartTimeframe; label: string; seconds: number; binance: string; yahooInterval: string; yahooRange: string }[] = [
  { value: '1m', label: 'M1', seconds: 60, binance: '1m', yahooInterval: '1m', yahooRange: '1d' },
  { value: '5m', label: 'M5', seconds: 300, binance: '5m', yahooInterval: '5m', yahooRange: '5d' },
  { value: '15m', label: 'M15', seconds: 900, binance: '15m', yahooInterval: '15m', yahooRange: '5d' },
  { value: '30m', label: 'M30', seconds: 1800, binance: '30m', yahooInterval: '30m', yahooRange: '1mo' },
  { value: '1h', label: 'H1', seconds: 3600, binance: '1h', yahooInterval: '60m', yahooRange: '1mo' },
  { value: '4h', label: 'H4', seconds: 14400, binance: '4h', yahooInterval: '60m', yahooRange: '3mo' },
  { value: '1d', label: 'D1', seconds: 86400, binance: '1d', yahooInterval: '1d', yahooRange: '1y' },
  { value: '1w', label: 'W1', seconds: 604800, binance: '1w', yahooInterval: '1wk', yahooRange: '5y' },
];

export const MARKET_SYMBOLS: MarketSymbol[] = [
  // KRIPTO
  {
    symbol: 'BTC/USDT',
    name: 'Bitcoin',
    category: 'KRIPTO',
    binanceSymbol: 'BTCUSDT',
    yahooSymbol: 'BTC-USD',
    decimals: 2,
    basePrice: 84500,
    volatility: 650,
    contractSize: 1,
    spread: 2.5,
  },
  {
    symbol: 'ETH/USDT',
    name: 'Ethereum',
    category: 'KRIPTO',
    binanceSymbol: 'ETHUSDT',
    yahooSymbol: 'ETH-USD',
    decimals: 2,
    basePrice: 2850,
    volatility: 45,
    contractSize: 1,
    spread: 0.4,
  },
  {
    symbol: 'SOL/USDT',
    name: 'Solana',
    category: 'KRIPTO',
    binanceSymbol: 'SOLUSDT',
    yahooSymbol: 'SOL-USD',
    decimals: 3,
    basePrice: 148.5,
    volatility: 3.2,
    contractSize: 10,
    spread: 0.05,
  },
  {
    symbol: 'XRP/USDT',
    name: 'Ripple',
    category: 'KRIPTO',
    binanceSymbol: 'XRPUSDT',
    yahooSymbol: 'XRP-USD',
    decimals: 4,
    basePrice: 2.15,
    volatility: 0.04,
    contractSize: 100,
    spread: 0.001,
  },
  {
    symbol: 'DOGE/USDT',
    name: 'Dogecoin',
    category: 'KRIPTO',
    binanceSymbol: 'DOGEUSDT',
    yahooSymbol: 'DOGE-USD',
    decimals: 5,
    basePrice: 0.195,
    volatility: 0.005,
    contractSize: 1000,
    spread: 0.0002,
  },
  {
    symbol: 'BNB/USDT',
    name: 'BNB',
    category: 'KRIPTO',
    binanceSymbol: 'BNBUSDT',
    yahooSymbol: 'BNB-USD',
    decimals: 2,
    basePrice: 610,
    volatility: 8,
    contractSize: 1,
    spread: 0.2,
  },
  // LOGAM
  {
    symbol: 'XAU/USD',
    name: 'Emas spot',
    category: 'LOGAM',
    yahooSymbol: 'GC=F',
    decimals: 2,
    basePrice: 2920,
    volatility: 12,
    contractSize: 100,
    spread: 0.25,
  },
  {
    symbol: 'XAG/USD',
    name: 'Perak spot',
    category: 'LOGAM',
    yahooSymbol: 'SI=F',
    decimals: 3,
    basePrice: 32.45,
    volatility: 0.35,
    contractSize: 500,
    spread: 0.02,
  },
  // FOREX
  {
    symbol: 'EUR/USD',
    name: 'Euro',
    category: 'FOREX',
    yahooSymbol: 'EURUSD=X',
    decimals: 5,
    basePrice: 1.0845,
    volatility: 0.0022,
    contractSize: 100000,
    spread: 0.00012,
  },
  {
    symbol: 'GBP/USD',
    name: 'Pound',
    category: 'FOREX',
    yahooSymbol: 'GBPUSD=X',
    decimals: 5,
    basePrice: 1.2925,
    volatility: 0.0028,
    contractSize: 100000,
    spread: 0.00015,
  },
  {
    symbol: 'USD/JPY',
    name: 'Yen Jepang',
    category: 'FOREX',
    yahooSymbol: 'JPY=X',
    decimals: 3,
    basePrice: 149.25,
    volatility: 0.35,
    contractSize: 1000,
    spread: 0.015,
  },
  {
    symbol: 'GBP/JPY',
    name: 'Pound / Yen',
    category: 'FOREX',
    yahooSymbol: 'GBPJPY=X',
    decimals: 3,
    basePrice: 192.8,
    volatility: 0.45,
    contractSize: 1000,
    spread: 0.02,
  },
];

export const DEFAULT_WATCHLIST = [
  'BTC/USDT',
  'ETH/USDT',
  'SOL/USDT',
  'XRP/USDT',
  'DOGE/USDT',
  'XAU/USD',
  'XAG/USD',
  'EUR/USD',
  'GBP/USD',
  'USD/JPY',
];

export function getSymbolMeta(symbol: string): MarketSymbol {
  return MARKET_SYMBOLS.find((m) => m.symbol === symbol) ?? MARKET_SYMBOLS[0];
}

export function formatMarketPrice(price: number, decimals = 2): string {
  if (!Number.isFinite(price)) return '0';
  return price.toLocaleString('id-ID', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function calculateSimPnl(
  symbol: string,
  side: 'BUY' | 'SELL',
  entryPrice: number,
  currentPrice: number,
  lotSize: number
): number {
  const meta = getSymbolMeta(symbol);
  const diff = side === 'BUY' ? currentPrice - entryPrice : entryPrice - currentPrice;
  return Number((diff * meta.contractSize * lotSize).toFixed(2));
}
