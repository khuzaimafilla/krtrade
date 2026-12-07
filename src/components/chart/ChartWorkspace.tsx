'use client';

import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useAuth } from '@/context/AuthContext';
import { getStoredTrades, setStoredTrades } from '@/lib/storage';
import { TradeLog } from '@/types';
import {
  ChartTimeframe,
  DEFAULT_WATCHLIST,
  calculateSimPnl,
  formatMarketPrice,
  getSymbolMeta,
} from '@/lib/chart/symbols';
import { OHLCVCandle } from '@/lib/chart/indicators';
import type { TickerQuote } from '@/app/api/market/ticker/route';
import ChartTopBar from './ChartTopBar';
import DrawingToolbar from './DrawingToolbar';
import LayerManagerPanel from './LayerManagerPanel';
import ProChartCanvas from './ProChartCanvas';
import WatchlistAndOrderPanel from './WatchlistAndOrderPanel';
import TradingBottomPanel from './TradingBottomPanel';
import {
  ChartDrawing,
  ChartTheme,
  ChartType,
  DrawingTool,
  IndicatorKey,
  LayoutMode,
  PriceAlert,
  SimHistoryTrade,
  SimPosition,
} from './types';
import { CheckCircle2, Bell, Info } from 'lucide-react';

const STORAGE_KEYS = {
  WATCHLIST: 'krtrade_chart_watchlist',
  DRAWINGS: 'krtrade_chart_drawings_v1',
  ALERTS: 'krtrade_chart_alerts_v1',
  SIM_STATE: 'krtrade_chart_sim_v1',
  THEME: 'krtrade_chart_theme',
};

interface StoredSimState {
  balance: number;
  defaultLot: number;
  positions: SimPosition[];
  history: SimHistoryTrade[];
}

const EXTRA_DEFAULTS = ['XAU/USD', 'ETH/USDT', 'EUR/USD'];

export default function ChartWorkspace() {
  const { user, isGuest } = useAuth();
  const workspaceRef = useRef<HTMLDivElement>(null);
  const chartCaptureRef = useRef<HTMLDivElement>(null);

  // Core chart state
  const [symbol, setSymbol] = useState('BTC/USDT');
  const [extraSymbols, setExtraSymbols] = useState<string[]>(EXTRA_DEFAULTS);
  const [timeframe, setTimeframe] = useState<ChartTimeframe>('1d');
  const [chartType, setChartType] = useState<ChartType>('candlestick');
  const [layoutMode, setLayoutMode] = useState<LayoutMode>(1);
  const [theme, setTheme] = useState<ChartTheme>('light');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [activeIndicators, setActiveIndicators] = useState<IndicatorKey[]>(['ema20', 'volume']);
  const [showWatchlist, setShowWatchlist] = useState(true);
  const [showLayersPanel, setShowLayersPanel] = useState(false);

  // Market data
  const [candles, setCandles] = useState<OHLCVCandle[]>([]);
  const [extraCandles, setExtraCandles] = useState<Record<string, { candles: OHLCVCandle[]; source: 'live' | 'simulated' }>>({});
  const [dataSource, setDataSource] = useState<'live' | 'simulated'>('live');
  const [isLoadingCandles, setIsLoadingCandles] = useState(true);
  const [tickers, setTickers] = useState<Record<string, TickerQuote>>({});
  const [watchlist, setWatchlist] = useState<string[]>(DEFAULT_WATCHLIST);

  // Drawing tools & Undo/Redo per symbol
  const [activeTool, setActiveTool] = useState<DrawingTool>('cursor');
  const [magnetMode, setMagnetMode] = useState(false);
  const [lockDrawings, setLockDrawings] = useState(false);
  const [showDrawings, setShowDrawings] = useState(true);
  const [selectedDrawingId, setSelectedDrawingId] = useState<string | null>(null);
  const [drawingsBySymbol, setDrawingsBySymbol] = useState<Record<string, ChartDrawing[]>>({});
  const [redoBySymbol, setRedoBySymbol] = useState<Record<string, ChartDrawing[]>>({});

  // Price alerts
  const [alerts, setAlerts] = useState<PriceAlert[]>([]);

  // Bar Replay state
  const [replayActive, setReplayActive] = useState(false);
  const [replayIndex, setReplayIndex] = useState<number>(0);
  const [replayPlaying, setReplayPlaying] = useState(false);
  const [replaySpeed, setReplaySpeed] = useState<1 | 2 | 4>(1);

  // Paper Trading Simulator state
  const [simBalance, setSimBalance] = useState<number>(10000);
  const [defaultLot, setDefaultLot] = useState<number>(0.1);
  const [positions, setPositions] = useState<SimPosition[]>([]);
  const [history, setHistory] = useState<SimHistoryTrade[]>([]);

  // Share & Toast UI
  const [isSharing, setIsSharing] = useState(false);
  const [toast, setToast] = useState<{ text: string; kind: 'success' | 'alert' | 'info' } | null>(null);

  const showToast = useCallback((text: string, kind: 'success' | 'alert' | 'info' = 'success') => {
    setToast({ text, kind });
    setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3200);
  }, []);

  // Hydrate persisted state from localStorage + optimize mobile default panel state
  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setShowWatchlist(false);
    }
    try {
      const savedTheme = localStorage.getItem(STORAGE_KEYS.THEME);
      if (savedTheme === 'light' || savedTheme === 'dark') setTheme(savedTheme);

      const savedWatchlist = localStorage.getItem(STORAGE_KEYS.WATCHLIST);
      if (savedWatchlist) {
        const parsed = JSON.parse(savedWatchlist);
        if (Array.isArray(parsed) && parsed.length > 0) setWatchlist(parsed);
      }

      const savedDrawings = localStorage.getItem(STORAGE_KEYS.DRAWINGS);
      if (savedDrawings) setDrawingsBySymbol(JSON.parse(savedDrawings));

      const savedAlerts = localStorage.getItem(STORAGE_KEYS.ALERTS);
      if (savedAlerts) setAlerts(JSON.parse(savedAlerts));

      const savedSim = localStorage.getItem(STORAGE_KEYS.SIM_STATE);
      if (savedSim) {
        const sim: StoredSimState = JSON.parse(savedSim);
        if (Number.isFinite(sim.balance)) setSimBalance(sim.balance);
        if (Number.isFinite(sim.defaultLot)) setDefaultLot(sim.defaultLot);
        if (Array.isArray(sim.positions)) setPositions(sim.positions);
        if (Array.isArray(sim.history)) setHistory(sim.history);
      }
    } catch {
      // ignore corrupted storage
    }
  }, []);

  // Persist states
  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEYS.THEME, theme); } catch { /* ignore */ }
  }, [theme]);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEYS.WATCHLIST, JSON.stringify(watchlist)); } catch { /* ignore */ }
  }, [watchlist]);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEYS.DRAWINGS, JSON.stringify(drawingsBySymbol)); } catch { /* ignore */ }
  }, [drawingsBySymbol]);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEYS.ALERTS, JSON.stringify(alerts)); } catch { /* ignore */ }
  }, [alerts]);

  useEffect(() => {
    try {
      const payload: StoredSimState = {
        balance: simBalance,
        defaultLot,
        positions,
        history,
      };
      localStorage.setItem(STORAGE_KEYS.SIM_STATE, JSON.stringify(payload));
    } catch { /* ignore */ }
  }, [simBalance, defaultLot, positions, history]);

  // Listen for browser fullscreen change
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleToggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && workspaceRef.current) {
        await workspaceRef.current.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // ignore unsupported fullscreen
    }
  };

  // Fetch primary chart candles
  const loadCandles = useCallback(async (sym: string, tf: ChartTimeframe) => {
    setIsLoadingCandles(true);
    setReplayActive(false);
    setReplayPlaying(false);
    setSelectedDrawingId(null);
    try {
      const res = await fetch(`/api/market/klines?symbol=${encodeURIComponent(sym)}&tf=${encodeURIComponent(tf)}`);
      if (res.ok) {
        const data = await res.json();
        setCandles(data.candles || []);
        setDataSource(data.source || 'simulated');
      }
    } catch (err) {
      console.error('Failed to fetch klines:', err);
    } finally {
      setIsLoadingCandles(false);
    }
  }, []);

  useEffect(() => {
    loadCandles(symbol, timeframe);
  }, [symbol, timeframe, loadCandles]);

  // Fetch extra charts when multi-layout (2, 3, or 4) is active
  const neededExtraSymbols = useMemo(
    () => (layoutMode > 1 ? extraSymbols.slice(0, layoutMode - 1) : []),
    [layoutMode, extraSymbols]
  );

  useEffect(() => {
    if (neededExtraSymbols.length === 0) return;
    let active = true;

    Promise.all(
      neededExtraSymbols.map(async (sym) => {
        try {
          const res = await fetch(
            `/api/market/klines?symbol=${encodeURIComponent(sym)}&tf=${encodeURIComponent(timeframe)}`
          );
          if (!res.ok) return null;
          const data = await res.json();
          return [sym, { candles: data.candles || [], source: data.source || 'simulated' }] as const;
        } catch {
          return null;
        }
      })
    ).then((results) => {
      if (!active) return;
      const next: Record<string, { candles: OHLCVCandle[]; source: 'live' | 'simulated' }> = {};
      results.forEach((r) => {
        if (r) next[r[0]] = r[1];
      });
      setExtraCandles((prev) => ({ ...prev, ...next }));
    });

    return () => {
      active = false;
    };
  }, [neededExtraSymbols, timeframe]);

  // Poll Watchlist live tickers every 10s
  useEffect(() => {
    let mounted = true;
    const fetchTickers = async () => {
      try {
        const res = await fetch('/api/market/ticker');
        if (res.ok && mounted) {
          const data = await res.json();
          setTickers(data.tickers || {});
        }
      } catch { /* ignore */ }
    };
    fetchTickers();
    const interval = setInterval(fetchTickers, 10000);
    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, []);

  // Visible candles (sliced when Bar Replay is active)
  const visibleCandles = useMemo(() => {
    if (!replayActive || candles.length === 0) return candles;
    const clamped = Math.max(10, Math.min(replayIndex, candles.length));
    return candles.slice(0, clamped);
  }, [candles, replayActive, replayIndex]);

  // Sync live ticker price into the latest candle when not in Replay mode
  const displayCandles = useMemo(() => {
    if (replayActive || visibleCandles.length === 0) return visibleCandles;
    const liveQuote = tickers[symbol];
    if (!liveQuote || !Number.isFinite(liveQuote.price) || liveQuote.price <= 0) {
      return visibleCandles;
    }
    const copy = [...visibleCandles];
    const last = copy[copy.length - 1];
    copy[copy.length - 1] = {
      ...last,
      close: liveQuote.price,
      high: Math.max(last.high, liveQuote.price),
      low: Math.min(last.low, liveQuote.price),
    };
    return copy;
  }, [visibleCandles, tickers, symbol, replayActive]);

  const activePrice =
    displayCandles.length > 0
      ? displayCandles[displayCandles.length - 1].close
      : tickers[symbol]?.price ?? getSymbolMeta(symbol).basePrice;

  // Bar Replay auto-play interval
  useEffect(() => {
    if (!replayActive || !replayPlaying) return;
    const ms = replaySpeed === 4 ? 220 : replaySpeed === 2 ? 450 : 900;
    const timer = setInterval(() => {
      setReplayIndex((prev) => {
        if (prev >= candles.length) {
          setReplayPlaying(false);
          return candles.length;
        }
        return prev + 1;
      });
    }, ms);
    return () => clearInterval(timer);
  }, [replayActive, replayPlaying, replaySpeed, candles.length]);

  // Evaluate Price Alerts, Pending Orders, and SL/TP triggers against activePrice
  useEffect(() => {
    if (!activePrice || activePrice <= 0) return;

    setAlerts((prev) => {
      let changed = false;
      const next = prev.map((al) => {
        if (al.symbol !== symbol || al.triggered) return al;
        const hit =
          (al.condition === 'ABOVE' && activePrice >= al.price) ||
          (al.condition === 'BELOW' && activePrice <= al.price);
        if (hit) {
          changed = true;
          const meta = getSymbolMeta(al.symbol);
          showToast(
            `🔔 Alert ${al.symbol} menyentuh ${formatMarketPrice(al.price, meta.decimals)}!`,
            'alert'
          );
          return { ...al, triggered: true };
        }
        return al;
      });
      return changed ? next : prev;
    });

    setPositions((prev) => {
      const symbolHasOpen = prev.some((p) => p.symbol === symbol);
      if (!symbolHasOpen) return prev;

      let changed = false;
      const remaining: SimPosition[] = [];
      const newlyClosed: SimHistoryTrade[] = [];

      prev.forEach((pos) => {
        if (pos.symbol !== symbol) {
          remaining.push(pos);
          return;
        }

        if (pos.orderType === 'PENDING') {
          const triggered =
            (pos.side === 'BUY' && activePrice <= pos.entryPrice) ||
            (pos.side === 'SELL' && activePrice >= pos.entryPrice);
          if (triggered) {
            changed = true;
            showToast(`Pending ${pos.side} ${pos.symbol} tereksekusi!`, 'info');
            remaining.push({ ...pos, orderType: 'MARKET', openedAt: new Date().toISOString() });
          } else {
            remaining.push(pos);
          }
          return;
        }

        let exitReason: 'SL' | 'TP' | null = null;
        let exitPrice = activePrice;

        if (pos.side === 'BUY') {
          if (pos.sl && activePrice <= pos.sl) {
            exitReason = 'SL';
            exitPrice = pos.sl;
          } else if (pos.tp && activePrice >= pos.tp) {
            exitReason = 'TP';
            exitPrice = pos.tp;
          }
        } else {
          if (pos.sl && activePrice >= pos.sl) {
            exitReason = 'SL';
            exitPrice = pos.sl;
          } else if (pos.tp && activePrice <= pos.tp) {
            exitReason = 'TP';
            exitPrice = pos.tp;
          }
        }

        if (exitReason) {
          changed = true;
          const pnl = calculateSimPnl(pos.symbol, pos.side, pos.entryPrice, exitPrice, pos.lotSize);
          const risk = pos.sl ? Math.abs(pos.entryPrice - pos.sl) : 0;
          const reward = Math.abs(exitPrice - pos.entryPrice);
          const rrRatio = risk > 0 ? Number((reward / risk).toFixed(1)) : 1.0;

          newlyClosed.push({
            id: `his_${Date.now()}_${pos.id}`,
            symbol: pos.symbol,
            side: pos.side,
            entryPrice: pos.entryPrice,
            exitPrice,
            lotSize: pos.lotSize,
            sl: pos.sl,
            tp: pos.tp,
            pnl,
            rrRatio,
            openedAt: pos.openedAt,
            closedAt: new Date().toISOString(),
          });

          showToast(
            `${exitReason} tercapai pada ${pos.symbol}: ${pnl >= 0 ? '+' : '-'}$${Math.abs(pnl).toFixed(2)}`,
            pnl >= 0 ? 'success' : 'alert'
          );
        } else {
          remaining.push(pos);
        }
      });

      if (newlyClosed.length > 0) {
        const deltaBalance = newlyClosed.reduce((s, t) => s + t.pnl, 0);
        setSimBalance((b) => Number((b + deltaBalance).toFixed(2)));
        setHistory((h) => [...newlyClosed, ...h]);
      }

      return changed ? remaining : prev;
    });
  }, [activePrice, symbol, showToast]);

  // ── Drawing Handlers ───────────────────────────────────────────────────────

  const currentDrawings = drawingsBySymbol[symbol] || [];
  const currentRedo = redoBySymbol[symbol] || [];

  const handleAddDrawing = useCallback(
    (drawing: ChartDrawing) => {
      setDrawingsBySymbol((prev) => ({
        ...prev,
        [symbol]: [...(prev[symbol] || []), drawing],
      }));
      setRedoBySymbol((prev) => ({ ...prev, [symbol]: [] }));
    },
    [symbol]
  );

  const handleUpdateDrawing = useCallback(
    (id: string, patch: Partial<ChartDrawing>) => {
      setDrawingsBySymbol((prev) => ({
        ...prev,
        [symbol]: (prev[symbol] || []).map((d) => (d.id === id ? { ...d, ...patch } : d)),
      }));
    },
    [symbol]
  );

  const handleDeleteDrawing = useCallback(
    (id: string) => {
      setDrawingsBySymbol((prev) => ({
        ...prev,
        [symbol]: (prev[symbol] || []).filter((d) => d.id !== id),
      }));
      setSelectedDrawingId((cur) => (cur === id ? null : cur));
    },
    [symbol]
  );

  const handleDuplicateDrawing = useCallback(
    (id: string) => {
      setDrawingsBySymbol((prev) => {
        const list = prev[symbol] || [];
        const src = list.find((d) => d.id === id);
        if (!src) return prev;
        const meta = getSymbolMeta(symbol);
        const offsetP = Math.max(meta.spread * 4, Math.abs(src.p1.price) * 0.002);
        const clone: ChartDrawing = {
          ...src,
          id: `drw_${Date.now()}`,
          locked: false,
          p1: { time: src.p1.time, price: Number((src.p1.price + offsetP).toFixed(meta.decimals)) },
          ...(src.p2 && {
            p2: { time: src.p2.time, price: Number((src.p2.price + offsetP).toFixed(meta.decimals)) },
          }),
          ...(src.p3 && {
            p3: { time: src.p3.time, price: Number((src.p3.price + offsetP).toFixed(meta.decimals)) },
          }),
          ...(typeof src.slPrice === 'number' && {
            slPrice: Number((src.slPrice + offsetP).toFixed(meta.decimals)),
          }),
          ...(src.points && {
            points: src.points.map((pt) => ({
              time: pt.time,
              price: Number((pt.price + offsetP).toFixed(meta.decimals)),
            })),
          }),
        };
        setSelectedDrawingId(clone.id);
        return { ...prev, [symbol]: [...list, clone] };
      });
      showToast('Layer berhasil diduplikasi.', 'info');
    },
    [symbol, showToast]
  );

  const handleReorderDrawing = useCallback(
    (id: string, direction: 'up' | 'down') => {
      setDrawingsBySymbol((prev) => {
        const list = [...(prev[symbol] || [])];
        const idx = list.findIndex((d) => d.id === id);
        if (idx === -1) return prev;
        // 'up' brings forward (higher array index in SVG); 'down' sends backward (lower array index)
        const targetIdx = direction === 'up' ? idx + 1 : idx - 1;
        if (targetIdx < 0 || targetIdx >= list.length) return prev;
        [list[idx], list[targetIdx]] = [list[targetIdx], list[idx]];
        return { ...prev, [symbol]: list };
      });
    },
    [symbol]
  );

  const handleUndo = useCallback(() => {
    setDrawingsBySymbol((prev) => {
      const list = prev[symbol] || [];
      if (list.length === 0) return prev;
      const popped = list[list.length - 1];
      setRedoBySymbol((rPrev) => ({
        ...rPrev,
        [symbol]: [...(rPrev[symbol] || []), popped],
      }));
      return { ...prev, [symbol]: list.slice(0, -1) };
    });
    setSelectedDrawingId(null);
  }, [symbol]);

  const handleRedo = useCallback(() => {
    setRedoBySymbol((rPrev) => {
      const rList = rPrev[symbol] || [];
      if (rList.length === 0) return rPrev;
      const restored = rList[rList.length - 1];
      setDrawingsBySymbol((prev) => ({
        ...prev,
        [symbol]: [...(prev[symbol] || []), restored],
      }));
      return { ...rPrev, [symbol]: rList.slice(0, -1) };
    });
  }, [symbol]);

  const handleClearDrawings = () => {
    setDrawingsBySymbol((prev) => ({ ...prev, [symbol]: [] }));
    setRedoBySymbol((prev) => ({ ...prev, [symbol]: [] }));
    setSelectedDrawingId(null);
    showToast(`Semua gambar pada ${symbol} dihapus.`, 'info');
  };

  // Keyboard shortcuts: Esc, Ctrl+Z, Ctrl+Y, Delete/Backspace
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }

      if (e.key === 'Escape') {
        setActiveTool('cursor');
        setSelectedDrawingId(null);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedDrawingId && !lockDrawings) {
        e.preventDefault();
        handleDeleteDrawing(selectedDrawingId);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo, handleDeleteDrawing, selectedDrawingId, lockDrawings]);

  // ── Other Handlers ─────────────────────────────────────────────────────────

  const handleToggleIndicator = (ind: IndicatorKey) => {
    setActiveIndicators((prev) =>
      prev.includes(ind) ? prev.filter((x) => x !== ind) : [...prev, ind]
    );
  };

  const handleAddAlert = (price: number) => {
    const newAlert: PriceAlert = {
      id: `al_${Date.now()}`,
      symbol,
      price,
      condition: price >= activePrice ? 'ABOVE' : 'BELOW',
      triggered: false,
      createdAt: new Date().toISOString(),
    };
    setAlerts((prev) => [newAlert, ...prev]);
    const meta = getSymbolMeta(symbol);
    showToast(`Alert ${symbol} dipasang di ${formatMarketPrice(price, meta.decimals)}`, 'info');
  };

  const handleDeleteAlert = (id: string) => {
    setAlerts((prev) => prev.filter((a) => a.id !== id));
  };

  const handleToggleReplay = () => {
    if (replayActive) {
      setReplayActive(false);
      setReplayPlaying(false);
    } else {
      const startIdx = Math.max(20, Math.floor(candles.length * 0.65));
      setReplayIndex(startIdx);
      setReplayActive(true);
      setReplayPlaying(false);
      showToast('Mode Bar Replay aktif — klik Play atau Step untuk backtest.', 'info');
    }
  };

  const handleShareChart = async () => {
    if (!chartCaptureRef.current) return;
    setIsSharing(true);
    try {
      const html2canvas = (await import('html2canvas')).default;
      const canvas = await html2canvas(chartCaptureRef.current, {
        scale: 2,
        useCORS: true,
        backgroundColor: theme === 'dark' ? '#131722' : '#FAFBF9',
        logging: false,
      });
      const link = document.createElement('a');
      link.download = `krtrade-analisa-${symbol.replace('/', '-')}-${timeframe}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
      showToast('Snapshot analisa chart berhasil diunduh!', 'success');
    } catch (err) {
      console.error('Chart capture failed:', err);
      showToast('Gagal mengambil screenshot chart.', 'alert');
    } finally {
      setIsSharing(false);
    }
  };

  const handleExecuteOrder = (order: {
    side: 'BUY' | 'SELL';
    orderType: 'MARKET' | 'PENDING';
    entryPrice: number;
    lotSize: number;
    sl?: number;
    tp?: number;
  }) => {
    const newPos: SimPosition = {
      id: `pos_${Date.now()}`,
      symbol,
      side: order.side,
      orderType: order.orderType,
      entryPrice: order.entryPrice,
      lotSize: order.lotSize,
      sl: order.sl,
      tp: order.tp,
      openedAt: new Date().toISOString(),
    };
    setPositions((prev) => [newPos, ...prev]);
    const meta = getSymbolMeta(symbol);
    showToast(
      `${order.orderType === 'PENDING' ? 'Pending ' : ''}${order.side} ${symbol} (${order.lotSize} lot) @ ${formatMarketPrice(order.entryPrice, meta.decimals)}`,
      'success'
    );
  };

  const handleClosePosition = (id: string) => {
    const pos = positions.find((p) => p.id === id);
    if (!pos) return;
    const exitPrice =
      pos.symbol === symbol
        ? activePrice
        : tickers[pos.symbol]?.price ?? getSymbolMeta(pos.symbol).basePrice;

    const pnl = calculateSimPnl(pos.symbol, pos.side, pos.entryPrice, exitPrice, pos.lotSize);
    const risk = pos.sl ? Math.abs(pos.entryPrice - pos.sl) : 0;
    const reward = Math.abs(exitPrice - pos.entryPrice);
    const rrRatio = risk > 0 ? Number((reward / risk).toFixed(1)) : 1.0;

    const closedTrade: SimHistoryTrade = {
      id: `his_${Date.now()}`,
      symbol: pos.symbol,
      side: pos.side,
      entryPrice: pos.entryPrice,
      exitPrice,
      lotSize: pos.lotSize,
      sl: pos.sl,
      tp: pos.tp,
      pnl,
      rrRatio,
      openedAt: pos.openedAt,
      closedAt: new Date().toISOString(),
    };

    setPositions((prev) => prev.filter((p) => p.id !== id));
    setHistory((prev) => [closedTrade, ...prev]);
    setSimBalance((b) => Number((b + pnl).toFixed(2)));
    showToast(
      `Posisi ${pos.symbol} ditutup (${pnl >= 0 ? '+' : '-'}$${Math.abs(pnl).toFixed(2)})`,
      pnl >= 0 ? 'success' : 'alert'
    );
  };

  const handleCancelPending = (id: string) => {
    setPositions((prev) => prev.filter((p) => p.id !== id));
    showToast('Pending order dibatalkan.', 'info');
  };

  const handleExportTradeToJournal = async (trade: SimHistoryTrade) => {
    const payload = {
      pair: trade.symbol,
      type: trade.side,
      entryPrice: trade.entryPrice,
      exitPrice: trade.exitPrice,
      stopLoss: trade.sl,
      takeProfit: trade.tp,
      lotSize: trade.lotSize,
      pnl: trade.pnl,
      rrRatio: trade.rrRatio,
      strategy: 'Chart Simulation',
      notes: `Diekspor dari KRTrade Chart Simulator (${timeframe.toUpperCase()})`,
      date: trade.closedAt,
    };

    if (user && !isGuest) {
      try {
        const res = await fetch('/api/trades', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (res.ok) {
          setHistory((prev) =>
            prev.map((h) => (h.id === trade.id ? { ...h, exportedToJournal: true } : h))
          );
          showToast(`${trade.symbol} tersimpan ke Jurnal Trading cloud!`, 'success');
          return;
        }
      } catch {
        // fallback to localStorage
      }
    }

    const existing = getStoredTrades();
    const localTrade: TradeLog = {
      id: `trd_${Date.now()}`,
      pair: trade.symbol,
      type: trade.side,
      entryPrice: trade.entryPrice,
      exitPrice: trade.exitPrice,
      lotSize: trade.lotSize,
      pnl: trade.pnl,
      rrRatio: trade.rrRatio,
      strategy: 'Chart Simulation',
      notes: payload.notes,
      date: trade.closedAt,
    };
    setStoredTrades([localTrade, ...existing]);
    setHistory((prev) =>
      prev.map((h) => (h.id === trade.id ? { ...h, exportedToJournal: true } : h))
    );
    showToast(`${trade.symbol} tersimpan ke Jurnal lokal!`, 'success');
  };

  const handleResetSimulation = () => {
    setSimBalance(10000);
    setDefaultLot(0.1);
    setPositions([]);
    setHistory([]);
    showToast('Akun Trading Simulasi di-reset ke $10,000.', 'info');
  };

  const gridClass =
    layoutMode === 1
      ? 'grid-cols-1'
      : layoutMode === 2
      ? 'grid-cols-1 xl:grid-cols-2'
      : layoutMode === 3
      ? 'grid-cols-1 xl:grid-cols-2'
      : 'grid-cols-1 xl:grid-cols-2';

  const isDark = theme === 'dark';

  return (
    <div
      ref={workspaceRef}
      className={`w-full ${
        isFullscreen ? 'h-screen rounded-none' : 'flex-1 min-h-0 h-full rounded-2xl'
      } border shadow-sm overflow-hidden flex flex-col font-poppins relative ${
        isDark ? 'bg-[#131722] border-[#2A2E39]' : 'bg-white border-[#E4E9E6]'
      }`}
    >
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed top-20 right-5 z-[200] px-4 py-2.5 rounded-2xl shadow-xl border text-xs font-extrabold flex items-center space-x-2 animate-fade-in ${
            toast.kind === 'success'
              ? 'bg-[#E6F7F0] border-[#05C46B]/40 text-[#047857]'
              : toast.kind === 'alert'
              ? 'bg-amber-50 border-amber-300 text-amber-800'
              : 'bg-white border-[#E4E9E6] text-[#1E2923]'
          }`}
        >
          {toast.kind === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-[#05C46B] shrink-0" />
          ) : toast.kind === 'alert' ? (
            <Bell className="w-4 h-4 text-amber-500 shrink-0" />
          ) : (
            <Info className="w-4 h-4 text-[#4E7D36] shrink-0" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      {/* ── Top Chart Toolbar ──────────────────────────────────────────── */}
      <ChartTopBar
        symbol={symbol}
        onSelectSymbol={setSymbol}
        timeframe={timeframe}
        onSelectTimeframe={setTimeframe}
        chartType={chartType}
        onSelectChartType={setChartType}
        layoutMode={layoutMode}
        onSelectLayoutMode={setLayoutMode}
        activeIndicators={activeIndicators}
        onToggleIndicator={handleToggleIndicator}
        alerts={alerts}
        currentPrice={activePrice}
        onAddAlert={handleAddAlert}
        onDeleteAlert={handleDeleteAlert}
        replayActive={replayActive}
        replayPlaying={replayPlaying}
        replaySpeed={replaySpeed}
        onToggleReplay={handleToggleReplay}
        onToggleReplayPlay={() => setReplayPlaying((p) => !p)}
        onReplayStep={() => setReplayIndex((i) => Math.min(candles.length, i + 1))}
        onChangeReplaySpeed={() => setReplaySpeed((s) => (s === 1 ? 2 : s === 2 ? 4 : 1))}
        onShareChart={handleShareChart}
        isSharing={isSharing}
        showWatchlist={showWatchlist}
        onToggleWatchlist={() => setShowWatchlist((w) => !w)}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
        isFullscreen={isFullscreen}
        onToggleFullscreen={handleToggleFullscreen}
      />

      {/* ── Main Body: Left Tools + Center Chart(s) + Right Watchlist/Order */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
        {/* Left + Center + Bottom Column */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
          <div className="flex-1 flex min-h-0 overflow-hidden">
            {/* Left Vertical Drawing Toolbar */}
            <DrawingToolbar
              activeTool={activeTool}
              onSelectTool={(t) => {
                setActiveTool(t);
                if (t !== 'cursor') setSelectedDrawingId(null);
              }}
              magnetMode={magnetMode}
              onToggleMagnet={() => {
                setMagnetMode((m) => {
                  const next = !m;
                  showToast(next ? 'Magnet Mode aktif (Snap OHLC)' : 'Magnet Mode dimatikan', 'info');
                  return next;
                });
              }}
              lockDrawings={lockDrawings}
              onToggleLockDrawings={() => {
                setLockDrawings((l) => !l);
                setSelectedDrawingId(null);
              }}
              showDrawings={showDrawings}
              onToggleShowDrawings={() => setShowDrawings((s) => !s)}
              showLayersPanel={showLayersPanel}
              onToggleLayersPanel={() => setShowLayersPanel((p) => !p)}
              canUndo={currentDrawings.length > 0}
              canRedo={currentRedo.length > 0}
              onUndo={handleUndo}
              onRedo={handleRedo}
              onClearAll={handleClearDrawings}
              drawingsCount={currentDrawings.length}
              theme={theme}
            />

            {/* Object Tree / Layer Manager Panel */}
            {showLayersPanel && (
              <LayerManagerPanel
                symbol={symbol}
                drawings={currentDrawings}
                selectedId={selectedDrawingId}
                onSelect={(id) => {
                  setSelectedDrawingId(id);
                  if (id) setActiveTool('cursor');
                }}
                onUpdate={handleUpdateDrawing}
                onDuplicate={handleDuplicateDrawing}
                onDelete={handleDeleteDrawing}
                onReorder={handleReorderDrawing}
                onClearAll={handleClearDrawings}
                onClose={() => setShowLayersPanel(false)}
                theme={theme}
              />
            )}

            {/* Chart Canvas Container (1, 2, 3, or 4 Chart Split Layout) */}
            <div
              ref={chartCaptureRef}
              className={`flex-1 min-w-0 min-h-0 grid ${gridClass} gap-px ${
                isDark ? 'bg-[#2A2E39]' : 'bg-[#E4E9E6]'
              }`}
            >
              {/* Main Chart #1 */}
              <div
                className={`relative min-h-0 flex flex-col ${
                  layoutMode === 3 ? 'xl:row-span-2' : ''
                }`}
              >
                <ProChartCanvas
                  symbol={symbol}
                  timeframe={timeframe}
                  candles={displayCandles}
                  chartType={chartType}
                  theme={theme}
                  activeIndicators={activeIndicators}
                  onRemoveIndicator={handleToggleIndicator}
                  activeTool={activeTool}
                  magnetMode={magnetMode}
                  lockDrawings={lockDrawings}
                  drawings={currentDrawings}
                  showDrawings={showDrawings}
                  selectedDrawingId={selectedDrawingId}
                  onSelectDrawing={setSelectedDrawingId}
                  onAddDrawing={handleAddDrawing}
                  onUpdateDrawing={handleUpdateDrawing}
                  onDuplicateDrawing={handleDuplicateDrawing}
                  onDeleteDrawing={handleDeleteDrawing}
                  onToolComplete={() => setActiveTool('cursor')}
                  positions={positions}
                  alerts={alerts}
                  isLoading={isLoadingCandles}
                  source={dataSource}
                  replayActive={replayActive}
                  compact={layoutMode > 1}
                />
              </div>

              {/* Extra Charts (#2, #3, #4) */}
              {neededExtraSymbols.map((extraSym, idx) => {
                const extraData = extraCandles[extraSym];
                return (
                  <div key={`slot_${idx}`} className="relative min-h-[200px] flex flex-col">
                    <div className="absolute top-2 right-3 z-20 flex items-center space-x-1">
                      {(['XAU/USD', 'ETH/USDT', 'EUR/USD', 'SOL/USDT'] as const).map((choice) => (
                        <button
                          key={choice}
                          type="button"
                          onClick={() =>
                            setExtraSymbols((prev) =>
                              prev.map((item, i) => (i === idx ? choice : item))
                            )
                          }
                          className={`px-1.5 py-0.5 rounded-md text-[9px] font-extrabold border transition-colors ${
                            extraSym === choice
                              ? 'bg-[#4E7D36] text-white border-[#4E7D36]'
                              : isDark
                              ? 'bg-[#1E222D]/90 text-slate-300 border-[#2A2E39]'
                              : 'bg-white/90 text-[#6B7C72] border-[#E4E9E6]'
                          }`}
                        >
                          {choice.split('/')[0]}
                        </button>
                      ))}
                    </div>
                    <ProChartCanvas
                      symbol={extraSym}
                      timeframe={timeframe}
                      candles={extraData?.candles || []}
                      chartType={chartType}
                      theme={theme}
                      activeIndicators={activeIndicators.filter(
                        (k) => k !== 'rsi' && k !== 'macd' && k !== 'stoch' && k !== 'atr'
                      )}
                      activeTool="cursor"
                      drawings={drawingsBySymbol[extraSym] || []}
                      showDrawings={showDrawings}
                      onAddDrawing={() => {}}
                      onToolComplete={() => {}}
                      positions={positions}
                      alerts={alerts}
                      source={extraData?.source || 'live'}
                      compact
                    />
                  </div>
                );
              })}
            </div>
          </div>

          {/* ── Bottom Trading Drawer ──────────────────────────────────── */}
          <TradingBottomPanel
            positions={positions}
            history={history}
            tickers={tickers}
            activeSymbol={symbol}
            activePrice={activePrice}
            simBalance={simBalance}
            defaultLot={defaultLot}
            onUpdateSimSettings={(b, l) => {
              setSimBalance(b);
              setDefaultLot(l);
              showToast('Pengaturan simulasi disimpan.', 'success');
            }}
            onResetSimulation={handleResetSimulation}
            onClosePosition={handleClosePosition}
            onCancelPending={handleCancelPending}
            onExportTradeToJournal={handleExportTradeToJournal}
            theme={theme}
          />
        </div>

        {/* ── Right Sidebar: Watchlist & Trading Simulasi ─────────────── */}
        {showWatchlist && (
          <WatchlistAndOrderPanel
            watchlist={watchlist}
            onAddSymbolToWatchlist={(sym) => {
              if (!watchlist.includes(sym)) setWatchlist((prev) => [...prev, sym]);
            }}
            onRemoveSymbolFromWatchlist={(sym) => {
              setWatchlist((prev) => prev.filter((s) => s !== sym));
            }}
            selectedSymbol={symbol}
            onSelectSymbol={setSymbol}
            tickers={tickers}
            currentPrice={activePrice}
            defaultLot={defaultLot}
            onExecuteOrder={handleExecuteOrder}
            onClosePanel={() => setShowWatchlist(false)}
            theme={theme}
          />
        )}
      </div>
    </div>
  );
}
