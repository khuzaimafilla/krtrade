export type ChartType = 'candlestick' | 'heikin_ashi' | 'bar' | 'line' | 'area';

export type ChartTheme = 'light' | 'dark';

export type LayoutMode = 1 | 2 | 3 | 4;

export type DrawingTool =
  | 'cursor'
  | 'trendline'
  | 'ray'
  | 'hline'
  | 'vline'
  | 'channel'
  | 'fib'
  | 'brush'
  | 'rect'
  | 'arrow'
  | 'circle'
  | 'text'
  | 'callout'
  | 'long'
  | 'short'
  | 'measure';

export type LineStrokeStyle = 'solid' | 'dashed' | 'dotted';

export type IndicatorKey =
  | 'ema9'
  | 'ema20'
  | 'ema50'
  | 'ema200'
  | 'sma20'
  | 'sma50'
  | 'bb'
  | 'vwap'
  | 'supertrend'
  | 'ichimoku'
  | 'volume'
  | 'rsi'
  | 'macd'
  | 'stoch'
  | 'atr';

export interface ChartPoint {
  time: number;
  price: number;
}

export interface FibLevelConfig {
  ratio: number;
  enabled: boolean;
  color: string;
}

export interface FibConfig {
  levels: FibLevelConfig[];
  reversed?: boolean;
  extendRight?: boolean;
  showPrices?: boolean;
  showPercents?: boolean;
  showBackground?: boolean;
}

export const DEFAULT_FIB_LEVELS: FibLevelConfig[] = [
  { ratio: -0.618, enabled: false, color: '#0EA5E9' },
  { ratio: -0.272, enabled: false, color: '#3B82F6' },
  { ratio: 0, enabled: true, color: '#64748B' },
  { ratio: 0.236, enabled: true, color: '#EF4444' },
  { ratio: 0.382, enabled: true, color: '#F59E0B' },
  { ratio: 0.5, enabled: true, color: '#10B981' },
  { ratio: 0.618, enabled: true, color: '#05C46B' },
  { ratio: 0.705, enabled: false, color: '#D97706' },
  { ratio: 0.786, enabled: true, color: '#3B82F6' },
  { ratio: 1, enabled: true, color: '#64748B' },
  { ratio: 1.272, enabled: false, color: '#8B5CF6' },
  { ratio: 1.618, enabled: false, color: '#EC4899' },
];

export const DEFAULT_FIB_CONFIG: FibConfig = {
  levels: DEFAULT_FIB_LEVELS,
  reversed: false,
  extendRight: false,
  showPrices: true,
  showPercents: false,
  showBackground: true,
};

export interface ChartDrawing {
  id: string;
  tool: Exclude<DrawingTool, 'cursor'>;
  p1: ChartPoint;
  p2?: ChartPoint;
  p3?: ChartPoint;       // Used by Parallel Channel
  slPrice?: number;      // Independent SL price for Long/Short Position tool
  fibConfig?: FibConfig; // Customizable Fibonacci Retracement levels & options
  extendRight?: boolean; // Extend Zone / Fib to right edge across timeframes
  points?: ChartPoint[]; // Used by Freehand Brush
  color: string;
  lineWidth?: number;
  lineStyle?: LineStrokeStyle;
  label?: string;
  visible?: boolean;     // Per-layer visibility (default true)
  locked?: boolean;      // Per-layer lock (default false)
  createdTf?: string;    // Timeframe badge where it was created
}

export interface PriceAlert {
  id: string;
  symbol: string;
  price: number;
  condition: 'ABOVE' | 'BELOW';
  triggered: boolean;
  createdAt: string;
}

export interface SimPosition {
  id: string;
  symbol: string;
  side: 'BUY' | 'SELL';
  orderType: 'MARKET' | 'PENDING';
  entryPrice: number;
  lotSize: number;
  sl?: number;
  tp?: number;
  openedAt: string;
}

export interface SimHistoryTrade {
  id: string;
  symbol: string;
  side: 'BUY' | 'SELL';
  entryPrice: number;
  exitPrice: number;
  lotSize: number;
  sl?: number;
  tp?: number;
  pnl: number;
  rrRatio: number;
  openedAt: string;
  closedAt: string;
  exportedToJournal?: boolean;
}

export const DRAWING_COLORS = [
  '#1E2923', // Slate Black
  '#05C46B', // Emerald Green
  '#EF4444', // Crimson Red
  '#2563EB', // Royal Blue
  '#D97706', // Amber Gold
  '#7C3AED', // Purple
  '#0D9488', // Teal
  '#EC4899', // Pink
];
