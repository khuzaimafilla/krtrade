'use client';

import React, { useState } from 'react';
import { Plus, X, Search } from 'lucide-react';
import {
  AssetCategory,
  MARKET_SYMBOLS,
  getSymbolMeta,
  formatMarketPrice,
} from '@/lib/chart/symbols';
import type { TickerQuote } from '@/app/api/market/ticker/route';
import { ChartTheme } from './types';

interface WatchlistAndOrderPanelProps {
  watchlist: string[];
  onAddSymbolToWatchlist: (sym: string) => void;
  onRemoveSymbolFromWatchlist: (sym: string) => void;
  selectedSymbol: string;
  onSelectSymbol: (sym: string) => void;
  tickers: Record<string, TickerQuote>;
  currentPrice: number;
  defaultLot: number;
  onExecuteOrder: (order: {
    side: 'BUY' | 'SELL';
    orderType: 'MARKET' | 'PENDING';
    entryPrice: number;
    lotSize: number;
    sl?: number;
    tp?: number;
  }) => void;
  onClosePanel: () => void;
  theme: ChartTheme;
}

const CATEGORIES: AssetCategory[] = ['KRIPTO', 'LOGAM', 'FOREX'];

export default function WatchlistAndOrderPanel({
  watchlist,
  onAddSymbolToWatchlist,
  onRemoveSymbolFromWatchlist,
  selectedSymbol,
  onSelectSymbol,
  tickers,
  currentPrice,
  defaultLot,
  onExecuteOrder,
  onClosePanel,
  theme,
}: WatchlistAndOrderPanelProps) {
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const [showOrderInputs, setShowOrderInputs] = useState(false);
  const [isPendingMode, setIsPendingMode] = useState(false);
  const [lotSize, setLotSize] = useState(defaultLot.toString());
  const [entryInput, setEntryInput] = useState('');
  const [slInput, setSlInput] = useState('');
  const [tpInput, setTpInput] = useState('');

  const isDark = theme === 'dark';
  const meta = getSymbolMeta(selectedSymbol);
  const activeTicker = tickers[selectedSymbol];
  const livePrice = currentPrice || activeTicker?.price || meta.basePrice;
  const changePct = activeTicker?.changePercent ?? 0;

  const bidPrice = Math.max(0, livePrice - meta.spread / 2);
  const askPrice = livePrice + meta.spread / 2;

  const availableToAdd = MARKET_SYMBOLS.filter(
    (m) =>
      !watchlist.includes(m.symbol) &&
      (m.symbol.toLowerCase().includes(searchQuery.toLowerCase()) ||
        m.name.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  const handleOrder = (side: 'BUY' | 'SELL') => {
    const parsedLot = Math.max(0.01, parseFloat(lotSize) || defaultLot);
    const execPrice =
      isPendingMode && parseFloat(entryInput) > 0
        ? parseFloat(entryInput)
        : side === 'BUY'
        ? askPrice
        : bidPrice;

    const sl = slInput ? parseFloat(slInput) : undefined;
    const tp = tpInput ? parseFloat(tpInput) : undefined;

    onExecuteOrder({
      side,
      orderType: isPendingMode ? 'PENDING' : 'MARKET',
      entryPrice: Number(execPrice.toFixed(meta.decimals)),
      lotSize: parsedLot,
      sl: sl && Number.isFinite(sl) ? sl : undefined,
      tp: tp && Number.isFinite(tp) ? tp : undefined,
    });

    if (isPendingMode) {
      setIsPendingMode(false);
      setEntryInput('');
    }
  };

  return (
    <aside
      className={`w-full lg:w-[276px] shrink-0 border-t lg:border-t-0 lg:border-l flex flex-col justify-between min-h-0 overflow-hidden select-none ${
        isDark
          ? 'bg-[#131722] border-[#2A2E39] text-slate-200'
          : 'bg-white border-[#E4E9E6] text-[#1E2923]'
      }`}
    >
      {/* ── Top: Watchlist ──────────────────────────────────────────────── */}
      <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
        <div
          className={`px-3 py-2 border-b flex items-center justify-between shrink-0 ${
            isDark ? 'border-[#2A2E39]' : 'border-[#E4E9E6]'
          }`}
        >
          <span className="text-xs font-extrabold font-montserrat">Watchlist</span>
          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={() => setIsAddOpen(!isAddOpen)}
              className="text-[11px] font-bold text-[#05C46B] hover:text-[#10B981] flex items-center space-x-0.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah</span>
            </button>
            <button
              type="button"
              onClick={onClosePanel}
              className={`p-0.5 transition-colors ${
                isDark ? 'text-slate-400 hover:text-white' : 'text-[#6B7C72] hover:text-[#1E2923]'
              }`}
              title="Tutup Panel"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Add Symbol Search Box */}
        {isAddOpen && (
          <div
            className={`p-2 border-b space-y-1.5 shrink-0 ${
              isDark ? 'bg-[#1E222D] border-[#2A2E39]' : 'bg-[#F8FAF9] border-[#E4E9E6]'
            }`}
          >
            <div className="relative">
              <Search className="w-3.5 h-3.5 opacity-50 absolute left-2.5 top-2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tambah aset ke watchlist..."
                className={`w-full pl-8 pr-2 py-1.5 rounded-lg border text-[11px] font-semibold outline-none focus:border-[#05C46B] ${
                  isDark
                    ? 'bg-[#131722] border-[#2A2E39] text-white'
                    : 'bg-white border-[#E4E9E6] text-[#1E2923]'
                }`}
              />
            </div>
            <div className="max-h-28 overflow-y-auto space-y-1">
              {availableToAdd.length === 0 ? (
                <p className="text-[10px] opacity-60 text-center py-1">Semua aset sudah ada di watchlist.</p>
              ) : (
                availableToAdd.map((m) => (
                  <button
                    key={m.symbol}
                    type="button"
                    onClick={() => {
                      onAddSymbolToWatchlist(m.symbol);
                      setSearchQuery('');
                    }}
                    className={`w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-left border transition-colors ${
                      isDark
                        ? 'bg-[#131722] border-[#2A2E39] hover:bg-[#05C46B]/15'
                        : 'bg-white border-[#E4E9E6] hover:bg-[#E6F7F0]'
                    }`}
                  >
                    <span className="text-[11px] font-extrabold">{m.symbol}</span>
                    <Plus className="w-3 h-3 text-[#05C46B]" />
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        {/* Table Header */}
        <div
          className={`grid grid-cols-12 px-3 py-1.5 text-[10px] font-bold border-b shrink-0 ${
            isDark
              ? 'text-slate-400 border-[#2A2E39]'
              : 'text-[#6B7C72] border-[#E4E9E6]/70'
          }`}
        >
          <span className="col-span-5">Simbol</span>
          <span className="col-span-4 text-right pr-1">Harga</span>
          <span className="col-span-3 text-right">Ubah</span>
        </div>

        {/* Categorized Watchlist Rows */}
        <div
          className={`flex-1 min-h-0 overflow-y-auto divide-y ${
            isDark ? 'divide-[#1E222D]' : 'divide-[#F1F4F2]'
          }`}
        >
          {CATEGORIES.map((category) => {
            const items = watchlist
              .map((s) => getSymbolMeta(s))
              .filter((m) => m.category === category);
            if (items.length === 0) return null;

            return (
              <div key={category} className="py-1">
                <p
                  className={`px-3 py-1 text-[9px] font-extrabold tracking-wider uppercase ${
                    isDark ? 'text-slate-500' : 'text-[#6B7C72]'
                  }`}
                >
                  {category}
                </p>
                {items.map((item) => {
                  const q = tickers[item.symbol];
                  const price = item.symbol === selectedSymbol ? livePrice : (q?.price ?? item.basePrice);
                  const chg = q?.changePercent ?? 0;
                  const isSelected = item.symbol === selectedSymbol;

                  return (
                    <div
                      key={item.symbol}
                      onClick={() => onSelectSymbol(item.symbol)}
                      className={`group grid grid-cols-12 items-center px-3 py-1.5 cursor-pointer transition-colors ${
                        isSelected
                          ? isDark
                            ? 'bg-[#05C46B]/15 border-l-2 border-[#05C46B]'
                            : 'bg-[#E6F7F0]/80 border-l-2 border-[#4E7D36]'
                          : isDark
                          ? 'hover:bg-[#1E222D]'
                          : 'hover:bg-[#F8FAF9]'
                      }`}
                    >
                      <div className="col-span-5 min-w-0 pr-1">
                        <div className="flex items-center gap-1">
                          <p className="text-[11px] font-extrabold truncate">{item.symbol}</p>
                          {watchlist.length > 1 && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onRemoveSymbolFromWatchlist(item.symbol);
                              }}
                              title="Hapus dari Watchlist"
                              className="opacity-0 group-hover:opacity-100 opacity-60 hover:text-red-500 transition-opacity"
                            >
                              <X className="w-2.5 h-2.5" />
                            </button>
                          )}
                        </div>
                        <p className={`text-[9px] truncate ${isDark ? 'text-slate-500' : 'text-[#6B7C72]'}`}>
                          {item.name}
                        </p>
                      </div>

                      <div className="col-span-4 text-right pr-1 text-[11px] font-bold tabular-nums">
                        {formatMarketPrice(price, item.decimals)}
                      </div>

                      <div
                        className={`col-span-3 text-right text-[10px] font-extrabold tabular-nums ${
                          chg >= 0
                            ? isDark
                              ? 'text-[#26A69A]'
                              : 'text-[#4E7D36]'
                            : isDark
                            ? 'text-[#EF5350]'
                            : 'text-[#C95D5D]'
                        }`}
                      >
                        {chg >= 0 ? '+' : ''}
                        {chg.toFixed(2)}%
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Bottom: Selected Ticker + Trading Simulasi ──────────────────── */}
      <div
        className={`border-t p-3 space-y-2.5 shrink-0 ${
          isDark ? 'bg-[#181C27] border-[#2A2E39]' : 'bg-[#FAFBF9] border-[#E4E9E6]'
        }`}
      >
        {/* Selected Asset Live Summary */}
        <div>
          <p className="text-xs font-extrabold font-montserrat leading-tight">{meta.symbol}</p>
          <p className={`text-[10px] font-medium ${isDark ? 'text-slate-400' : 'text-[#6B7C72]'}`}>
            {meta.name}
          </p>
          <div className="mt-1 flex items-baseline justify-between">
            <p className="text-lg font-black font-montserrat tabular-nums tracking-tight">
              {formatMarketPrice(livePrice, meta.decimals)}
            </p>
            <span
              className={`text-[11px] font-extrabold tabular-nums ${
                changePct >= 0
                  ? isDark
                    ? 'text-[#26A69A]'
                    : 'text-[#4E7D36]'
                  : isDark
                  ? 'text-[#EF5350]'
                  : 'text-[#C95D5D]'
              }`}
            >
              {changePct >= 0 ? '+' : ''}
              {changePct.toFixed(2)}%
            </span>
          </div>
        </div>

        {/* Trading Simulasi Controls */}
        <div
          className={`space-y-2 pt-2 border-t ${
            isDark ? 'border-[#2A2E39]' : 'border-[#E4E9E6]'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold">Trading simulasi</span>
            <button
              type="button"
              onClick={() => setShowOrderInputs(!showOrderInputs)}
              className={`text-[10px] font-bold transition-colors ${
                isDark ? 'text-slate-400 hover:text-[#05C46B]' : 'text-[#6B7C72] hover:text-[#4E7D36]'
              }`}
            >
              {showOrderInputs ? 'Tutup SL/TP' : 'Entry · SL · TP'}
            </button>
          </div>

          {(showOrderInputs || isPendingMode) && (
            <div
              className={`grid grid-cols-2 gap-1.5 p-2 rounded-xl border ${
                isDark ? 'bg-[#131722] border-[#2A2E39]' : 'bg-white border-[#E4E9E6]'
              }`}
            >
              <div>
                <label className="block text-[9px] font-bold opacity-65 uppercase">Lot</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={lotSize}
                  onChange={(e) => setLotSize(e.target.value)}
                  className={`w-full px-2 py-1 rounded-lg border text-[11px] font-bold outline-none focus:border-[#05C46B] ${
                    isDark
                      ? 'bg-[#1E222D] border-[#2A2E39] text-white'
                      : 'bg-[#F8FAF9] border-[#E4E9E6] text-[#1E2923]'
                  }`}
                />
              </div>
              {isPendingMode ? (
                <div>
                  <label className="block text-[9px] font-bold text-amber-500 uppercase">Entry Limit</label>
                  <input
                    type="number"
                    step="any"
                    value={entryInput}
                    onChange={(e) => setEntryInput(e.target.value)}
                    placeholder={livePrice.toFixed(meta.decimals)}
                    className={`w-full px-2 py-1 rounded-lg border text-[11px] font-bold outline-none focus:border-amber-500 ${
                      isDark
                        ? 'bg-[#1E222D] border-amber-500/40 text-white'
                        : 'bg-amber-50/50 border-amber-200 text-[#1E2923]'
                    }`}
                  />
                </div>
              ) : (
                <div className="flex items-end pb-1">
                  <span className="text-[10px] opacity-65 font-semibold">Market Order</span>
                </div>
              )}
              <div>
                <label className="block text-[9px] font-bold text-[#EF5350] uppercase">Stop Loss</label>
                <input
                  type="number"
                  step="any"
                  value={slInput}
                  onChange={(e) => setSlInput(e.target.value)}
                  placeholder="Opsional"
                  className={`w-full px-2 py-1 rounded-lg border text-[11px] font-bold outline-none focus:border-[#EF5350] ${
                    isDark
                      ? 'bg-[#1E222D] border-[#2A2E39] text-white'
                      : 'bg-[#F8FAF9] border-[#E4E9E6] text-[#1E2923]'
                  }`}
                />
              </div>
              <div>
                <label className="block text-[9px] font-bold text-[#05C46B] uppercase">Take Profit</label>
                <input
                  type="number"
                  step="any"
                  value={tpInput}
                  onChange={(e) => setTpInput(e.target.value)}
                  placeholder="Opsional"
                  className={`w-full px-2 py-1 rounded-lg border text-[11px] font-bold outline-none focus:border-[#05C46B] ${
                    isDark
                      ? 'bg-[#1E222D] border-[#2A2E39] text-white'
                      : 'bg-[#F8FAF9] border-[#E4E9E6] text-[#1E2923]'
                  }`}
                />
              </div>
            </div>
          )}

          {/* Dual SELL / BUY Buttons */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleOrder('SELL')}
              className="py-2 px-2 rounded-xl bg-[#C95D5D] hover:bg-[#B84C4C] text-white transition-all shadow-xs active:scale-95"
            >
              <p className="text-[11px] font-extrabold tracking-wide leading-none">
                {isPendingMode ? 'SELL LIMIT' : 'SELL'}
              </p>
              <p className="text-[10px] font-semibold text-white/90 mt-1 tabular-nums">
                {formatMarketPrice(bidPrice, meta.decimals)}
              </p>
            </button>
            <button
              type="button"
              onClick={() => handleOrder('BUY')}
              className="py-2 px-2 rounded-xl bg-[#4E7D36] hover:bg-[#3F682B] text-white transition-all shadow-xs active:scale-95"
            >
              <p className="text-[11px] font-extrabold tracking-wide leading-none">
                {isPendingMode ? 'BUY LIMIT' : 'BUY'}
              </p>
              <p className="text-[10px] font-semibold text-white/90 mt-1 tabular-nums">
                {formatMarketPrice(askPrice, meta.decimals)}
              </p>
            </button>
          </div>

          {/* Pending Order Toggle Button */}
          <button
            type="button"
            onClick={() => {
              const next = !isPendingMode;
              setIsPendingMode(next);
              if (next && !entryInput) {
                setEntryInput(livePrice.toFixed(meta.decimals));
              }
            }}
            className={`w-full py-1.5 rounded-xl border text-[11px] font-bold transition-colors ${
              isPendingMode
                ? 'bg-amber-500/15 border-amber-500/40 text-amber-500'
                : isDark
                ? 'bg-[#131722] border-[#2A2E39] text-slate-300 hover:bg-[#1E222D] hover:text-white'
                : 'bg-white border-[#E4E9E6] text-[#6B7C72] hover:text-[#1E2923] hover:bg-[#F8FAF9]'
            }`}
          >
            {isPendingMode ? 'Batal Pending (Kembali ke Market)' : 'Pending'}
          </button>
        </div>
      </div>
    </aside>
  );
}
