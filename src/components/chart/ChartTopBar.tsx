'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
  ChevronDown,
  CandlestickChart,
  BarChart3,
  LineChart,
  AreaChart,
  Flame,
  Activity,
  Bell,
  History,
  Share2,
  PanelRight,
  Search,
  Play,
  Pause,
  SkipForward,
  RotateCcw,
  X,
  Plus,
  Trash2,
  Loader2,
  Sun,
  Moon,
  Maximize,
  Minimize,
} from 'lucide-react';
import {
  MARKET_SYMBOLS,
  TIMEFRAME_OPTIONS,
  ChartTimeframe,
  formatMarketPrice,
  getSymbolMeta,
} from '@/lib/chart/symbols';
import { ChartTheme, ChartType, IndicatorKey, LayoutMode, PriceAlert } from './types';

interface ChartTopBarProps {
  symbol: string;
  onSelectSymbol: (sym: string) => void;
  timeframe: ChartTimeframe;
  onSelectTimeframe: (tf: ChartTimeframe) => void;
  chartType: ChartType;
  onSelectChartType: (t: ChartType) => void;
  layoutMode: LayoutMode;
  onSelectLayoutMode: (m: LayoutMode) => void;
  activeIndicators: IndicatorKey[];
  onToggleIndicator: (ind: IndicatorKey) => void;
  alerts: PriceAlert[];
  currentPrice: number;
  onAddAlert: (price: number) => void;
  onDeleteAlert: (id: string) => void;
  replayActive: boolean;
  replayPlaying: boolean;
  replaySpeed: number;
  onToggleReplay: () => void;
  onToggleReplayPlay: () => void;
  onReplayStep: () => void;
  onChangeReplaySpeed: () => void;
  onShareChart: () => void;
  isSharing: boolean;
  showWatchlist: boolean;
  onToggleWatchlist: () => void;
  theme: ChartTheme;
  onToggleTheme: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
}

const CHART_TYPES: { id: ChartType; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'candlestick', label: 'Candlestick', icon: CandlestickChart },
  { id: 'heikin_ashi', label: 'Heikin Ashi', icon: Flame },
  { id: 'bar', label: 'OHLC Bar', icon: BarChart3 },
  { id: 'line', label: 'Line', icon: LineChart },
  { id: 'area', label: 'Area', icon: AreaChart },
];

const INDICATOR_GROUPS: {
  group: string;
  items: { id: IndicatorKey; label: string; color: string; desc: string }[];
}[] = [
  {
    group: 'Overlay (Chart Utama)',
    items: [
      { id: 'ema9', label: 'EMA 9', color: '#06B6D4', desc: 'Moving Average ultra cepat (scalping)' },
      { id: 'ema20', label: 'EMA 20', color: '#2563EB', desc: 'Trend pendek & pullback dinamis' },
      { id: 'ema50', label: 'EMA 50', color: '#D97706', desc: 'Trend menengah institusional' },
      { id: 'ema200', label: 'EMA 200', color: '#7C3AED', desc: 'Garis tren jangka panjang' },
      { id: 'sma20', label: 'SMA 20', color: '#0D9488', desc: 'Simple Moving Average 20 bar' },
      { id: 'sma50', label: 'SMA 50', color: '#EC4899', desc: 'Simple Moving Average 50 bar' },
      { id: 'bb', label: 'Bollinger Bands (20, 2)', color: '#64748B', desc: 'Pita volatilitas Upper / Mid / Lower' },
      { id: 'vwap', label: 'VWAP', color: '#F59E0B', desc: 'Volume Weighted Average Price' },
      { id: 'supertrend', label: 'SuperTrend (10, 3)', color: '#05C46B', desc: 'Sinyal tren naik/turun dinamis' },
      { id: 'ichimoku', label: 'Ichimoku Cloud', color: '#3B82F6', desc: 'Tenkan, Kijun, Senkou Span A & B' },
      { id: 'volume', label: 'Volume', color: '#568B3A', desc: 'Histogram volume per candle' },
    ],
  },
  {
    group: 'Osilator (Panel Bawah)',
    items: [
      { id: 'rsi', label: 'RSI (14)', color: '#8B5CF6', desc: 'Overbought (70) & Oversold (30)' },
      { id: 'macd', label: 'MACD (12, 26, 9)', color: '#2563EB', desc: 'Momentum garis MACD, Signal & Histogram' },
      { id: 'stoch', label: 'Stochastic (14, 3, 3)', color: '#0EA5E9', desc: 'Osilator %K & %D (80 / 20)' },
      { id: 'atr', label: 'ATR (14)', color: '#14B8A6', desc: 'Average True Range (pengukur volatilitas)' },
    ],
  },
];

export default function ChartTopBar({
  symbol,
  onSelectSymbol,
  timeframe,
  onSelectTimeframe,
  chartType,
  onSelectChartType,
  layoutMode,
  onSelectLayoutMode,
  activeIndicators,
  onToggleIndicator,
  alerts,
  currentPrice,
  onAddAlert,
  onDeleteAlert,
  replayActive,
  replayPlaying,
  replaySpeed,
  onToggleReplay,
  onToggleReplayPlay,
  onReplayStep,
  onChangeReplaySpeed,
  onShareChart,
  isSharing,
  showWatchlist,
  onToggleWatchlist,
  theme,
  onToggleTheme,
  isFullscreen,
  onToggleFullscreen,
}: ChartTopBarProps) {
  const [openMenu, setOpenMenu] = useState<'symbol' | 'chartType' | 'indicator' | 'alert' | null>(null);
  const [symbolSearch, setSymbolSearch] = useState('');
  const [indSearch, setIndSearch] = useState('');
  const [alertPriceInput, setAlertPriceInput] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  const isDark = theme === 'dark';
  const meta = getSymbolMeta(symbol);
  const symbolAlerts = alerts.filter((a) => a.symbol === symbol);
  const ActiveChartIcon = CHART_TYPES.find((c) => c.id === chartType)?.icon ?? CandlestickChart;

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const filteredSymbols = MARKET_SYMBOLS.filter(
    (m) =>
      m.symbol.toLowerCase().includes(symbolSearch.toLowerCase()) ||
      m.name.toLowerCase().includes(symbolSearch.toLowerCase())
  );

  const handleCreateAlert = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(alertPriceInput);
    if (Number.isFinite(val) && val > 0) {
      onAddAlert(val);
      setAlertPriceInput('');
    }
  };

  return (
    <div
      ref={containerRef}
      className={`w-full border-b px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs select-none z-30 ${
        isDark ? 'bg-[#131722] border-[#2A2E39] text-slate-200' : 'bg-white border-[#E4E9E6] text-[#1E2923]'
      }`}
    >
      {/* Left Group: Symbol + Timeframes + Chart Type */}
      <div className="flex flex-wrap items-center gap-1.5">
        {/* Symbol Picker */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === 'symbol' ? null : 'symbol')}
            className={`flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg border border-transparent font-extrabold transition-colors ${
              isDark
                ? 'hover:bg-[#1E222D] hover:border-[#2A2E39] text-white'
                : 'hover:bg-[#F8FAF9] hover:border-[#E4E9E6] text-[#1E2923]'
            }`}
          >
            <span className="font-montserrat text-xs">{symbol}</span>
            <ChevronDown className="w-3.5 h-3.5 opacity-60" />
          </button>

          {openMenu === 'symbol' && (
            <div
              className={`absolute left-0 top-full mt-1.5 w-64 border rounded-2xl shadow-2xl p-2 z-50 ${
                isDark ? 'bg-[#1E222D] border-[#2A2E39]' : 'bg-white border-[#E4E9E6]'
              }`}
            >
              <div className="relative mb-2">
                <Search className="w-3.5 h-3.5 opacity-50 absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  autoFocus
                  value={symbolSearch}
                  onChange={(e) => setSymbolSearch(e.target.value)}
                  placeholder="Cari simbol (BTC, XAU, EUR)..."
                  className={`w-full pl-8 pr-2.5 py-1.5 rounded-xl border text-xs font-semibold outline-none focus:border-[#05C46B] ${
                    isDark
                      ? 'bg-[#131722] border-[#2A2E39] text-white'
                      : 'bg-[#F8FAF9] border-[#E4E9E6] text-[#1E2923]'
                  }`}
                />
              </div>
              <div className="max-h-64 overflow-y-auto space-y-0.5">
                {filteredSymbols.map((m) => (
                  <button
                    key={m.symbol}
                    type="button"
                    onClick={() => {
                      onSelectSymbol(m.symbol);
                      setOpenMenu(null);
                      setSymbolSearch('');
                    }}
                    className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-left transition-colors ${
                      m.symbol === symbol
                        ? 'bg-[#05C46B]/15 text-[#05C46B]'
                        : isDark
                        ? 'hover:bg-[#2A2E39] text-slate-200'
                        : 'hover:bg-[#F8FAF9] text-[#1E2923]'
                    }`}
                  >
                    <div>
                      <p className="text-xs font-extrabold">{m.symbol}</p>
                      <p className="text-[10px] opacity-60">{m.name}</p>
                    </div>
                    <span
                      className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                        isDark ? 'bg-[#131722] text-slate-400' : 'bg-slate-100 text-[#6B7C72]'
                      }`}
                    >
                      {m.category}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className={`h-5 w-px ${isDark ? 'bg-[#2A2E39]' : 'bg-[#E4E9E6]'}`} />

        {/* Timeframe Switcher */}
        <div className="flex items-center space-x-0.5">
          {TIMEFRAME_OPTIONS.map((tf) => (
            <button
              key={tf.value}
              type="button"
              onClick={() => onSelectTimeframe(tf.value)}
              className={`px-2 py-1 rounded-lg text-[11px] font-bold transition-all ${
                timeframe === tf.value
                  ? isDark
                    ? 'bg-[#05C46B]/20 text-[#05C46B] font-extrabold'
                    : 'bg-[#E6F7F0] text-[#4E7D36] font-extrabold'
                  : isDark
                  ? 'text-slate-400 hover:bg-[#1E222D] hover:text-white'
                  : 'text-[#6B7C72] hover:bg-[#F8FAF9] hover:text-[#1E2923]'
              }`}
            >
              {tf.label}
            </button>
          ))}
        </div>

        <div className={`h-5 w-px hidden sm:block ${isDark ? 'bg-[#2A2E39]' : 'bg-[#E4E9E6]'}`} />

        {/* 5 Chart Types Dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === 'chartType' ? null : 'chartType')}
            title="Tipe Chart (Candlestick, Heikin Ashi, Bar, Line, Area)"
            className={`flex items-center space-x-1 px-2 py-1.5 rounded-lg border transition-colors ${
              isDark
                ? 'bg-[#1E222D] border-[#2A2E39] text-slate-200 hover:text-white'
                : 'bg-[#F8FAF9] border-[#E4E9E6] text-[#1E2923] hover:border-[#05C46B]/40'
            }`}
          >
            <ActiveChartIcon className="w-3.5 h-3.5 text-[#05C46B]" />
            <ChevronDown className="w-3 h-3 opacity-60" />
          </button>

          {openMenu === 'chartType' && (
            <div
              className={`absolute left-0 top-full mt-1.5 w-44 border rounded-2xl shadow-2xl p-1.5 z-50 ${
                isDark ? 'bg-[#1E222D] border-[#2A2E39]' : 'bg-white border-[#E4E9E6]'
              }`}
            >
              {CHART_TYPES.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    onSelectChartType(id);
                    setOpenMenu(null);
                  }}
                  className={`w-full flex items-center space-x-2 px-2.5 py-2 rounded-xl text-[11px] font-bold transition-colors ${
                    chartType === id
                      ? 'bg-[#05C46B]/15 text-[#05C46B]'
                      : isDark
                      ? 'text-slate-200 hover:bg-[#2A2E39]'
                      : 'text-[#1E2923] hover:bg-[#F8FAF9]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Middle & Right Group: Layout 1-4, Indicators, Alert, Replay, Share, Theme, Fullscreen, Watchlist */}
      <div className="flex flex-wrap items-center gap-1.5">
        {/* Multi-chart Layout Switcher (1 / 2 / 3 / 4 — exact layout selector) */}
        <div
          className={`hidden lg:flex items-center p-0.5 rounded-lg border ${
            isDark ? 'bg-[#1E222D] border-[#2A2E39]' : 'bg-[#F8FAF9] border-[#E4E9E6]'
          }`}
        >
          {([1, 2, 3, 4] as LayoutMode[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => onSelectLayoutMode(m)}
              title={`${m} Chart Layout`}
              className={`w-6 h-6 rounded-md text-[11px] font-extrabold transition-all ${
                layoutMode === m
                  ? isDark
                    ? 'bg-[#05C46B]/20 text-[#05C46B] border border-[#05C46B]/40'
                    : 'bg-white text-[#4E7D36] border border-[#05C46B]/40 shadow-xs'
                  : isDark
                  ? 'text-slate-400 hover:text-white'
                  : 'text-[#6B7C72] hover:text-[#1E2923]'
              }`}
            >
              {m}
            </button>
          ))}
        </div>

        {/* Categorized Indicators Popover (Overlay + Oscillators) */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === 'indicator' ? null : 'indicator')}
            className={`flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors ${
              activeIndicators.length > 0
                ? isDark
                  ? 'bg-[#05C46B]/20 text-[#05C46B]'
                  : 'bg-[#E6F7F0] text-[#4E7D36]'
                : isDark
                ? 'text-slate-200 hover:bg-[#1E222D]'
                : 'text-[#1E2923] hover:bg-[#F8FAF9]'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>Indikator</span>
            {activeIndicators.length > 0 && (
              <span className="px-1.5 rounded-full bg-[#4E7D36] text-white text-[9px] font-extrabold">
                {activeIndicators.length}
              </span>
            )}
          </button>

          {openMenu === 'indicator' && (
            <div
              className={`absolute right-0 top-full mt-1.5 w-80 border rounded-2xl shadow-2xl p-3 z-50 ${
                isDark ? 'bg-[#1E222D] border-[#2A2E39]' : 'bg-white border-[#E4E9E6]'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-extrabold">Indikator &amp; Osilator (15)</span>
                <button type="button" onClick={() => setOpenMenu(null)} className="opacity-60 hover:opacity-100">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="relative mb-2.5">
                <Search className="w-3.5 h-3.5 opacity-50 absolute left-2.5 top-2" />
                <input
                  type="text"
                  value={indSearch}
                  onChange={(e) => setIndSearch(e.target.value)}
                  placeholder="Cari EMA, RSI, MACD, SuperTrend..."
                  className={`w-full pl-8 pr-2.5 py-1.5 rounded-xl border text-[11px] font-semibold outline-none focus:border-[#05C46B] ${
                    isDark
                      ? 'bg-[#131722] border-[#2A2E39] text-white'
                      : 'bg-[#F8FAF9] border-[#E4E9E6] text-[#1E2923]'
                  }`}
                />
              </div>
              <div className="max-h-80 overflow-y-auto space-y-3 pr-0.5">
                {INDICATOR_GROUPS.map((grp) => {
                  const matches = grp.items.filter(
                    (it) =>
                      it.label.toLowerCase().includes(indSearch.toLowerCase()) ||
                      it.desc.toLowerCase().includes(indSearch.toLowerCase())
                  );
                  if (matches.length === 0) return null;
                  return (
                    <div key={grp.group}>
                      <p className="text-[9px] font-extrabold uppercase tracking-wider opacity-60 mb-1.5 px-1">
                        {grp.group}
                      </p>
                      <div className="space-y-1">
                        {matches.map((ind) => {
                          const enabled = activeIndicators.includes(ind.id);
                          return (
                            <button
                              key={ind.id}
                              type="button"
                              onClick={() => onToggleIndicator(ind.id)}
                              className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-left border transition-all ${
                                enabled
                                  ? 'bg-[#05C46B]/15 border-[#05C46B]/40'
                                  : isDark
                                  ? 'bg-[#131722] border-transparent hover:border-[#2A2E39]'
                                  : 'bg-[#F8FAF9] border-transparent hover:border-[#E4E9E6]'
                              }`}
                            >
                              <div className="flex items-center space-x-2 min-w-0 pr-2">
                                <span
                                  className="w-2.5 h-2.5 rounded-full shrink-0"
                                  style={{ backgroundColor: ind.color }}
                                />
                                <div className="min-w-0">
                                  <p className="text-[11px] font-extrabold truncate">{ind.label}</p>
                                  <p className="text-[9px] opacity-65 truncate">{ind.desc}</p>
                                </div>
                              </div>
                              <span
                                className={`text-[10px] font-extrabold shrink-0 ${
                                  enabled ? 'text-[#05C46B]' : 'opacity-50'
                                }`}
                              >
                                {enabled ? 'ON' : 'OFF'}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Alert Popover */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              if (openMenu !== 'alert') {
                setAlertPriceInput(currentPrice ? currentPrice.toFixed(meta.decimals) : '');
              }
              setOpenMenu(openMenu === 'alert' ? null : 'alert');
            }}
            className={`flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors ${
              symbolAlerts.length > 0
                ? 'bg-amber-500/15 text-amber-600'
                : isDark
                ? 'text-slate-200 hover:bg-[#1E222D]'
                : 'text-[#1E2923] hover:bg-[#F8FAF9]'
            }`}
          >
            <Bell className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Alert</span>
            {symbolAlerts.length > 0 && (
              <span className="px-1.5 rounded-full bg-amber-500 text-white text-[9px] font-extrabold">
                {symbolAlerts.length}
              </span>
            )}
          </button>

          {openMenu === 'alert' && (
            <div
              className={`absolute right-0 top-full mt-1.5 w-64 border rounded-2xl shadow-2xl p-3 z-50 space-y-3 ${
                isDark ? 'bg-[#1E222D] border-[#2A2E39]' : 'bg-white border-[#E4E9E6]'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold">Price Alert ({symbol})</span>
                <button type="button" onClick={() => setOpenMenu(null)} className="opacity-60">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <form onSubmit={handleCreateAlert} className="flex items-center gap-1.5">
                <input
                  type="number"
                  step="any"
                  required
                  value={alertPriceInput}
                  onChange={(e) => setAlertPriceInput(e.target.value)}
                  placeholder="Target harga..."
                  className={`flex-1 px-2.5 py-1.5 rounded-xl border text-xs font-bold outline-none focus:border-[#05C46B] ${
                    isDark
                      ? 'bg-[#131722] border-[#2A2E39] text-white'
                      : 'bg-[#F8FAF9] border-[#E4E9E6] text-[#1E2923]'
                  }`}
                />
                <button
                  type="submit"
                  className="px-2.5 py-1.5 rounded-xl bg-[#05C46B] hover:bg-[#04A75B] text-white font-extrabold text-xs flex items-center"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </form>
              <div className="space-y-1 max-h-40 overflow-y-auto">
                {symbolAlerts.length === 0 ? (
                  <p className="text-[10px] opacity-60 text-center py-2">
                    Belum ada alert aktif untuk {symbol}.
                  </p>
                ) : (
                  symbolAlerts.map((al) => (
                    <div
                      key={al.id}
                      className={`flex items-center justify-between px-2.5 py-1.5 rounded-xl border ${
                        isDark ? 'bg-[#131722] border-[#2A2E39]' : 'bg-[#F8FAF9] border-[#E4E9E6]'
                      }`}
                    >
                      <div>
                        <p className="text-[11px] font-extrabold">
                          {formatMarketPrice(al.price, meta.decimals)}
                        </p>
                        <p className="text-[9px] font-bold opacity-65">
                          {al.triggered
                            ? '✅ Terpicu'
                            : al.condition === 'ABOVE'
                            ? 'Jika naik ≥ target'
                            : 'Jika turun ≤ target'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteAlert(al.id)}
                        className="p-1 opacity-60 hover:text-red-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Bar Replay Controls */}
        {!replayActive ? (
          <button
            type="button"
            onClick={onToggleReplay}
            className={`flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors ${
              isDark ? 'text-slate-200 hover:bg-[#1E222D]' : 'text-[#1E2923] hover:bg-[#F8FAF9]'
            }`}
            title="Mode Bar Replay (Backtest)"
          >
            <History className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Replay</span>
          </button>
        ) : (
          <div className="flex items-center space-x-1 px-2 py-1 rounded-xl bg-amber-50 border border-amber-200">
            <button
              type="button"
              onClick={onToggleReplayPlay}
              title={replayPlaying ? 'Pause' : 'Play'}
              className="p-1 rounded-lg bg-amber-500 text-white hover:bg-amber-600"
            >
              {replayPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            </button>
            <button
              type="button"
              onClick={onReplayStep}
              title="Candle berikutnya (+1)"
              className="p-1 rounded-lg bg-white border border-amber-200 text-amber-700 hover:bg-amber-100"
            >
              <SkipForward className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={onChangeReplaySpeed}
              title="Ubah kecepatan"
              className="px-1.5 py-0.5 rounded-lg bg-white border border-amber-200 text-[10px] font-extrabold text-amber-800"
            >
              {replaySpeed}x
            </button>
            <button
              type="button"
              onClick={onToggleReplay}
              title="Keluar Replay"
              className="p-1 rounded-lg text-amber-700 hover:bg-amber-200/60"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          </div>
        )}

        {/* Share Analysis CTA */}
        <button
          type="button"
          onClick={onShareChart}
          disabled={isSharing}
          className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-[#4E7D36] hover:bg-[#3F682B] text-white font-bold text-[11px] shadow-xs transition-all disabled:opacity-60"
        >
          {isSharing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Share2 className="w-3.5 h-3.5" />}
          <span className="hidden md:inline">Bagikan analisa</span>
        </button>

        {/* Light / Dark Theme Toggle */}
        <button
          type="button"
          onClick={onToggleTheme}
          title={isDark ? 'Beralih ke Light Mode' : 'Beralih ke Dark Mode'}
          className={`p-1.5 rounded-lg border transition-colors ${
            isDark
              ? 'bg-[#1E222D] border-[#2A2E39] text-amber-400 hover:bg-[#2A2E39]'
              : 'bg-white border-[#E4E9E6] text-[#6B7C72] hover:text-[#1E2923]'
          }`}
        >
          {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>

        {/* Fullscreen Toggle */}
        <button
          type="button"
          onClick={onToggleFullscreen}
          title={isFullscreen ? 'Keluar Layar Penuh' : 'Mode Layar Penuh'}
          className={`hidden sm:flex p-1.5 rounded-lg border transition-colors ${
            isDark
              ? 'bg-[#1E222D] border-[#2A2E39] text-slate-300 hover:text-white'
              : 'bg-white border-[#E4E9E6] text-[#6B7C72] hover:text-[#1E2923]'
          }`}
        >
          {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
        </button>

        {/* Toggle Watchlist Panel */}
        <button
          type="button"
          onClick={onToggleWatchlist}
          title={showWatchlist ? 'Sembunyikan Watchlist' : 'Tampilkan Watchlist'}
          className={`p-1.5 rounded-lg border transition-colors ${
            showWatchlist
              ? isDark
                ? 'bg-[#05C46B]/20 border-[#05C46B]/40 text-[#05C46B]'
                : 'bg-[#E6F7F0] border-[#05C46B]/30 text-[#4E7D36]'
              : isDark
              ? 'bg-[#1E222D] border-[#2A2E39] text-slate-400 hover:text-white'
              : 'bg-white border-[#E4E9E6] text-[#6B7C72] hover:text-[#1E2923]'
          }`}
        >
          <PanelRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
