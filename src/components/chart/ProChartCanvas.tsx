'use client';

import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import {
  createChart,
  IChartApi,
  ISeriesApi,
  CandlestickSeries,
  BarSeries,
  LineSeries,
  AreaSeries,
  HistogramSeries,
  Time,
  Logical,
  ColorType,
  CrosshairMode,
  LineStyle,
  IPriceLine,
} from 'lightweight-charts';
import {
  OHLCVCandle,
  calculateHeikinAshi,
  calculateEMA,
  calculateSMA,
  calculateBollingerBands,
  calculateVWAP,
  calculateSuperTrend,
  calculateIchimoku,
  calculateRSI,
  calculateMACD,
  calculateStochastic,
  calculateATR,
} from '@/lib/chart/indicators';
import { getSymbolMeta, formatMarketPrice, TIMEFRAME_OPTIONS, ChartTimeframe } from '@/lib/chart/symbols';
import {
  ChartType,
  ChartTheme,
  DrawingTool,
  ChartDrawing,
  ChartPoint,
  IndicatorKey,
  SimPosition,
  PriceAlert,
  LineStrokeStyle,
  DRAWING_COLORS,
  DEFAULT_FIB_CONFIG,
  FibConfig,
} from './types';
import FibSettingsModal from './FibSettingsModal';
import { X, Trash2, Maximize2, Lock, Unlock, Copy, Pencil, Settings, ArrowRightToLine } from 'lucide-react';

const INDICATOR_META: Record<IndicatorKey, { label: string; color: string }> = {
  ema9: { label: 'EMA 9', color: '#06B6D4' },
  ema20: { label: 'EMA 20', color: '#2563EB' },
  ema50: { label: 'EMA 50', color: '#D97706' },
  ema200: { label: 'EMA 200', color: '#7C3AED' },
  sma20: { label: 'SMA 20', color: '#0D9488' },
  sma50: { label: 'SMA 50', color: '#EC4899' },
  bb: { label: 'BB (20,2)', color: '#64748B' },
  vwap: { label: 'VWAP', color: '#F59E0B' },
  supertrend: { label: 'SuperTrend', color: '#05C46B' },
  ichimoku: { label: 'Ichimoku', color: '#3B82F6' },
  volume: { label: 'Vol', color: '#568B3A' },
  rsi: { label: 'RSI (14)', color: '#8B5CF6' },
  macd: { label: 'MACD', color: '#2563EB' },
  stoch: { label: 'Stoch', color: '#0EA5E9' },
  atr: { label: 'ATR (14)', color: '#14B8A6' },
};

type DragHandleType = 'move' | 'p1' | 'p2' | 'p3' | 'sl';

interface DragSession {
  drawingId: string;
  handle: DragHandleType;
  startPoint: ChartPoint;
  original: ChartDrawing;
  current: ChartDrawing;
  moved: boolean;
}

interface ProChartCanvasProps {
  symbol: string;
  timeframe: ChartTimeframe;
  candles: OHLCVCandle[];
  chartType: ChartType;
  theme: ChartTheme;
  activeIndicators: IndicatorKey[];
  onRemoveIndicator?: (ind: IndicatorKey) => void;
  activeTool: DrawingTool;
  magnetMode?: boolean;
  lockDrawings?: boolean;
  drawings: ChartDrawing[];
  showDrawings: boolean;
  selectedDrawingId?: string | null;
  onSelectDrawing?: (id: string | null) => void;
  onAddDrawing: (drawing: ChartDrawing) => void;
  onUpdateDrawing?: (id: string, patch: Partial<ChartDrawing>) => void;
  onDuplicateDrawing?: (id: string) => void;
  onDeleteDrawing?: (id: string) => void;
  onToolComplete: () => void;
  positions: SimPosition[];
  alerts: PriceAlert[];
  isLoading?: boolean;
  source?: 'live' | 'simulated';
  replayActive?: boolean;
  compact?: boolean;
}

function strokeDashArray(style?: LineStrokeStyle): string | undefined {
  if (style === 'dashed') return '6 4';
  if (style === 'dotted') return '2 3';
  return undefined;
}

/**
 * Helper: compute default SL price for Long/Short Position tool when slPrice is not explicitly set yet
 */
function getEffectiveSlPrice(d: ChartDrawing): number {
  if (typeof d.slPrice === 'number' && Number.isFinite(d.slPrice)) {
    return d.slPrice;
  }
  const rewardDiff = d.p2 ? Math.abs(d.p2.price - d.p1.price) : 0;
  const riskDiff = rewardDiff * 0.5;
  return d.tool === 'long' ? d.p1.price - riskDiff : d.p1.price + riskDiff;
}

export default function ProChartCanvas({
  symbol,
  timeframe,
  candles,
  chartType,
  theme,
  activeIndicators,
  onRemoveIndicator,
  activeTool,
  magnetMode = false,
  lockDrawings = false,
  drawings,
  showDrawings,
  selectedDrawingId = null,
  onSelectDrawing,
  onAddDrawing,
  onUpdateDrawing,
  onDuplicateDrawing,
  onDeleteDrawing,
  onToolComplete,
  positions,
  alerts,
  isLoading = false,
  source = 'live',
  replayActive = false,
  compact = false,
}: ProChartCanvasProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const mainSeriesRef = useRef<ISeriesApi<'Candlestick' | 'Bar' | 'Line' | 'Area'> | null>(null);
  const indicatorSeriesRef = useRef<ISeriesApi<'Line' | 'Histogram'>[]>([]);
  const priceLinesRef = useRef<IPriceLine[]>([]);
  const rafRef = useRef<number | null>(null);
  const justReleasedDrawingRef = useRef(false);
  const lastFittedKeyRef = useRef<string>('');

  // Draft drawing states
  const [draftP1, setDraftP1] = useState<ChartPoint | null>(null);
  const [draftP2, setDraftP2] = useState<ChartPoint | null>(null);
  const [brushPoints, setBrushPoints] = useState<ChartPoint[]>([]);
  const [isBrushDrawing, setIsBrushDrawing] = useState(false);
  const [hoverPoint, setHoverPoint] = useState<ChartPoint | null>(null);

  // Active drag/resize session (kept local for 60fps updates, committed to parent on pointerUp)
  const [dragSession, setDragSession] = useState<DragSession | null>(null);

  // Fibonacci Settings Modal state
  const [editingFibId, setEditingFibId] = useState<string | null>(null);

  // Inline Text / Callout input modal (create OR edit existing)
  const [pendingTextPoint, setPendingTextPoint] = useState<{
    pt: ChartPoint;
    tool: 'text' | 'callout';
    x: number;
    y: number;
    editingId?: string;
  } | null>(null);
  const [textDraft, setTextDraft] = useState('');

  // Drawing style defaults
  const [defaultColor, setDefaultColor] = useState<string>(theme === 'dark' ? '#05C46B' : '#1E2923');
  const [defaultWidth, setDefaultWidth] = useState<number>(2);
  const [defaultStrokeStyle, setDefaultStrokeStyle] = useState<LineStrokeStyle>('solid');

  const [hoverCandle, setHoverCandle] = useState<OHLCVCandle | null>(null);
  const [mainPaneHeight, setMainPaneHeight] = useState<number>(400);
  const [canvasWidth, setCanvasWidth] = useState<number>(800);
  const [, setOverlayTick] = useState(0);
  const [countdown, setCountdown] = useState('');

  const isDark = theme === 'dark';
  const meta = useMemo(() => getSymbolMeta(symbol), [symbol]);
  const tfMeta = useMemo(
    () => TIMEFRAME_OPTIONS.find((t) => t.value === timeframe) ?? TIMEFRAME_OPTIONS[6],
    [timeframe]
  );

  // Transformed candles when Heikin Ashi is selected
  const plottedCandles = useMemo(() => {
    if (chartType === 'heikin_ashi') return calculateHeikinAshi(candles);
    return candles;
  }, [candles, chartType]);

  const lastCandle = plottedCandles.length > 0 ? plottedCandles[plottedCandles.length - 1] : null;
  const displayCandle = hoverCandle ?? lastCandle;

  const selectedDrawing = useMemo(
    () => drawings.find((d) => d.id === selectedDrawingId) ?? null,
    [drawings, selectedDrawingId]
  );

  // RAF-throttled SVG overlay re-render trigger (smooth 60fps on mobile)
  const scheduleOverlaySync = useCallback(() => {
    if (rafRef.current !== null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      const chart = chartRef.current;
      if (chart) {
        try {
          const sz = chart.paneSize(0);
          if (sz.height > 0) setMainPaneHeight(sz.height);
          if (sz.width > 0) setCanvasWidth(sz.width);
        } catch {
          // ignore
        }
      }
      setOverlayTick((t) => t + 1);
    });
  }, []);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  // Countdown to next candle close
  useEffect(() => {
    const updateCountdown = () => {
      const nowSec = Math.floor(Date.now() / 1000);
      const rem = tfMeta.seconds - (nowSec % tfMeta.seconds);
      const hrs = Math.floor(rem / 3600);
      const mins = Math.floor((rem % 3600) / 60);
      const secs = rem % 60;
      const pad = (n: number) => String(n).padStart(2, '0');
      setCountdown(hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`);
    };
    updateCountdown();
    const timer = setInterval(updateCountdown, 1000);
    return () => clearInterval(timer);
  }, [tfMeta.seconds]);

  // Reset drafts when switching tool or symbol
  useEffect(() => {
    setDraftP1(null);
    setDraftP2(null);
    setBrushPoints([]);
    setIsBrushDrawing(false);
    setPendingTextPoint(null);
    setDragSession(null);
  }, [activeTool, symbol]);

  // Initialize lightweight-charts instance
  useEffect(() => {
    if (!chartContainerRef.current) return;

    const chart = createChart(chartContainerRef.current, {
      width: chartContainerRef.current.clientWidth,
      height: chartContainerRef.current.clientHeight || 420,
      layout: {
        background: { type: ColorType.Solid, color: '#FAFBF9' },
        textColor: '#5C6B62',
        fontFamily: 'Poppins, system-ui, sans-serif',
        fontSize: 11,
        panes: {
          separatorColor: '#E4E9E6',
          separatorHoverColor: '#05C46B',
          enableResize: true,
        },
      },
      grid: {
        vertLines: { color: '#EFF2EE' },
        horzLines: { color: '#EFF2EE' },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: '#7D8E84', width: 1, style: LineStyle.Dashed, labelBackgroundColor: '#2B3A32' },
        horzLine: { color: '#7D8E84', width: 1, style: LineStyle.Dashed, labelBackgroundColor: '#4E7D36' },
      },
      rightPriceScale: {
        borderColor: '#E4E9E6',
        scaleMargins: { top: 0.08, bottom: 0.14 },
      },
      timeScale: {
        borderColor: '#E4E9E6',
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 10,
      },
      handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
      handleScale: { mouseWheel: true, pinch: true },
    });

    chartRef.current = chart;

    chart.timeScale().subscribeVisibleLogicalRangeChange(scheduleOverlaySync);

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          chart.resize(width, height);
          scheduleOverlaySync();
        }
      }
    });
    resizeObserver.observe(chartContainerRef.current);

    return () => {
      chart.timeScale().unsubscribeVisibleLogicalRangeChange(scheduleOverlaySync);
      resizeObserver.disconnect();
      chart.remove();
      chartRef.current = null;
      mainSeriesRef.current = null;
      indicatorSeriesRef.current = [];
      priceLinesRef.current = [];
    };
  }, [scheduleOverlaySync]);

  // Temporarily lock chart scrolling while dragging a drawing/handle or brushing (prevents mobile pan conflict)
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    const isInteractingWithOverlay = Boolean(dragSession) || isBrushDrawing;
    chart.applyOptions({
      handleScroll: {
        mouseWheel: true,
        pressedMouseMove: !isInteractingWithOverlay,
        horzTouchDrag: !isInteractingWithOverlay,
        vertTouchDrag: false,
      },
    });
  }, [dragSession, isBrushDrawing]);

  // Apply Light / Dark theme dynamically
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;

    chart.applyOptions({
      layout: {
        background: { type: ColorType.Solid, color: isDark ? '#131722' : '#FAFBF9' },
        textColor: isDark ? '#94A3B8' : '#5C6B62',
        panes: {
          separatorColor: isDark ? '#2A2E39' : '#E4E9E6',
          separatorHoverColor: '#05C46B',
          enableResize: true,
        },
      },
      grid: {
        vertLines: { color: isDark ? '#1E222D' : '#EFF2EE' },
        horzLines: { color: isDark ? '#1E222D' : '#EFF2EE' },
      },
      rightPriceScale: {
        borderColor: isDark ? '#2A2E39' : '#E4E9E6',
      },
      timeScale: {
        borderColor: isDark ? '#2A2E39' : '#E4E9E6',
      },
    });
  }, [isDark]);

  // Recreate main series when chartType or precision changes
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;

    if (mainSeriesRef.current) {
      try {
        chart.removeSeries(mainSeriesRef.current);
      } catch {
        // ignore
      }
      mainSeriesRef.current = null;
      priceLinesRef.current = [];
    }

    const priceFormat = {
      type: 'price' as const,
      precision: meta.decimals,
      minMove: Number((1 / Math.pow(10, meta.decimals)).toFixed(meta.decimals)),
    };

    if (chartType === 'candlestick' || chartType === 'heikin_ashi') {
      mainSeriesRef.current = chart.addSeries(
        CandlestickSeries,
        {
          upColor: isDark ? '#26A69A' : '#568B3A',
          downColor: isDark ? '#EF5350' : '#C95D5D',
          borderUpColor: isDark ? '#26A69A' : '#4E7D36',
          borderDownColor: isDark ? '#EF5350' : '#B84F4F',
          wickUpColor: isDark ? '#26A69A' : '#568B3A',
          wickDownColor: isDark ? '#EF5350' : '#C95D5D',
          priceFormat,
        },
        0
      );
    } else if (chartType === 'bar') {
      mainSeriesRef.current = chart.addSeries(
        BarSeries,
        {
          upColor: isDark ? '#26A69A' : '#568B3A',
          downColor: isDark ? '#EF5350' : '#C95D5D',
          priceFormat,
        },
        0
      );
    } else if (chartType === 'line') {
      mainSeriesRef.current = chart.addSeries(
        LineSeries,
        {
          color: '#05C46B',
          lineWidth: 2,
          priceFormat,
        },
        0
      );
    } else {
      mainSeriesRef.current = chart.addSeries(
        AreaSeries,
        {
          lineColor: '#05C46B',
          topColor: 'rgba(5, 196, 107, 0.26)',
          bottomColor: 'rgba(5, 196, 107, 0.01)',
          lineWidth: 2,
          priceFormat,
        },
        0
      );
    }
  }, [chartType, meta.decimals, isDark]);

  // Populate main series + overlays + native multi-pane oscillators
  useEffect(() => {
    const chart = chartRef.current;
    const series = mainSeriesRef.current;
    if (!chart || !series || plottedCandles.length === 0) return;

    if (chartType === 'candlestick' || chartType === 'heikin_ashi' || chartType === 'bar') {
      (series as ISeriesApi<'Candlestick' | 'Bar'>).setData(
        plottedCandles.map((c) => ({
          time: c.time as Time,
          open: c.open,
          high: c.high,
          low: c.low,
          close: c.close,
        }))
      );
    } else {
      (series as ISeriesApi<'Line' | 'Area'>).setData(
        plottedCandles.map((c) => ({
          time: c.time as Time,
          value: c.close,
        }))
      );
    }

    indicatorSeriesRef.current.forEach((ind) => {
      try {
        chart.removeSeries(ind);
      } catch {
        // ignore
      }
    });
    indicatorSeriesRef.current = [];

    const existingPanes = chart.panes();
    for (let i = existingPanes.length - 1; i >= 1; i--) {
      try {
        chart.removePane(i);
      } catch {
        // ignore
      }
    }

    const src = candles;

    const addOverlayLine = (
      points: { time: number; value: number; color?: string }[],
      color: string,
      lineWidth: 1 | 2 | 3 = 1,
      lineStyle: LineStyle = LineStyle.Solid
    ) => {
      if (points.length === 0) return;
      const s = chart.addSeries(
        LineSeries,
        {
          color,
          lineWidth,
          lineStyle,
          priceLineVisible: false,
          lastValueVisible: false,
        },
        0
      );
      s.setData(
        points.map((p) =>
          p.color
            ? { time: p.time as Time, value: p.value, color: p.color }
            : { time: p.time as Time, value: p.value }
        )
      );
      indicatorSeriesRef.current.push(s);
    };

    if (activeIndicators.includes('ema9')) addOverlayLine(calculateEMA(src, 9), '#06B6D4', 1);
    if (activeIndicators.includes('ema20')) addOverlayLine(calculateEMA(src, 20), '#2563EB', 1);
    if (activeIndicators.includes('ema50')) addOverlayLine(calculateEMA(src, 50), '#D97706', 1);
    if (activeIndicators.includes('ema200')) addOverlayLine(calculateEMA(src, 200), '#7C3AED', 2);
    if (activeIndicators.includes('sma20')) addOverlayLine(calculateSMA(src, 20), '#0D9488', 1, LineStyle.Dashed);
    if (activeIndicators.includes('sma50')) addOverlayLine(calculateSMA(src, 50), '#EC4899', 1, LineStyle.Dashed);
    if (activeIndicators.includes('vwap')) addOverlayLine(calculateVWAP(src), '#F59E0B', 2);
    if (activeIndicators.includes('supertrend')) addOverlayLine(calculateSuperTrend(src, 10, 3), '#05C46B', 2);

    if (activeIndicators.includes('bb')) {
      const bb = calculateBollingerBands(src, 20, 2);
      addOverlayLine(bb.upper, 'rgba(100, 116, 139, 0.65)', 1);
      addOverlayLine(bb.middle, 'rgba(100, 116, 139, 0.45)', 1, LineStyle.Dotted);
      addOverlayLine(bb.lower, 'rgba(100, 116, 139, 0.65)', 1);
    }

    if (activeIndicators.includes('ichimoku')) {
      const ichi = calculateIchimoku(src);
      addOverlayLine(ichi.tenkan, '#2563EB', 1);
      addOverlayLine(ichi.kijun, '#DC2626', 1);
      addOverlayLine(ichi.senkouA, 'rgba(5, 196, 107, 0.6)', 1, LineStyle.Dashed);
      addOverlayLine(ichi.senkouB, 'rgba(239, 68, 68, 0.6)', 1, LineStyle.Dashed);
    }

    if (activeIndicators.includes('volume')) {
      const vol = chart.addSeries(
        HistogramSeries,
        {
          priceFormat: { type: 'volume' },
          priceScaleId: 'volume',
        },
        0
      );
      chart.priceScale('volume', 0).applyOptions({
        scaleMargins: { top: 0.84, bottom: 0 },
      });
      vol.setData(
        src.map((c) => ({
          time: c.time as Time,
          value: c.volume,
          color: c.close >= c.open ? 'rgba(86, 139, 58, 0.28)' : 'rgba(201, 93, 93, 0.28)',
        }))
      );
      indicatorSeriesRef.current.push(vol);
    }

    let nextPane = 1;

    if (activeIndicators.includes('rsi')) {
      const rsiData = calculateRSI(src, 14);
      if (rsiData.length > 0) {
        const pIdx = nextPane++;
        const rsiSeries = chart.addSeries(
          LineSeries,
          { color: '#8B5CF6', lineWidth: 2, title: 'RSI 14', priceLineVisible: false },
          pIdx
        );
        rsiSeries.setData(rsiData.map((p) => ({ time: p.time as Time, value: p.value })));
        rsiSeries.createPriceLine({
          price: 70,
          color: 'rgba(239, 68, 68, 0.55)',
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: 'OB 70',
        });
        rsiSeries.createPriceLine({
          price: 30,
          color: 'rgba(5, 196, 107, 0.55)',
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: 'OS 30',
        });
        indicatorSeriesRef.current.push(rsiSeries);
        chart.panes()[pIdx]?.setStretchFactor(0.26);
      }
    }

    if (activeIndicators.includes('macd')) {
      const macdData = calculateMACD(src, 12, 26, 9);
      if (macdData.signal.length > 0) {
        const pIdx = nextPane++;
        const histSeries = chart.addSeries(
          HistogramSeries,
          { priceLineVisible: false, lastValueVisible: false },
          pIdx
        );
        histSeries.setData(
          macdData.histogram.map((h) => ({ time: h.time as Time, value: h.value, color: h.color }))
        );
        const macdLine = chart.addSeries(
          LineSeries,
          { color: '#2563EB', lineWidth: 2, title: 'MACD', priceLineVisible: false },
          pIdx
        );
        macdLine.setData(macdData.macd.map((p) => ({ time: p.time as Time, value: p.value })));
        const signalLine = chart.addSeries(
          LineSeries,
          { color: '#F59E0B', lineWidth: 1, title: 'Sig', priceLineVisible: false },
          pIdx
        );
        signalLine.setData(macdData.signal.map((p) => ({ time: p.time as Time, value: p.value })));
        indicatorSeriesRef.current.push(histSeries, macdLine, signalLine);
        chart.panes()[pIdx]?.setStretchFactor(0.28);
      }
    }

    if (activeIndicators.includes('stoch')) {
      const stochData = calculateStochastic(src, 14, 3, 3);
      if (stochData.dLine.length > 0) {
        const pIdx = nextPane++;
        const kSeries = chart.addSeries(
          LineSeries,
          { color: '#0EA5E9', lineWidth: 2, title: '%K', priceLineVisible: false },
          pIdx
        );
        kSeries.setData(stochData.kLine.map((p) => ({ time: p.time as Time, value: p.value })));
        const dSeries = chart.addSeries(
          LineSeries,
          { color: '#F97316', lineWidth: 1, title: '%D', priceLineVisible: false },
          pIdx
        );
        dSeries.setData(stochData.dLine.map((p) => ({ time: p.time as Time, value: p.value })));
        kSeries.createPriceLine({
          price: 80,
          color: 'rgba(239, 68, 68, 0.5)',
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: false,
          title: '80',
        });
        kSeries.createPriceLine({
          price: 20,
          color: 'rgba(5, 196, 107, 0.5)',
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: false,
          title: '20',
        });
        indicatorSeriesRef.current.push(kSeries, dSeries);
        chart.panes()[pIdx]?.setStretchFactor(0.25);
      }
    }

    if (activeIndicators.includes('atr')) {
      const atrData = calculateATR(src, 14);
      if (atrData.length > 0) {
        const pIdx = nextPane++;
        const atrSeries = chart.addSeries(
          LineSeries,
          { color: '#14B8A6', lineWidth: 2, title: 'ATR 14', priceLineVisible: false },
          pIdx
        );
        atrSeries.setData(atrData.map((p) => ({ time: p.time as Time, value: p.value })));
        indicatorSeriesRef.current.push(atrSeries);
        chart.panes()[pIdx]?.setStretchFactor(0.22);
      }
    }

    scheduleOverlaySync();
  }, [candles, plottedCandles, chartType, activeIndicators, isDark, scheduleOverlaySync]);

  // Fit content AFTER new symbol/timeframe candles actually load, then double-RAF resync overlay so cross-TF drawings align immediately
  useEffect(() => {
    if (candles.length === 0 || replayActive) return;
    const key = `${symbol}|${timeframe}|${candles[0].time}|${candles.length}`;
    if (lastFittedKeyRef.current !== key) {
      lastFittedKeyRef.current = key;
      chartRef.current?.timeScale().fitContent();
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          scheduleOverlaySync();
        });
      });
    }
  }, [symbol, timeframe, candles, replayActive, scheduleOverlaySync]);

  // Crosshair hover OHLCV readout
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    const onCrosshairMove = (param: { time?: Time }) => {
      if (!param.time) {
        setHoverCandle(null);
        return;
      }
      const match = plottedCandles.find((c) => c.time === Number(param.time));
      setHoverCandle(match ?? null);
    };
    chart.subscribeCrosshairMove(onCrosshairMove);
    return () => {
      chart.unsubscribeCrosshairMove(onCrosshairMove);
    };
  }, [plottedCandles]);

  // Render active positions & alerts as chart price lines
  useEffect(() => {
    const series = mainSeriesRef.current;
    if (!series) return;

    priceLinesRef.current.forEach((line) => {
      try {
        series.removePriceLine(line);
      } catch {
        // ignore
      }
    });
    priceLinesRef.current = [];

    const symbolPositions = positions.filter((p) => p.symbol === symbol);
    symbolPositions.forEach((pos) => {
      const isPending = pos.orderType === 'PENDING';
      priceLinesRef.current.push(
        series.createPriceLine({
          price: pos.entryPrice,
          color: pos.side === 'BUY' ? '#05C46B' : '#C95D5D',
          lineWidth: 2,
          lineStyle: isPending ? LineStyle.Dotted : LineStyle.Solid,
          axisLabelVisible: true,
          title: `${isPending ? 'LIMIT ' : ''}${pos.side} ${pos.lotSize}L`,
        })
      );
      if (pos.sl) {
        priceLinesRef.current.push(
          series.createPriceLine({
            price: pos.sl,
            color: '#EF4444',
            lineWidth: 1,
            lineStyle: LineStyle.Dashed,
            axisLabelVisible: true,
            title: 'SL',
          })
        );
      }
      if (pos.tp) {
        priceLinesRef.current.push(
          series.createPriceLine({
            price: pos.tp,
            color: '#10B981',
            lineWidth: 1,
            lineStyle: LineStyle.Dashed,
            axisLabelVisible: true,
            title: 'TP',
          })
        );
      }
    });

    const symbolAlerts = alerts.filter((a) => a.symbol === symbol && !a.triggered);
    symbolAlerts.forEach((al) => {
      priceLinesRef.current.push(
        series.createPriceLine({
          price: al.price,
          color: '#D97706',
          lineWidth: 1,
          lineStyle: LineStyle.LargeDashed,
          axisLabelVisible: true,
          title: '🔔 Alert',
        })
      );
    });
  }, [positions, alerts, symbol, chartType, isDark]);

  // ── CROSS-TIMEFRAME COORDINATE ENGINE (Interpolation + Extrapolation) ──────
  // Fixes M15 drawings disappearing on H1/H4/D1 and enables drawing in future space!
  const timeToX = useCallback(
    (timestamp: number): number | null => {
      const chart = chartRef.current;
      if (!chart || plottedCandles.length === 0) return null;

      // 1. Fast path: exact match on current timeframe
      const direct = chart.timeScale().timeToCoordinate(timestamp as Time);
      if (direct !== null) return direct;

      // 2. Map timestamp to fractional logical index via binary search + interpolation/extrapolation
      const n = plottedCandles.length;
      const firstT = plottedCandles[0].time;
      const lastT = plottedCandles[n - 1].time;
      const step = Math.max(1, tfMeta.seconds);

      let logicalIdx: number;
      if (timestamp <= firstT) {
        logicalIdx = (timestamp - firstT) / step;
      } else if (timestamp >= lastT) {
        logicalIdx = (n - 1) + (timestamp - lastT) / step;
      } else {
        // Binary search for bracketing candles [lo, lo + 1]
        let lo = 0;
        let hi = n - 1;
        while (lo + 1 < hi) {
          const mid = (lo + hi) >> 1;
          if (plottedCandles[mid].time <= timestamp) lo = mid;
          else hi = mid;
        }
        const t0 = plottedCandles[lo].time;
        const t1 = plottedCandles[hi].time;
        const frac = t1 > t0 ? (timestamp - t0) / (t1 - t0) : 0;
        logicalIdx = lo + frac;
      }

      const coord = chart.timeScale().logicalToCoordinate(logicalIdx as Logical);
      return coord !== null ? coord : null;
    },
    [plottedCandles, tfMeta.seconds]
  );

  const xToTime = useCallback(
    (x: number): number | null => {
      const chart = chartRef.current;
      if (!chart || plottedCandles.length === 0) return null;

      const direct = chart.timeScale().coordinateToTime(x);
      if (direct !== null) return Number(direct);

      const logical = chart.timeScale().coordinateToLogical(x);
      if (logical === null) return plottedCandles[plottedCandles.length - 1].time;

      const n = plottedCandles.length;
      const firstT = plottedCandles[0].time;
      const lastT = plottedCandles[n - 1].time;
      const step = Math.max(1, tfMeta.seconds);

      if (logical <= 0) {
        return Math.round(firstT + logical * step);
      }
      if (logical >= n - 1) {
        return Math.round(lastT + (logical - (n - 1)) * step);
      }
      const lo = Math.floor(logical);
      const hi = Math.min(n - 1, lo + 1);
      const frac = logical - lo;
      return Math.round(plottedCandles[lo].time + frac * (plottedCandles[hi].time - plottedCandles[lo].time));
    },
    [plottedCandles, tfMeta.seconds]
  );

  const pointToCoords = useCallback(
    (pt: ChartPoint): { x: number; y: number } | null => {
      const series = mainSeriesRef.current;
      if (!series) return null;
      const x = timeToX(pt.time);
      const y = series.priceToCoordinate(pt.price);
      if (x === null || y === null) return null;
      return { x, y };
    },
    [timeToX]
  );

  const clientToPoint = useCallback(
    (clientX: number, clientY: number, applyMagnet = true): { pt: ChartPoint; x: number; y: number } | null => {
      const svg = svgRef.current;
      const series = mainSeriesRef.current;
      if (!svg || !series || candles.length === 0) return null;

      const rect = svg.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      const rawPrice = series.coordinateToPrice(y);
      if (rawPrice === null) return null;
      let price: number = Number(rawPrice);

      const time = xToTime(x);
      if (time === null) return null;

      if (applyMagnet && magnetMode) {
        // Snap to closest candle OHLC
        let nearestCandle = candles[0];
        let minTimeDiff = Math.abs(candles[0].time - time);
        for (let i = 1; i < candles.length; i++) {
          const td = Math.abs(candles[i].time - time);
          if (td < minTimeDiff) {
            minTimeDiff = td;
            nearestCandle = candles[i];
          }
        }
        const candidates = [nearestCandle.open, nearestCandle.high, nearestCandle.low, nearestCandle.close];
        let nearestPrice = candidates[0];
        let minDist = Math.abs(price - nearestPrice);
        for (const v of candidates) {
          const d = Math.abs(price - v);
          if (d < minDist) {
            minDist = d;
            nearestPrice = v;
          }
        }
        price = nearestPrice;
      }

      return {
        pt: { time, price: Number(price.toFixed(meta.decimals)) },
        x,
        y,
      };
    },
    [candles, meta.decimals, magnetMode, xToTime]
  );

  // ── DRAG / RESIZE INTERACTION HANDLERS (Mouse & Touch Pointer Events) ──────
  const startDrag = (
    e: React.PointerEvent,
    drawing: ChartDrawing,
    handle: DragHandleType
  ) => {
    if (activeTool !== 'cursor' || lockDrawings || drawing.locked) return;
    e.stopPropagation();
    e.preventDefault();

    if (onSelectDrawing) onSelectDrawing(drawing.id);

    const hit = clientToPoint(e.clientX, e.clientY, false);
    if (!hit) return;

    svgRef.current?.setPointerCapture?.(e.pointerId);
    setDragSession({
      drawingId: drawing.id,
      handle,
      startPoint: hit.pt,
      original: drawing,
      current: drawing,
      moved: false,
    });
  };

  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (activeTool === 'brush') {
      const res = clientToPoint(e.clientX, e.clientY, false);
      if (!res) return;
      e.currentTarget.setPointerCapture?.(e.pointerId);
      setIsBrushDrawing(true);
      setBrushPoints([res.pt]);
    }
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    // 1. Active dragging of a drawing or its resize anchor
    if (dragSession) {
      const applyMagnet = dragSession.handle !== 'move';
      const res = clientToPoint(e.clientX, e.clientY, applyMagnet);
      if (!res) return;

      const orig = dragSession.original;
      const dt = res.pt.time - dragSession.startPoint.time;
      const dp = res.pt.price - dragSession.startPoint.price;
      const roundP = (val: number) => Number(val.toFixed(meta.decimals));

      let updated: ChartDrawing = orig;

      if (dragSession.handle === 'move') {
        updated = {
          ...orig,
          p1: { time: orig.p1.time + dt, price: roundP(orig.p1.price + dp) },
          ...(orig.p2 && { p2: { time: orig.p2.time + dt, price: roundP(orig.p2.price + dp) } }),
          ...(orig.p3 && { p3: { time: orig.p3.time + dt, price: roundP(orig.p3.price + dp) } }),
          ...(typeof orig.slPrice === 'number' && { slPrice: roundP(orig.slPrice + dp) }),
          ...(orig.points && {
            points: orig.points.map((pt) => ({
              time: pt.time + dt,
              price: roundP(pt.price + dp),
            })),
          }),
        };
      } else if (dragSession.handle === 'p1') {
        updated = { ...orig, p1: res.pt };
      } else if (dragSession.handle === 'p2') {
        updated = { ...orig, p2: res.pt };
      } else if (dragSession.handle === 'p3') {
        updated = { ...orig, p3: res.pt };
      } else if (dragSession.handle === 'sl') {
        updated = { ...orig, slPrice: res.pt.price };
      }

      setDragSession((prev) => (prev ? { ...prev, current: updated, moved: true } : null));
      return;
    }

    if (activeTool === 'cursor') return;

    const res = clientToPoint(e.clientX, e.clientY, activeTool !== 'brush');
    if (!res) return;
    setHoverPoint(res.pt);

    if (activeTool === 'brush' && isBrushDrawing) {
      setBrushPoints((prev) => {
        const last = prev[prev.length - 1];
        if (last && last.time === res.pt.time && Math.abs(last.price - res.pt.price) < 1e-6) {
          return prev;
        }
        return [...prev, res.pt];
      });
    }
  };

  const handleSvgPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    }

    if (dragSession) {
      // Prevent the subsequent synthetic click event from bubbling up to wrapper and deselecting!
      justReleasedDrawingRef.current = true;
      setTimeout(() => {
        justReleasedDrawingRef.current = false;
      }, 80);

      if (dragSession.moved && onUpdateDrawing) {
        const c = dragSession.current;
        onUpdateDrawing(dragSession.drawingId, {
          p1: c.p1,
          p2: c.p2,
          p3: c.p3,
          slPrice: c.slPrice,
          points: c.points,
        });
      }
      setDragSession(null);
      return;
    }

    if (activeTool === 'brush' && isBrushDrawing) {
      setIsBrushDrawing(false);
      if (brushPoints.length >= 2) {
        onAddDrawing({
          id: `drw_${Date.now()}`,
          tool: 'brush',
          p1: brushPoints[0],
          p2: brushPoints[brushPoints.length - 1],
          points: brushPoints,
          color: defaultColor,
          lineWidth: defaultWidth,
          lineStyle: defaultStrokeStyle,
          visible: true,
          locked: false,
          createdTf: tfMeta.label,
        });
      }
      setBrushPoints([]);
    }
  };

  // Click-based drawing creation
  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (activeTool === 'cursor' || activeTool === 'brush') return;
    const res = clientToPoint(e.clientX, e.clientY, true);
    if (!res) return;
    const { pt, x, y } = res;

    // 1-click tools
    if (activeTool === 'hline' || activeTool === 'vline') {
      const created: ChartDrawing = {
        id: `drw_${Date.now()}`,
        tool: activeTool,
        p1: pt,
        color: activeTool === 'hline' ? '#2563EB' : '#7C3AED',
        lineWidth: defaultWidth,
        lineStyle: 'dashed',
        visible: true,
        locked: false,
        createdTf: tfMeta.label,
      };
      onAddDrawing(created);
      onSelectDrawing?.(created.id);
      onToolComplete();
      return;
    }

    if (activeTool === 'text' || activeTool === 'callout') {
      setPendingTextPoint({ pt, tool: activeTool, x, y });
      setTextDraft(activeTool === 'text' ? 'BOS' : 'Zona Entry');
      return;
    }

    // 3-click Parallel Channel
    if (activeTool === 'channel') {
      if (!draftP1) {
        setDraftP1(pt);
      } else if (!draftP2) {
        setDraftP2(pt);
      } else {
        const created: ChartDrawing = {
          id: `drw_${Date.now()}`,
          tool: 'channel',
          p1: draftP1,
          p2: draftP2,
          p3: pt,
          color: '#2563EB',
          lineWidth: defaultWidth,
          lineStyle: defaultStrokeStyle,
          visible: true,
          locked: false,
          createdTf: tfMeta.label,
        };
        onAddDrawing(created);
        onSelectDrawing?.(created.id);
        setDraftP1(null);
        setDraftP2(null);
        onToolComplete();
      }
      return;
    }

    // 2-click tools
    if (!draftP1) {
      setDraftP1(pt);
    } else {
      const colorMap: Record<string, string> = {
        trendline: defaultColor,
        ray: defaultColor,
        fib: '#05C46B',
        rect: '#05C46B',
        arrow: '#D97706',
        circle: '#7C3AED',
        long: '#05C46B',
        short: '#EF4444',
        measure: '#2563EB',
      };
      const slPrice =
        activeTool === 'long' || activeTool === 'short'
          ? Number(
              (activeTool === 'long'
                ? draftP1.price - Math.abs(pt.price - draftP1.price) * 0.5
                : draftP1.price + Math.abs(pt.price - draftP1.price) * 0.5
              ).toFixed(meta.decimals)
            )
          : undefined;

      const created: ChartDrawing = {
        id: `drw_${Date.now()}`,
        tool: activeTool,
        p1: draftP1,
        p2: pt,
        ...(slPrice !== undefined && { slPrice }),
        ...(activeTool === 'fib' && {
          fibConfig: {
            ...DEFAULT_FIB_CONFIG,
            levels: DEFAULT_FIB_CONFIG.levels.map((l) => ({ ...l })),
          },
        }),
        color: colorMap[activeTool] || defaultColor,
        lineWidth: defaultWidth,
        lineStyle: defaultStrokeStyle,
        visible: true,
        locked: false,
        createdTf: tfMeta.label,
      };
      onAddDrawing(created);
      onSelectDrawing?.(created.id);
      setDraftP1(null);
      onToolComplete();
    }
  };

  const handleConfirmTextDrawing = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingTextPoint || !textDraft.trim()) {
      setPendingTextPoint(null);
      return;
    }
    if (pendingTextPoint.editingId && onUpdateDrawing) {
      onUpdateDrawing(pendingTextPoint.editingId, { label: textDraft.trim() });
    } else {
      const created: ChartDrawing = {
        id: `drw_${Date.now()}`,
        tool: pendingTextPoint.tool,
        p1: pendingTextPoint.pt,
        color: pendingTextPoint.tool === 'callout' ? '#4E7D36' : defaultColor,
        label: textDraft.trim(),
        visible: true,
        locked: false,
        createdTf: tfMeta.label,
      };
      onAddDrawing(created);
      onSelectDrawing?.(created.id);
    }
    setPendingTextPoint(null);
    setTextDraft('');
    onToolComplete();
  };

  const openEditText = (d: ChartDrawing) => {
    const c1 = pointToCoords(d.p1);
    if (!c1) return;
    setPendingTextPoint({
      pt: d.p1,
      tool: d.tool === 'callout' ? 'callout' : 'text',
      x: c1.x,
      y: c1.y,
      editingId: d.id,
    });
    setTextDraft(d.label || '');
  };

  // Render an interactive TradingView-style resize anchor circle
  const renderAnchor = (
    d: ChartDrawing,
    handle: DragHandleType,
    cx: number,
    cy: number,
    accent = d.color
  ) => {
    if (d.locked || lockDrawings) return null;
    return (
      <g
        key={`${d.id}_h_${handle}`}
        className="pointer-events-auto cursor-grab active:cursor-grabbing"
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => startDrag(e, d, handle)}
      >
        {/* Invisible large touch hit target for mobile */}
        <circle cx={cx} cy={cy} r={13} fill="transparent" />
        <circle cx={cx} cy={cy} r={5} fill="#FFFFFF" stroke={accent} strokeWidth={2.5} />
      </g>
    );
  };

  // Merge active drag preview cleanly into rendered drawings list
  const effectiveDrawings = useMemo(() => {
    return drawings
      .filter((d) => d.visible !== false)
      .map((d) => (dragSession && dragSession.drawingId === d.id ? dragSession.current : d));
  }, [drawings, dragSession]);

  const renderDrawingItem = (d: ChartDrawing, isDraft = false) => {
    const isSelected = !isDraft && selectedDrawingId === d.id;
    const isLocked = lockDrawings || Boolean(d.locked);
    const sw = d.lineWidth ?? 2;
    const dash = strokeDashArray(d.lineStyle);

    const canInteract = !isDraft && activeTool === 'cursor' && !isLocked;
    const bodyClass = canInteract
      ? 'pointer-events-auto cursor-move'
      : !isDraft && activeTool === 'cursor'
      ? 'pointer-events-auto cursor-pointer'
      : 'pointer-events-none';

    const onBodyClick = (e: React.MouseEvent) => {
      if (isDraft || activeTool !== 'cursor') return;
      e.stopPropagation();
      onSelectDrawing?.(d.id);
    };

    const onBodyPointerDown = (e: React.PointerEvent) => {
      if (isDraft || activeTool !== 'cursor') return;
      if (isLocked) {
        e.stopPropagation();
        onSelectDrawing?.(d.id);
        return;
      }
      startDrag(e, d, 'move');
    };

    const c1 = pointToCoords(d.p1);
    if (!c1) return null;

    // 1. Horizontal Line
    if (d.tool === 'hline') {
      return (
        <g key={d.id} opacity={isDraft ? 0.65 : 1}>
          <g className={bodyClass} onClick={onBodyClick} onPointerDown={onBodyPointerDown}>
            <line x1={0} y1={c1.y} x2={canvasWidth} y2={c1.y} stroke="transparent" strokeWidth={16} />
            <line
              x1={0}
              y1={c1.y}
              x2={canvasWidth}
              y2={c1.y}
              stroke={d.color}
              strokeWidth={isSelected ? sw + 1 : sw}
              strokeDasharray={dash ?? '5 4'}
            />
            <rect x={8} y={c1.y - 10} width={104} height={19} rx={5} fill={d.color} />
            <text x={14} y={c1.y + 3} fill="#FFFFFF" fontSize={10} fontWeight="700">
              S/R {formatMarketPrice(d.p1.price, meta.decimals)}
            </text>
          </g>
          {isSelected && renderAnchor(d, 'move', canvasWidth * 0.5, c1.y)}
        </g>
      );
    }

    // 2. Vertical Line
    if (d.tool === 'vline') {
      const dateStr = new Date(d.p1.time * 1000).toLocaleDateString('id-ID', {
        day: '2-digit',
        month: 'short',
      });
      return (
        <g key={d.id} opacity={isDraft ? 0.65 : 1}>
          <g className={bodyClass} onClick={onBodyClick} onPointerDown={onBodyPointerDown}>
            <line x1={c1.x} y1={0} x2={c1.x} y2={mainPaneHeight} stroke="transparent" strokeWidth={16} />
            <line
              x1={c1.x}
              y1={0}
              x2={c1.x}
              y2={mainPaneHeight}
              stroke={d.color}
              strokeWidth={isSelected ? sw + 1 : sw}
              strokeDasharray={dash ?? '5 4'}
            />
            <rect x={c1.x - 28} y={mainPaneHeight - 24} width={56} height={18} rx={4} fill={d.color} />
            <text x={c1.x} y={mainPaneHeight - 11} textAnchor="middle" fill="#FFFFFF" fontSize={10} fontWeight="700">
              {dateStr}
            </text>
          </g>
          {isSelected && renderAnchor(d, 'move', c1.x, mainPaneHeight * 0.5)}
        </g>
      );
    }

    // 3. Text Label (draggable + double-click to edit)
    if (d.tool === 'text') {
      const text = d.label || 'Note';
      const boxW = Math.max(48, text.length * 7.2 + 18);
      return (
        <g
          key={d.id}
          className={bodyClass}
          onClick={onBodyClick}
          onPointerDown={onBodyPointerDown}
          onDoubleClick={(e) => {
            if (isLocked) return;
            e.stopPropagation();
            openEditText(d);
          }}
        >
          <rect
            x={c1.x - 4}
            y={c1.y - 14}
            width={boxW}
            height={23}
            rx={6}
            fill={isDark ? 'rgba(30,34,45,0.92)' : 'rgba(255,255,255,0.94)'}
            stroke={isSelected ? '#05C46B' : d.color}
            strokeWidth={isSelected ? 2 : 1.2}
          />
          <text x={c1.x + 5} y={c1.y + 1} fill={isDark ? '#F8FAFC' : d.color} fontSize={11} fontWeight="800">
            {text}
          </text>
        </g>
      );
    }

    // 4. Price Callout (draggable + double-click to edit)
    if (d.tool === 'callout') {
      const caption = `${d.label || 'Tag'} · ${formatMarketPrice(d.p1.price, meta.decimals)}`;
      const boxW = Math.max(92, caption.length * 6.5 + 18);
      return (
        <g
          key={d.id}
          className={bodyClass}
          onClick={onBodyClick}
          onPointerDown={onBodyPointerDown}
          onDoubleClick={(e) => {
            if (isLocked) return;
            e.stopPropagation();
            openEditText(d);
          }}
        >
          <circle cx={c1.x} cy={c1.y} r={5} fill={d.color} stroke="#FFFFFF" strokeWidth={1.5} />
          <line x1={c1.x} y1={c1.y} x2={c1.x + 18} y2={c1.y - 18} stroke={d.color} strokeWidth={1.5} />
          <rect
            x={c1.x + 18}
            y={c1.y - 31}
            width={boxW}
            height={22}
            rx={6}
            fill={d.color}
            stroke={isSelected ? '#FFFFFF' : 'none'}
            strokeWidth={2}
          />
          <text x={c1.x + 26} y={c1.y - 16} fill="#FFFFFF" fontSize={10} fontWeight="700">
            {caption}
          </text>
        </g>
      );
    }

    // 5. Freehand Brush (draggable whole stroke)
    if (d.tool === 'brush' && d.points && d.points.length >= 2) {
      const coords = d.points
        .map((pt) => pointToCoords(pt))
        .filter((c): c is { x: number; y: number } => c !== null);
      if (coords.length < 2) return null;
      const pathStr = coords.map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');
      return (
        <g key={d.id} opacity={isDraft ? 0.8 : 1} className={bodyClass} onClick={onBodyClick} onPointerDown={onBodyPointerDown}>
          <path d={pathStr} fill="none" stroke="transparent" strokeWidth={16} />
          <path
            d={pathStr}
            fill="none"
            stroke={d.color}
            strokeWidth={isSelected ? sw + 1.5 : sw}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={dash}
          />
        </g>
      );
    }

    if (!d.p2) return null;
    const c2 = pointToCoords(d.p2);
    if (!c2) return null;

    // 6. Trendline
    if (d.tool === 'trendline') {
      return (
        <g key={d.id} opacity={isDraft ? 0.72 : 1}>
          <g className={bodyClass} onClick={onBodyClick} onPointerDown={onBodyPointerDown}>
            <line x1={c1.x} y1={c1.y} x2={c2.x} y2={c2.y} stroke="transparent" strokeWidth={16} />
            <line
              x1={c1.x}
              y1={c1.y}
              x2={c2.x}
              y2={c2.y}
              stroke={d.color}
              strokeWidth={isSelected ? sw + 1 : sw}
              strokeDasharray={dash}
            />
          </g>
          {isSelected ? (
            <>
              {renderAnchor(d, 'p1', c1.x, c1.y)}
              {renderAnchor(d, 'p2', c2.x, c2.y)}
            </>
          ) : (
            <>
              <circle cx={c1.x} cy={c1.y} r={3} fill="#FFFFFF" stroke={d.color} strokeWidth={1.8} />
              <circle cx={c2.x} cy={c2.y} r={3} fill="#FFFFFF" stroke={d.color} strokeWidth={1.8} />
            </>
          )}
        </g>
      );
    }

    // 7. Ray
    if (d.tool === 'ray') {
      const dx = c2.x - c1.x;
      const dy = c2.y - c1.y;
      const len = Math.hypot(dx, dy) || 1;
      const extX = c1.x + (dx / len) * 2600;
      const extY = c1.y + (dy / len) * 2600;
      return (
        <g key={d.id} opacity={isDraft ? 0.72 : 1}>
          <g className={bodyClass} onClick={onBodyClick} onPointerDown={onBodyPointerDown}>
            <line x1={c1.x} y1={c1.y} x2={extX} y2={extY} stroke="transparent" strokeWidth={16} />
            <line
              x1={c1.x}
              y1={c1.y}
              x2={extX}
              y2={extY}
              stroke={d.color}
              strokeWidth={isSelected ? sw + 1 : sw}
              strokeDasharray={dash}
            />
          </g>
          {isSelected ? (
            <>
              {renderAnchor(d, 'p1', c1.x, c1.y)}
              {renderAnchor(d, 'p2', c2.x, c2.y)}
            </>
          ) : (
            <>
              <circle cx={c1.x} cy={c1.y} r={3} fill="#FFFFFF" stroke={d.color} strokeWidth={1.8} />
              <circle cx={c2.x} cy={c2.y} r={3} fill="#FFFFFF" stroke={d.color} strokeWidth={1.8} />
            </>
          )}
        </g>
      );
    }

    // 8. Arrow
    if (d.tool === 'arrow') {
      const angle = Math.atan2(c2.y - c1.y, c2.x - c1.x);
      const headLen = 12;
      const ax1 = c2.x - headLen * Math.cos(angle - Math.PI / 6);
      const ay1 = c2.y - headLen * Math.sin(angle - Math.PI / 6);
      const ax2 = c2.x - headLen * Math.cos(angle + Math.PI / 6);
      const ay2 = c2.y - headLen * Math.sin(angle + Math.PI / 6);
      return (
        <g key={d.id} opacity={isDraft ? 0.72 : 1}>
          <g className={bodyClass} onClick={onBodyClick} onPointerDown={onBodyPointerDown}>
            <line x1={c1.x} y1={c1.y} x2={c2.x} y2={c2.y} stroke="transparent" strokeWidth={16} />
            <line
              x1={c1.x}
              y1={c1.y}
              x2={c2.x}
              y2={c2.y}
              stroke={d.color}
              strokeWidth={isSelected ? sw + 1 : sw}
              strokeDasharray={dash}
            />
            <polygon points={`${c2.x},${c2.y} ${ax1},${ay1} ${ax2},${ay2}`} fill={d.color} />
          </g>
          {isSelected && (
            <>
              {renderAnchor(d, 'p1', c1.x, c1.y)}
              {renderAnchor(d, 'p2', c2.x, c2.y)}
            </>
          )}
        </g>
      );
    }

    // 9. Parallel Channel (3 draggable anchors!)
    if (d.tool === 'channel') {
      const c3 = d.p3 ? pointToCoords(d.p3) : null;
      if (!c3) {
        return (
          <g key={d.id} opacity={0.75}>
            <line x1={c1.x} y1={c1.y} x2={c2.x} y2={c2.y} stroke={d.color} strokeWidth={sw} />
            <circle cx={c1.x} cy={c1.y} r={3.5} fill="#FFFFFF" stroke={d.color} strokeWidth={2} />
            <circle cx={c2.x} cy={c2.y} r={3.5} fill="#FFFFFF" stroke={d.color} strokeWidth={2} />
          </g>
        );
      }
      const t = c2.x !== c1.x ? (c3.x - c1.x) / (c2.x - c1.x) : 0;
      const lineYAtC3 = c1.y + t * (c2.y - c1.y);
      const offsetY = c3.y - lineYAtC3;

      const p1b = { x: c1.x, y: c1.y + offsetY };
      const p2b = { x: c2.x, y: c2.y + offsetY };
      const mid1 = { x: c1.x, y: c1.y + offsetY / 2 };
      const mid2 = { x: c2.x, y: c2.y + offsetY / 2 };

      return (
        <g key={d.id} opacity={isDraft ? 0.72 : 1}>
          <g className={bodyClass} onClick={onBodyClick} onPointerDown={onBodyPointerDown}>
            <polygon
              points={`${c1.x},${c1.y} ${c2.x},${c2.y} ${p2b.x},${p2b.y} ${p1b.x},${p1b.y}`}
              fill={`${d.color}1C`}
            />
            <line x1={c1.x} y1={c1.y} x2={c2.x} y2={c2.y} stroke={d.color} strokeWidth={isSelected ? sw + 1 : sw} />
            <line x1={p1b.x} y1={p1b.y} x2={p2b.x} y2={p2b.y} stroke={d.color} strokeWidth={isSelected ? sw + 1 : sw} />
            <line
              x1={mid1.x}
              y1={mid1.y}
              x2={mid2.x}
              y2={mid2.y}
              stroke={d.color}
              strokeWidth={1}
              strokeDasharray="4 4"
              opacity={0.7}
            />
          </g>
          {isSelected && (
            <>
              {renderAnchor(d, 'p1', c1.x, c1.y)}
              {renderAnchor(d, 'p2', c2.x, c2.y)}
              {renderAnchor(d, 'p3', c3.x, c3.y)}
            </>
          )}
        </g>
      );
    }

    // 10. Fibonacci Retracement (Fully configurable, draggable body + p1/p2 anchors + double-click to configure!)
    if (d.tool === 'fib') {
      const cfg: FibConfig = d.fibConfig ?? DEFAULT_FIB_CONFIG;
      const enabledLevels = cfg.levels.filter((l) => l.enabled);
      const extend = Boolean(cfg.extendRight || d.extendRight);

      const rawLeft = Math.min(c1.x, c2.x);
      const rawRight = Math.max(c1.x, c2.x);
      const left = rawLeft;
      const right = extend ? canvasWidth : Math.max(rawRight, rawLeft + 120);
      const width = Math.max(20, right - left);
      const labelX = Math.max(8, Math.min(left + 5, canvasWidth - 150));

      const anchorStart = cfg.reversed ? d.p2.price : d.p1.price;
      const anchorEnd = cfg.reversed ? d.p1.price : d.p2.price;
      const priceDiff = anchorEnd - anchorStart;

      const levelCoords = enabledLevels.map((lv) => {
        const lvPrice = anchorEnd - priceDiff * lv.ratio;
        const coord = pointToCoords({ time: d.p1.time, price: lvPrice });
        return { ...lv, price: lvPrice, y: coord?.y ?? c1.y };
      });

      return (
        <g key={d.id} opacity={isDraft ? 0.75 : 1}>
          <g
            className={bodyClass}
            onClick={onBodyClick}
            onPointerDown={onBodyPointerDown}
            onDoubleClick={(e) => {
              if (isDraft || isLocked) return;
              e.stopPropagation();
              setEditingFibId(d.id);
            }}
          >
            {cfg.showBackground !== false &&
              levelCoords.slice(0, -1).map((lv, idx) => {
                const next = levelCoords[idx + 1];
                const top = Math.min(lv.y, next.y);
                const h = Math.abs(next.y - lv.y);
                return (
                  <rect
                    key={`band_${idx}_${lv.ratio}`}
                    x={left}
                    y={top}
                    width={width}
                    height={h}
                    fill={`${lv.color}16`}
                  />
                );
              })}
            <line x1={c1.x} y1={c1.y} x2={c2.x} y2={c2.y} stroke="#94A3B8" strokeWidth={1} strokeDasharray="3 3" />
            {levelCoords.map((lv, idx) => {
              const ratioText = cfg.showPercents
                ? `${(lv.ratio * 100).toFixed(1)}%`
                : lv.ratio.toString();
              const priceText = cfg.showPrices !== false ? ` (${formatMarketPrice(lv.price, meta.decimals)})` : '';
              return (
                <g key={`lv_${idx}_${lv.ratio}`}>
                  <line x1={left} y1={lv.y} x2={right} y2={lv.y} stroke="transparent" strokeWidth={10} />
                  <line
                    x1={left}
                    y1={lv.y}
                    x2={right}
                    y2={lv.y}
                    stroke={lv.color}
                    strokeWidth={lv.ratio === 0.618 || lv.ratio === 0.705 || lv.ratio === 0.5 ? 1.8 : 1.15}
                    strokeDasharray={dash}
                  />
                  <text x={labelX} y={lv.y - 3} fill={lv.color} fontSize={9.5} fontWeight="700">
                    {ratioText}
                    {priceText}
                  </text>
                </g>
              );
            })}
          </g>
          {isSelected && (
            <>
              {renderAnchor(d, 'p1', c1.x, c1.y, '#05C46B')}
              {renderAnchor(d, 'p2', c2.x, c2.y, '#05C46B')}
            </>
          )}
        </g>
      );
    }

    // 11. Rectangle / Supply-Demand Zone (flexible across timeframes + optional Extend Right!)
    if (d.tool === 'rect') {
      const rx = Math.min(c1.x, c2.x);
      const ry = Math.min(c1.y, c2.y);
      const rawW = Math.abs(c2.x - c1.x);
      const rw = d.extendRight ? Math.max(24, canvasWidth - rx) : Math.max(16, rawW);
      const rh = Math.max(10, Math.abs(c2.y - c1.y));
      const labelX = Math.max(8, rx + 6);
      return (
        <g key={d.id} opacity={isDraft ? 0.68 : 1}>
          <g className={bodyClass} onClick={onBodyClick} onPointerDown={onBodyPointerDown}>
            <rect
              x={rx}
              y={ry}
              width={rw}
              height={rh}
              fill={`${d.color}22`}
              stroke={d.color}
              strokeWidth={isSelected ? sw + 1 : 1.5}
              strokeDasharray={dash}
            />
            <text x={labelX} y={ry + 13} fill={d.color} fontSize={10} fontWeight="700">
              {d.label || 'Zone'}
            </text>
          </g>
          {isSelected && (
            <>
              {renderAnchor(d, 'p1', c1.x, c1.y)}
              {renderAnchor(d, 'p2', c2.x, c2.y)}
            </>
          )}
        </g>
      );
    }

    // 12. Circle / Ellipse
    if (d.tool === 'circle') {
      const cx = (c1.x + c2.x) / 2;
      const cy = (c1.y + c2.y) / 2;
      const rx = Math.max(10, Math.abs(c2.x - c1.x) / 2);
      const ry = Math.max(10, Math.abs(c2.y - c1.y) / 2);
      return (
        <g key={d.id} opacity={isDraft ? 0.68 : 1}>
          <g className={bodyClass} onClick={onBodyClick} onPointerDown={onBodyPointerDown}>
            <ellipse
              cx={cx}
              cy={cy}
              rx={rx}
              ry={ry}
              fill={`${d.color}1C`}
              stroke={d.color}
              strokeWidth={isSelected ? sw + 1 : sw}
              strokeDasharray={dash}
            />
          </g>
          {isSelected && (
            <>
              {renderAnchor(d, 'p1', c1.x, c1.y)}
              {renderAnchor(d, 'p2', c2.x, c2.y)}
            </>
          )}
        </g>
      );
    }

    // 13. Long / Short Position R:R
    if (d.tool === 'long' || d.tool === 'short') {
      const isLong = d.tool === 'long';
      const slPrice = getEffectiveSlPrice(d);
      const slCoord = pointToCoords({ time: d.p1.time, price: slPrice });
      const slY = slCoord ? slCoord.y : isLong ? c1.y + Math.abs(c2.y - c1.y) * 0.5 : c1.y - Math.abs(c2.y - c1.y) * 0.5;

      const left = Math.min(c1.x, c2.x);
      const right = Math.max(c1.x, c2.x, left + 96);
      const width = right - left;

      const rewardTop = Math.min(c1.y, c2.y);
      const rewardH = Math.max(10, Math.abs(c2.y - c1.y));
      const riskTop = Math.min(c1.y, slY);
      const riskH = Math.max(10, Math.abs(slY - c1.y));

      const rewardDiff = Math.abs(d.p2.price - d.p1.price);
      const riskDiff = Math.abs(d.p1.price - slPrice);
      const rewardPct = d.p1.price > 0 ? (rewardDiff / d.p1.price) * 100 : 0;
      const riskPct = d.p1.price > 0 ? (riskDiff / d.p1.price) * 100 : 0;
      const rr = riskDiff > 0 ? (rewardDiff / riskDiff).toFixed(2) : '∞';

      return (
        <g key={d.id} opacity={isDraft ? 0.72 : 1}>
          <g className={bodyClass} onClick={onBodyClick} onPointerDown={onBodyPointerDown}>
            <rect
              x={left}
              y={rewardTop}
              width={width}
              height={rewardH}
              fill="rgba(5, 196, 107, 0.18)"
              stroke="#05C46B"
              strokeWidth={isSelected ? 2 : 1.2}
            />
            <rect
              x={left}
              y={riskTop}
              width={width}
              height={riskH}
              fill="rgba(239, 68, 68, 0.16)"
              stroke="#EF4444"
              strokeWidth={isSelected ? 2 : 1.2}
            />
            <line
              x1={left}
              y1={c1.y}
              x2={left + width}
              y2={c1.y}
              stroke={isDark ? '#E2E8F0' : '#1E2923'}
              strokeWidth={1.5}
              strokeDasharray="3 3"
            />
            <text x={left + 6} y={isLong ? rewardTop + 12 : rewardTop + rewardH - 4} fill="#05C46B" fontSize={9.5} fontWeight="700">
              TP {formatMarketPrice(d.p2.price, meta.decimals)} (+{rewardPct.toFixed(2)}%)
            </text>
            <text x={left + 6} y={isLong ? riskTop + riskH - 4 : riskTop + 12} fill="#EF4444" fontSize={9.5} fontWeight="700">
              SL {formatMarketPrice(slPrice, meta.decimals)} (-{riskPct.toFixed(2)}%)
            </text>
            <rect x={left + 4} y={c1.y - 10} width={118} height={19} rx={5} fill="#1E2923" />
            <text x={left + 10} y={c1.y + 3} fill="#FFFFFF" fontSize={10} fontWeight="700">
              {isLong ? 'LONG' : 'SHORT'} · R:R 1:{rr}
            </text>
          </g>
          {isSelected && (
            <>
              {renderAnchor(d, 'p1', left, c1.y, '#1E2923')}
              {renderAnchor(d, 'p2', right, c2.y, '#05C46B')}
              {renderAnchor(d, 'sl', left + width * 0.5, slY, '#EF4444')}
            </>
          )}
        </g>
      );
    }

    // 14. Measure / Ruler
    if (d.tool === 'measure') {
      const rx = Math.min(c1.x, c2.x);
      const ry = Math.min(c1.y, c2.y);
      const rw = Math.max(12, Math.abs(c2.x - c1.x));
      const rh = Math.max(12, Math.abs(c2.y - c1.y));
      const diff = d.p2.price - d.p1.price;
      const pct = d.p1.price !== 0 ? (diff / d.p1.price) * 100 : 0;
      const bars = Math.max(1, Math.round(Math.abs(d.p2.time - d.p1.time) / tfMeta.seconds));
      const isUp = diff >= 0;
      const color = isUp ? '#05C46B' : '#EF4444';

      return (
        <g key={d.id} opacity={isDraft ? 0.78 : 1}>
          <g className={bodyClass} onClick={onBodyClick} onPointerDown={onBodyPointerDown}>
            <rect
              x={rx}
              y={ry}
              width={rw}
              height={rh}
              fill={isUp ? 'rgba(5,196,107,0.12)' : 'rgba(239,68,68,0.12)'}
              stroke={color}
              strokeWidth={1}
              strokeDasharray="4 3"
            />
            <rect x={rx + rw / 2 - 74} y={ry + rh / 2 - 12} width={148} height={24} rx={6} fill={color} />
            <text x={rx + rw / 2} y={ry + rh / 2 + 4} textAnchor="middle" fill="#FFFFFF" fontSize={10} fontWeight="700">
              {isUp ? '+' : ''}
              {pct.toFixed(2)}% · {bars} bar
            </text>
          </g>
          {isSelected && (
            <>
              {renderAnchor(d, 'p1', c1.x, c1.y, color)}
              {renderAnchor(d, 'p2', c2.x, c2.y, color)}
            </>
          )}
        </g>
      );
    }

    return null;
  };

  // Build active draft preview
  const draftDrawing: ChartDrawing | null = useMemo(() => {
    if (activeTool === 'brush' && isBrushDrawing && brushPoints.length >= 2) {
      return {
        id: 'draft_brush',
        tool: 'brush',
        p1: brushPoints[0],
        p2: brushPoints[brushPoints.length - 1],
        points: brushPoints,
        color: defaultColor,
        lineWidth: defaultWidth,
        lineStyle: defaultStrokeStyle,
      };
    }
    if (activeTool === 'channel' && draftP1 && hoverPoint) {
      return {
        id: 'draft_channel',
        tool: 'channel',
        p1: draftP1,
        p2: draftP2 ?? hoverPoint,
        p3: draftP2 ? hoverPoint : undefined,
        color: '#2563EB',
        lineWidth: defaultWidth,
        lineStyle: defaultStrokeStyle,
      };
    }
    if (
      draftP1 &&
      hoverPoint &&
      activeTool !== 'cursor' &&
      activeTool !== 'hline' &&
      activeTool !== 'vline' &&
      activeTool !== 'text' &&
      activeTool !== 'callout' &&
      activeTool !== 'brush'
    ) {
      return {
        id: 'draft',
        tool: activeTool,
        p1: draftP1,
        p2: hoverPoint,
        color: activeTool === 'short' ? '#EF4444' : activeTool === 'fib' ? '#05C46B' : defaultColor,
        lineWidth: defaultWidth,
        lineStyle: defaultStrokeStyle,
      };
    }
    return null;
  }, [activeTool, isBrushDrawing, brushPoints, draftP1, draftP2, hoverPoint, defaultColor, defaultWidth, defaultStrokeStyle]);

  const toolHint = useMemo(() => {
    if (dragSession) return 'Geser titik/gambar · Lepas untuk menyimpan';
    if (activeTool === 'cursor') return null;
    if (activeTool === 'brush') return 'Tahan & seret pada chart untuk mencoret bebas';
    if (activeTool === 'hline') return 'Klik untuk meletakkan Garis Horizontal S/R';
    if (activeTool === 'vline') return 'Klik untuk meletakkan Garis Vertikal Waktu';
    if (activeTool === 'text' || activeTool === 'callout') return 'Klik posisi pada chart untuk menulis catatan';
    if (activeTool === 'channel') {
      if (!draftP1) return 'Parallel Channel: Klik titik awal (1/3)';
      if (!draftP2) return 'Parallel Channel: Klik titik ujung garis (2/3)';
      return 'Parallel Channel: Klik untuk menentukan lebar channel (3/3)';
    }
    return draftP1 ? 'Klik titik kedua untuk menyelesaikan gambar (Esc batal)' : 'Klik titik pertama pada chart (Esc batal)';
  }, [activeTool, draftP1, draftP2, dragSession]);

  const editingFibDrawing = useMemo(
    () => drawings.find((d) => d.id === editingFibId && d.tool === 'fib') ?? null,
    [drawings, editingFibId]
  );

  return (
    <div
      ref={wrapperRef}
      onClick={() => {
        if (justReleasedDrawingRef.current) return;
        if (activeTool === 'cursor' && selectedDrawingId && onSelectDrawing) {
          onSelectDrawing(null);
        }
      }}
      className={`relative flex-1 w-full h-full overflow-hidden select-none ${
        isDark ? 'bg-[#131722]' : 'bg-[#FAFBF9]'
      }`}
    >
      {/* Top-Left OHLCV + Indicator Legend Pills */}
      <div className="absolute top-2 left-3 z-10 pointer-events-none flex flex-col gap-1 max-w-[75%]">
        <div
          className={`inline-flex flex-wrap items-center gap-x-2.5 gap-y-0.5 backdrop-blur-xs px-2.5 py-1 rounded-lg border w-fit ${
            isDark
              ? 'bg-[#131722]/85 border-[#2A2E39] text-slate-200'
              : 'bg-[#FAFBF9]/85 border-[#E4E9E6]/70 text-[#1E2923]'
          }`}
        >
          <span className="text-xs font-extrabold font-montserrat">{symbol}</span>
          <span className={`text-[10px] font-bold uppercase ${isDark ? 'text-slate-400' : 'text-[#6B7C72]'}`}>
            {tfMeta.label}
            {chartType === 'heikin_ashi' ? ' · HA' : ''}
          </span>
          {displayCandle && !compact && (
            <div className="flex items-center gap-2 text-[11px] font-semibold">
              <span className={isDark ? 'text-slate-400' : 'text-[#6B7C72]'}>
                O <strong className={isDark ? 'text-white' : 'text-[#1E2923]'}>{formatMarketPrice(displayCandle.open, meta.decimals)}</strong>
              </span>
              <span className={isDark ? 'text-slate-400' : 'text-[#6B7C72]'}>
                H <strong className="text-[#05C46B]">{formatMarketPrice(displayCandle.high, meta.decimals)}</strong>
              </span>
              <span className={isDark ? 'text-slate-400' : 'text-[#6B7C72]'}>
                L <strong className="text-[#EF5350]">{formatMarketPrice(displayCandle.low, meta.decimals)}</strong>
              </span>
              <span className={isDark ? 'text-slate-400' : 'text-[#6B7C72]'}>
                C{' '}
                <strong className={displayCandle.close >= displayCandle.open ? 'text-[#05C46B]' : 'text-[#EF5350]'}>
                  {formatMarketPrice(displayCandle.close, meta.decimals)}
                </strong>
              </span>
            </div>
          )}
          {countdown && !replayActive && (
            <span className="px-1.5 py-0.5 rounded bg-[#05C46B]/15 text-[#05C46B] text-[10px] font-mono font-bold">
              {countdown}
            </span>
          )}
          {replayActive && (
            <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-extrabold">
              REPLAY
            </span>
          )}
        </div>

        {/* Active Indicator Legend Pills */}
        {!compact && activeIndicators.length > 0 && (
          <div className="flex flex-wrap items-center gap-1 pointer-events-auto">
            {activeIndicators.map((ind) => {
              const info = INDICATOR_META[ind];
              return (
                <span
                  key={ind}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                    isDark
                      ? 'bg-[#1E222D]/90 border-[#2A2E39] text-slate-300'
                      : 'bg-white/90 border-[#E4E9E6] text-[#1E2923]'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: info.color }} />
                  <span>{info.label}</span>
                  {onRemoveIndicator && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveIndicator(ind);
                      }}
                      className="hover:text-red-500 ml-0.5"
                      title={`Hapus ${info.label}`}
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  )}
                </span>
              );
            })}
          </div>
        )}
      </div>

      {/* Floating Style & Layer Control Bar */}
      {(selectedDrawing || (activeTool !== 'cursor' && !compact)) && (
        <div
          onClick={(e) => e.stopPropagation()}
          className={`absolute top-2 left-1/2 -translate-x-1/2 z-30 flex flex-wrap items-center gap-1.5 px-2.5 py-1.5 rounded-xl shadow-lg border max-w-[92%] ${
            isDark
              ? 'bg-[#1E222D]/95 border-[#2A2E39] text-slate-200'
              : 'bg-white/95 border-[#E4E9E6] text-[#1E2923]'
          }`}
        >
          {/* Color Swatches */}
          <div className="flex items-center gap-1">
            {DRAWING_COLORS.map((c) => {
              const currentColor = selectedDrawing ? selectedDrawing.color : defaultColor;
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => {
                    if (selectedDrawing && onUpdateDrawing) {
                      onUpdateDrawing(selectedDrawing.id, { color: c });
                    } else {
                      setDefaultColor(c);
                    }
                  }}
                  className={`w-4 h-4 rounded-full border transition-transform hover:scale-110 ${
                    currentColor === c ? 'ring-2 ring-[#05C46B] ring-offset-1' : 'border-slate-300'
                  }`}
                  style={{ backgroundColor: c }}
                />
              );
            })}
          </div>

          <div className={`w-px h-4 ${isDark ? 'bg-[#2A2E39]' : 'bg-[#E4E9E6]'}`} />

          {/* Line Width */}
          <div className="flex items-center gap-0.5">
            {[1, 2, 3].map((w) => {
              const curW = selectedDrawing ? selectedDrawing.lineWidth ?? 2 : defaultWidth;
              return (
                <button
                  key={w}
                  type="button"
                  onClick={() => {
                    if (selectedDrawing && onUpdateDrawing) {
                      onUpdateDrawing(selectedDrawing.id, { lineWidth: w });
                    } else {
                      setDefaultWidth(w);
                    }
                  }}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold ${
                    curW === w
                      ? 'bg-[#05C46B] text-white'
                      : isDark
                      ? 'text-slate-400 hover:bg-[#2A2E39]'
                      : 'text-[#6B7C72] hover:bg-[#F8FAF9]'
                  }`}
                >
                  {w}px
                </button>
              );
            })}
          </div>

          <div className={`w-px h-4 ${isDark ? 'bg-[#2A2E39]' : 'bg-[#E4E9E6]'}`} />

          {/* Stroke Style */}
          <div className="flex items-center gap-0.5">
            {(
              [
                { id: 'solid', label: '—' },
                { id: 'dashed', label: '--' },
                { id: 'dotted', label: '···' },
              ] as const
            ).map((st) => {
              const curSt = selectedDrawing ? selectedDrawing.lineStyle ?? 'solid' : defaultStrokeStyle;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => {
                    if (selectedDrawing && onUpdateDrawing) {
                      onUpdateDrawing(selectedDrawing.id, { lineStyle: st.id });
                    } else {
                      setDefaultStrokeStyle(st.id);
                    }
                  }}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold ${
                    curSt === st.id
                      ? 'bg-[#05C46B] text-white'
                      : isDark
                      ? 'text-slate-400 hover:bg-[#2A2E39]'
                      : 'text-[#6B7C72] hover:bg-[#F8FAF9]'
                  }`}
                >
                  {st.label}
                </button>
              );
            })}
          </div>

          {selectedDrawing && (
            <>
              <div className={`w-px h-4 ${isDark ? 'bg-[#2A2E39]' : 'bg-[#E4E9E6]'}`} />

              {selectedDrawing.tool === 'fib' && (
                <button
                  type="button"
                  onClick={() => setEditingFibId(selectedDrawing.id)}
                  title="Konfigurasi Level Fibonacci (ICT/OTE, Reverse, Extend)"
                  className="px-2 py-1 rounded-lg bg-[#05C46B]/15 text-[#05C46B] hover:bg-[#05C46B] hover:text-white text-[10px] font-extrabold inline-flex items-center gap-1 transition-colors"
                >
                  <Settings className="w-3 h-3" />
                  <span>Atur Fib</span>
                </button>
              )}

              {(selectedDrawing.tool === 'rect' || selectedDrawing.tool === 'fib') && onUpdateDrawing && (
                <button
                  type="button"
                  onClick={() => {
                    if (selectedDrawing.tool === 'fib') {
                      const prevCfg = selectedDrawing.fibConfig ?? DEFAULT_FIB_CONFIG;
                      const nextExt = !(prevCfg.extendRight || selectedDrawing.extendRight);
                      onUpdateDrawing(selectedDrawing.id, {
                        extendRight: nextExt,
                        fibConfig: { ...prevCfg, extendRight: nextExt },
                      });
                    } else {
                      onUpdateDrawing(selectedDrawing.id, {
                        extendRight: !selectedDrawing.extendRight,
                      });
                    }
                  }}
                  title="Perpanjang ke kanan agar fleksibel di semua timeframe"
                  className={`p-1 rounded-lg transition-colors ${
                    selectedDrawing.extendRight || selectedDrawing.fibConfig?.extendRight
                      ? 'bg-[#05C46B]/20 text-[#05C46B]'
                      : 'hover:bg-slate-500/15'
                  }`}
                >
                  <ArrowRightToLine className="w-3.5 h-3.5" />
                </button>
              )}

              {(selectedDrawing.tool === 'text' || selectedDrawing.tool === 'callout') && (
                <button
                  type="button"
                  onClick={() => openEditText(selectedDrawing)}
                  title="Edit Teks"
                  className="p-1 rounded-lg hover:bg-[#05C46B]/15 text-[#05C46B]"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
              )}

              {onUpdateDrawing && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdateDrawing(selectedDrawing.id, { locked: !selectedDrawing.locked })
                  }
                  title={selectedDrawing.locked ? 'Buka Kunci Layer' : 'Kunci Layer Ini'}
                  className={`p-1 rounded-lg ${
                    selectedDrawing.locked ? 'bg-amber-500/20 text-amber-500' : 'hover:bg-slate-500/15'
                  }`}
                >
                  {selectedDrawing.locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                </button>
              )}

              {onDuplicateDrawing && (
                <button
                  type="button"
                  onClick={() => onDuplicateDrawing(selectedDrawing.id)}
                  title="Duplikasi Layer"
                  className="p-1 rounded-lg hover:bg-slate-500/15"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
              )}

              {onDeleteDrawing && (
                <button
                  type="button"
                  onClick={() => onDeleteDrawing(selectedDrawing.id)}
                  title="Hapus Layer (Delete)"
                  className="p-1 rounded-lg text-red-500 hover:bg-red-500/15"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </>
          )}
        </div>
      )}

      {/* Active Drawing / Drag Hint */}
      {toolHint && !pendingTextPoint && (
        <div className="absolute bottom-8 left-1/2 -translate-x-1/2 z-20 pointer-events-none bg-[#1E2923]/90 text-white text-[10px] font-bold px-3 py-1 rounded-full shadow-md whitespace-nowrap">
          {toolHint}
        </div>
      )}

      {/* Inline Text / Callout Input Popup */}
      {pendingTextPoint && (
        <form
          onSubmit={handleConfirmTextDrawing}
          onClick={(e) => e.stopPropagation()}
          style={{
            left: Math.min(Math.max(16, pendingTextPoint.x), Math.max(16, canvasWidth - 220)),
            top: Math.min(Math.max(48, pendingTextPoint.y - 16), Math.max(48, mainPaneHeight - 60)),
          }}
          className={`absolute z-30 flex items-center gap-1.5 p-1.5 rounded-xl shadow-xl border ${
            isDark ? 'bg-[#1E222D] border-[#2A2E39]' : 'bg-white border-[#E4E9E6]'
          }`}
        >
          <input
            type="text"
            autoFocus
            value={textDraft}
            onChange={(e) => setTextDraft(e.target.value)}
            placeholder="Ketik label (BOS, OB, dll)..."
            className={`w-36 px-2 py-1 rounded-lg text-xs font-bold outline-none border ${
              isDark
                ? 'bg-[#131722] border-[#2A2E39] text-white focus:border-[#05C46B]'
                : 'bg-[#F8FAF9] border-[#E4E9E6] text-[#1E2923] focus:border-[#05C46B]'
            }`}
          />
          <button
            type="submit"
            className="px-2.5 py-1 rounded-lg bg-[#05C46B] text-white text-[11px] font-extrabold"
          >
            OK
          </button>
          <button
            type="button"
            onClick={() => setPendingTextPoint(null)}
            className="p-1 text-slate-400 hover:text-red-500"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </form>
      )}

      {/* Loading Indicator */}
      {isLoading && (
        <div
          className={`absolute inset-0 z-20 backdrop-blur-[1px] flex items-center justify-center ${
            isDark ? 'bg-[#131722]/60' : 'bg-[#FAFBF9]/60'
          }`}
        >
          <div
            className={`px-4 py-2 rounded-xl border shadow-md text-xs font-bold flex items-center gap-2 ${
              isDark
                ? 'bg-[#1E222D] border-[#2A2E39] text-white'
                : 'bg-white border-[#E4E9E6] text-[#1E2923]'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-[#05C46B] animate-ping" />
            <span>Memuat data {symbol}...</span>
          </div>
        </div>
      )}

      {/* Lightweight Charts Container */}
      <div ref={chartContainerRef} className="w-full h-full" />

      {/* Interactive SVG Layer Overlay clipped cleanly to Main Price Pane (Pane 0) */}
      <svg
        ref={svgRef}
        onClick={handleSvgClick}
        onPointerDown={handleSvgPointerDown}
        onPointerMove={handleSvgPointerMove}
        onPointerUp={handleSvgPointerUp}
        onPointerCancel={handleSvgPointerUp}
        style={{ height: `${mainPaneHeight}px`, touchAction: activeTool !== 'cursor' || dragSession ? 'none' : 'auto' }}
        className={`absolute top-0 left-0 w-full z-[5] ${
          dragSession
            ? 'pointer-events-auto cursor-grabbing'
            : activeTool === 'cursor'
            ? 'pointer-events-none'
            : activeTool === 'brush'
            ? 'pointer-events-auto cursor-cell'
            : 'pointer-events-auto cursor-crosshair'
        }`}
      >
        {showDrawings && effectiveDrawings.map((d) => renderDrawingItem(d))}
        {draftDrawing && renderDrawingItem(draftDrawing, true)}
      </svg>

      {/* Auto-Fit / Reset Zoom Button */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          chartRef.current?.timeScale().fitContent();
          scheduleOverlaySync();
        }}
        title="Auto Fit / Reset Zoom Chart"
        className={`absolute bottom-1.5 right-16 z-10 px-2 py-0.5 rounded-md border text-[10px] font-extrabold flex items-center gap-1 transition-colors ${
          isDark
            ? 'bg-[#1E222D]/90 border-[#2A2E39] text-slate-300 hover:text-white'
            : 'bg-white/90 border-[#E4E9E6] text-[#6B7C72] hover:text-[#1E2923]'
        }`}
      >
        <Maximize2 className="w-2.5 h-2.5" />
        <span>Auto</span>
      </button>

      {/* Subtle bottom-left status tag (positioned cleanly above time axis) */}
      <div className="absolute bottom-7 left-3 z-10 pointer-events-none flex items-center gap-2 text-[10px] text-[#6B7C72]/85 font-medium">
        <span>KRTrade Chart · UTC+7</span>
        <span className={`inline-flex items-center gap-1 ${source === 'live' ? 'text-[#05C46B]' : 'text-amber-600'}`}>
          <span className={`w-1.5 h-1.5 rounded-full ${source === 'live' ? 'bg-[#05C46B]' : 'bg-amber-500'}`} />
          {source === 'live' ? 'Data pasar asli' : 'Data simulasi'}
        </span>
      </div>

      {/* Fibonacci Retracement Configuration Modal */}
      {editingFibDrawing && onUpdateDrawing && (
        <FibSettingsModal
          isOpen={Boolean(editingFibDrawing)}
          config={editingFibDrawing.fibConfig ?? DEFAULT_FIB_CONFIG}
          theme={theme}
          onSave={(nextCfg) =>
            onUpdateDrawing(editingFibDrawing.id, {
              fibConfig: nextCfg,
              extendRight: nextCfg.extendRight,
            })
          }
          onClose={() => setEditingFibId(null)}
        />
      )}
    </div>
  );
}
