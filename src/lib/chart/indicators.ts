export interface OHLCVCandle {
  time: number; // unix seconds
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface LinePoint {
  time: number;
  value: number;
}

export interface ColoredLinePoint {
  time: number;
  value: number;
  color: string;
}

// ── Heikin Ashi Transform ─────────────────────────────────────────────────────
export function calculateHeikinAshi(candles: OHLCVCandle[]): OHLCVCandle[] {
  if (candles.length === 0) return [];
  const result: OHLCVCandle[] = [];
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    const haClose = (c.open + c.high + c.low + c.close) / 4;
    const haOpen =
      i === 0
        ? (c.open + c.close) / 2
        : (result[i - 1].open + result[i - 1].close) / 2;
    const haHigh = Math.max(c.high, haOpen, haClose);
    const haLow = Math.min(c.low, haOpen, haClose);
    result.push({
      time: c.time,
      open: Number(haOpen.toFixed(6)),
      high: Number(haHigh.toFixed(6)),
      low: Number(haLow.toFixed(6)),
      close: Number(haClose.toFixed(6)),
      volume: c.volume,
    });
  }
  return result;
}

// ── Moving Averages ───────────────────────────────────────────────────────────
export function calculateSMA(candles: OHLCVCandle[], period: number): LinePoint[] {
  const result: LinePoint[] = [];
  if (candles.length < period) return result;
  let sum = 0;
  for (let i = 0; i < candles.length; i++) {
    sum += candles[i].close;
    if (i >= period) {
      sum -= candles[i - period].close;
    }
    if (i >= period - 1) {
      result.push({
        time: candles[i].time,
        value: Number((sum / period).toFixed(6)),
      });
    }
  }
  return result;
}

export function calculateEMA(candles: OHLCVCandle[], period: number): LinePoint[] {
  const result: LinePoint[] = [];
  if (candles.length < period) return result;

  const k = 2 / (period + 1);
  let sum = 0;
  for (let i = 0; i < period; i++) {
    sum += candles[i].close;
  }
  let ema = sum / period;
  result.push({ time: candles[period - 1].time, value: Number(ema.toFixed(6)) });

  for (let i = period; i < candles.length; i++) {
    ema = candles[i].close * k + ema * (1 - k);
    result.push({ time: candles[i].time, value: Number(ema.toFixed(6)) });
  }
  return result;
}

// ── Bollinger Bands ───────────────────────────────────────────────────────────
export function calculateBollingerBands(
  candles: OHLCVCandle[],
  period = 20,
  stdDevMultiplier = 2
): { upper: LinePoint[]; middle: LinePoint[]; lower: LinePoint[] } {
  const upper: LinePoint[] = [];
  const middle: LinePoint[] = [];
  const lower: LinePoint[] = [];
  if (candles.length < period) return { upper, middle, lower };

  for (let i = period - 1; i < candles.length; i++) {
    let sum = 0;
    for (let j = i - period + 1; j <= i; j++) {
      sum += candles[j].close;
    }
    const mean = sum / period;

    let variance = 0;
    for (let j = i - period + 1; j <= i; j++) {
      const diff = candles[j].close - mean;
      variance += diff * diff;
    }
    const stdDev = Math.sqrt(variance / period);

    const t = candles[i].time;
    middle.push({ time: t, value: Number(mean.toFixed(6)) });
    upper.push({ time: t, value: Number((mean + stdDevMultiplier * stdDev).toFixed(6)) });
    lower.push({ time: t, value: Number((mean - stdDevMultiplier * stdDev).toFixed(6)) });
  }

  return { upper, middle, lower };
}

// ── VWAP (Volume Weighted Average Price) ──────────────────────────────────────
export function calculateVWAP(candles: OHLCVCandle[]): LinePoint[] {
  const result: LinePoint[] = [];
  let cumTPV = 0;
  let cumVol = 0;

  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    const typical = (c.high + c.low + c.close) / 3;
    const vol = c.volume > 0 ? c.volume : 1;
    cumTPV += typical * vol;
    cumVol += vol;
    result.push({
      time: c.time,
      value: Number((cumTPV / cumVol).toFixed(6)),
    });
  }
  return result;
}

// ── ATR (Average True Range) ──────────────────────────────────────────────────
export function calculateATR(candles: OHLCVCandle[], period = 14): LinePoint[] {
  const result: LinePoint[] = [];
  if (candles.length <= period) return result;

  const trs: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    const cur = candles[i];
    const prev = candles[i - 1];
    const tr = Math.max(
      cur.high - cur.low,
      Math.abs(cur.high - prev.close),
      Math.abs(cur.low - prev.close)
    );
    trs.push(tr);
  }

  let atr = trs.slice(0, period).reduce((s, v) => s + v, 0) / period;
  result.push({ time: candles[period].time, value: Number(atr.toFixed(6)) });

  for (let i = period; i < trs.length; i++) {
    atr = (atr * (period - 1) + trs[i]) / period;
    result.push({ time: candles[i + 1].time, value: Number(atr.toFixed(6)) });
  }
  return result;
}

// ── SuperTrend (10, 3) ────────────────────────────────────────────────────────
export function calculateSuperTrend(
  candles: OHLCVCandle[],
  period = 10,
  multiplier = 3
): ColoredLinePoint[] {
  const atrPoints = calculateATR(candles, period);
  if (atrPoints.length === 0) return [];

  const atrMap = new Map(atrPoints.map((p) => [p.time, p.value]));
  const result: ColoredLinePoint[] = [];

  let prevFinalUpper = 0;
  let prevFinalLower = 0;
  let prevSuperTrend = 0;
  let prevBullish = true;
  let initialized = false;

  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    const atr = atrMap.get(c.time);
    if (atr === undefined) continue;

    const hl2 = (c.high + c.low) / 2;
    const basicUpper = hl2 + multiplier * atr;
    const basicLower = hl2 - multiplier * atr;

    if (!initialized) {
      prevFinalUpper = basicUpper;
      prevFinalLower = basicLower;
      prevBullish = c.close >= hl2;
      prevSuperTrend = prevBullish ? prevFinalLower : prevFinalUpper;
      initialized = true;
    } else {
      const prevClose = candles[i - 1].close;
      const finalUpper =
        basicUpper < prevFinalUpper || prevClose > prevFinalUpper ? basicUpper : prevFinalUpper;
      const finalLower =
        basicLower > prevFinalLower || prevClose < prevFinalLower ? basicLower : prevFinalLower;

      let bullish: boolean = prevBullish;
      if (prevSuperTrend === prevFinalUpper) {
        bullish = c.close > finalUpper;
      } else {
        bullish = c.close >= finalLower;
      }

      prevFinalUpper = finalUpper;
      prevFinalLower = finalLower;
      prevBullish = bullish;
      prevSuperTrend = bullish ? finalLower : finalUpper;
    }

    result.push({
      time: c.time,
      value: Number(prevSuperTrend.toFixed(6)),
      color: prevBullish ? '#05C46B' : '#EF4444',
    });
  }

  return result;
}

// ── Ichimoku Cloud (9, 26, 52) ────────────────────────────────────────────────
export function calculateIchimoku(candles: OHLCVCandle[]): {
  tenkan: LinePoint[];
  kijun: LinePoint[];
  senkouA: LinePoint[];
  senkouB: LinePoint[];
} {
  const tenkan: LinePoint[] = [];
  const kijun: LinePoint[] = [];
  const senkouA: LinePoint[] = [];
  const senkouB: LinePoint[] = [];

  const midpoint = (endIdx: number, len: number): number | null => {
    if (endIdx < len - 1) return null;
    let hi = -Infinity;
    let lo = Infinity;
    for (let j = endIdx - len + 1; j <= endIdx; j++) {
      if (candles[j].high > hi) hi = candles[j].high;
      if (candles[j].low < lo) lo = candles[j].low;
    }
    return (hi + lo) / 2;
  };

  for (let i = 0; i < candles.length; i++) {
    const t = candles[i].time;
    const tVal = midpoint(i, 9);
    const kVal = midpoint(i, 26);
    const bVal = midpoint(i, 52);

    if (tVal !== null) tenkan.push({ time: t, value: Number(tVal.toFixed(6)) });
    if (kVal !== null) kijun.push({ time: t, value: Number(kVal.toFixed(6)) });
    if (tVal !== null && kVal !== null) {
      senkouA.push({ time: t, value: Number(((tVal + kVal) / 2).toFixed(6)) });
    }
    if (bVal !== null) senkouB.push({ time: t, value: Number(bVal.toFixed(6)) });
  }

  return { tenkan, kijun, senkouA, senkouB };
}

// ── RSI (Relative Strength Index, 14) ─────────────────────────────────────────
export function calculateRSI(candles: OHLCVCandle[], period = 14): LinePoint[] {
  const result: LinePoint[] = [];
  if (candles.length <= period) return result;

  let gainSum = 0;
  let lossSum = 0;
  for (let i = 1; i <= period; i++) {
    const diff = candles[i].close - candles[i - 1].close;
    if (diff >= 0) gainSum += diff;
    else lossSum += Math.abs(diff);
  }

  let avgGain = gainSum / period;
  let avgLoss = lossSum / period;
  const rs0 = avgLoss === 0 ? 100 : avgGain / avgLoss;
  result.push({
    time: candles[period].time,
    value: Number((100 - 100 / (1 + rs0)).toFixed(2)),
  });

  for (let i = period + 1; i < candles.length; i++) {
    const diff = candles[i].close - candles[i - 1].close;
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? Math.abs(diff) : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    const rsi = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
    result.push({ time: candles[i].time, value: Number(rsi.toFixed(2)) });
  }

  return result;
}

// ── MACD (12, 26, 9) ──────────────────────────────────────────────────────────
export function calculateMACD(
  candles: OHLCVCandle[],
  fast = 12,
  slow = 26,
  signalPeriod = 9
): {
  macd: LinePoint[];
  signal: LinePoint[];
  histogram: ColoredLinePoint[];
} {
  const emaFast = calculateEMA(candles, fast);
  const emaSlow = calculateEMA(candles, slow);
  const fastMap = new Map(emaFast.map((p) => [p.time, p.value]));

  const macd: LinePoint[] = [];
  emaSlow.forEach((s) => {
    const fVal = fastMap.get(s.time);
    if (fVal !== undefined) {
      macd.push({ time: s.time, value: Number((fVal - s.value).toFixed(6)) });
    }
  });

  if (macd.length < signalPeriod) {
    return { macd, signal: [], histogram: [] };
  }

  const signal: LinePoint[] = [];
  const histogram: ColoredLinePoint[] = [];
  const k = 2 / (signalPeriod + 1);
  let sig = macd.slice(0, signalPeriod).reduce((s, p) => s + p.value, 0) / signalPeriod;

  const pushPoint = (idx: number, sigVal: number) => {
    const t = macd[idx].time;
    const mVal = macd[idx].value;
    const hist = mVal - sigVal;
    signal.push({ time: t, value: Number(sigVal.toFixed(6)) });
    histogram.push({
      time: t,
      value: Number(hist.toFixed(6)),
      color: hist >= 0 ? 'rgba(5, 196, 107, 0.55)' : 'rgba(239, 68, 68, 0.55)',
    });
  };

  pushPoint(signalPeriod - 1, sig);
  for (let i = signalPeriod; i < macd.length; i++) {
    sig = macd[i].value * k + sig * (1 - k);
    pushPoint(i, sig);
  }

  return { macd, signal, histogram };
}

// ── Stochastic Oscillator (14, 3, 3) ──────────────────────────────────────────
export function calculateStochastic(
  candles: OHLCVCandle[],
  kPeriod = 14,
  smoothK = 3,
  dPeriod = 3
): { kLine: LinePoint[]; dLine: LinePoint[] } {
  if (candles.length < kPeriod + smoothK + dPeriod) return { kLine: [], dLine: [] };

  const rawK: LinePoint[] = [];
  for (let i = kPeriod - 1; i < candles.length; i++) {
    let hi = -Infinity;
    let lo = Infinity;
    for (let j = i - kPeriod + 1; j <= i; j++) {
      if (candles[j].high > hi) hi = candles[j].high;
      if (candles[j].low < lo) lo = candles[j].low;
    }
    const val = hi === lo ? 50 : ((candles[i].close - lo) / (hi - lo)) * 100;
    rawK.push({ time: candles[i].time, value: val });
  }

  const kLine: LinePoint[] = [];
  for (let i = smoothK - 1; i < rawK.length; i++) {
    let sum = 0;
    for (let j = i - smoothK + 1; j <= i; j++) sum += rawK[j].value;
    kLine.push({ time: rawK[i].time, value: Number((sum / smoothK).toFixed(2)) });
  }

  const dLine: LinePoint[] = [];
  for (let i = dPeriod - 1; i < kLine.length; i++) {
    let sum = 0;
    for (let j = i - dPeriod + 1; j <= i; j++) sum += kLine[j].value;
    dLine.push({ time: kLine[i].time, value: Number((sum / dPeriod).toFixed(2)) });
  }

  return { kLine, dLine };
}

/**
 * Deterministic realistic OHLCV fallback generator so charts work smoothly even offline
 */
export function generateRealisticFallbackCandles(
  basePrice: number,
  volatility: number,
  stepSeconds: number,
  count = 200,
  seedStr = 'krtrade'
): OHLCVCandle[] {
  let seed = 0;
  for (let i = 0; i < seedStr.length; i++) {
    seed = (seed * 31 + seedStr.charCodeAt(i)) >>> 0;
  }
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };

  const now = Math.floor(Date.now() / 1000);
  const alignedNow = Math.floor(now / stepSeconds) * stepSeconds;
  const candles: OHLCVCandle[] = [];

  let price = basePrice * (0.94 + rand() * 0.12);
  let trend = 0;

  for (let i = count; i >= 0; i--) {
    if (i % 18 === 0) {
      trend = (rand() - 0.48) * volatility * 0.25;
    }
    const open = price;
    const change = (rand() - 0.5) * volatility + trend;
    price = Math.max(open + change, basePrice * 0.35);
    const wickUp = rand() * volatility * 0.45;
    const wickDown = rand() * volatility * 0.45;
    const high = Math.max(open, price) + wickUp;
    const low = Math.max(Math.min(open, price) - wickDown, basePrice * 0.2);
    const volume = Number((100 + rand() * 900).toFixed(2));

    candles.push({
      time: alignedNow - i * stepSeconds,
      open: Number(open.toFixed(5)),
      high: Number(high.toFixed(5)),
      low: Number(low.toFixed(5)),
      close: Number(price.toFixed(5)),
      volume,
    });
  }

  return candles;
}
