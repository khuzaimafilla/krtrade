'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ChevronUp,
  ChevronDown,
  ExternalLink,
  X,
  BookOpen,
  CheckCircle2,
  RotateCcw,
} from 'lucide-react';
import { ChartTheme, SimPosition, SimHistoryTrade } from './types';
import { calculateSimPnl, formatMarketPrice, getSymbolMeta } from '@/lib/chart/symbols';
import type { TickerQuote } from '@/app/api/market/ticker/route';

interface TradingBottomPanelProps {
  positions: SimPosition[];
  history: SimHistoryTrade[];
  tickers: Record<string, TickerQuote>;
  activeSymbol: string;
  activePrice: number;
  simBalance: number;
  defaultLot: number;
  onUpdateSimSettings: (balance: number, lot: number) => void;
  onResetSimulation: () => void;
  onClosePosition: (id: string) => void;
  onCancelPending: (id: string) => void;
  onExportTradeToJournal: (trade: SimHistoryTrade) => Promise<void>;
  theme: ChartTheme;
}

type BottomTab = 'positions' | 'history' | 'settings' | 'stats';

export default function TradingBottomPanel({
  positions,
  history,
  tickers,
  activeSymbol,
  activePrice,
  simBalance,
  defaultLot,
  onUpdateSimSettings,
  onResetSimulation,
  onClosePosition,
  onCancelPending,
  onExportTradeToJournal,
  theme,
}: TradingBottomPanelProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [activeTab, setActiveTab] = useState<BottomTab>('positions');
  const [balanceInput, setBalanceInput] = useState(simBalance.toString());
  const [lotInput, setLotInput] = useState(defaultLot.toString());
  const [exportingId, setExportingId] = useState<string | null>(null);

  const isDark = theme === 'dark';
  const openPositions = positions.filter((p) => p.orderType === 'MARKET');
  const pendingOrders = positions.filter((p) => p.orderType === 'PENDING');

  const getCurrentPriceFor = (sym: string) => {
    if (sym === activeSymbol && activePrice > 0) return activePrice;
    return tickers[sym]?.price ?? getSymbolMeta(sym).basePrice;
  };

  const floatingPnl = openPositions.reduce((sum, pos) => {
    return sum + calculateSimPnl(pos.symbol, pos.side, pos.entryPrice, getCurrentPriceFor(pos.symbol), pos.lotSize);
  }, 0);

  const equity = simBalance + floatingPnl;
  const wins = history.filter((h) => h.pnl > 0).length;
  const winRate = history.length > 0 ? Math.round((wins / history.length) * 100) : 0;
  const totalRealizedPnl = history.reduce((sum, h) => sum + h.pnl, 0);

  const openTab = (tab: BottomTab) => {
    if (activeTab === tab && isExpanded) {
      setIsExpanded(false);
    } else {
      setActiveTab(tab);
      setIsExpanded(true);
    }
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    const b = Math.max(100, parseFloat(balanceInput) || 10000);
    const l = Math.max(0.01, parseFloat(lotInput) || 0.1);
    onUpdateSimSettings(b, l);
  };

  const handleExport = async (trade: SimHistoryTrade) => {
    setExportingId(trade.id);
    try {
      await onExportTradeToJournal(trade);
    } finally {
      setExportingId(null);
    }
  };

  const tabClass = (tab: BottomTab) =>
    `px-2 py-1 rounded-lg font-bold whitespace-nowrap transition-colors ${
      isExpanded && activeTab === tab
        ? isDark
          ? 'bg-[#05C46B]/20 text-[#05C46B]'
          : 'bg-[#E6F7F0] text-[#4E7D36]'
        : isDark
        ? 'text-slate-400 hover:text-white'
        : 'text-[#6B7C72] hover:text-[#1E2923]'
    }`;

  return (
    <div
      className={`w-full border-t select-none shrink-0 ${
        isDark
          ? 'bg-[#131722] border-[#2A2E39] text-slate-200'
          : 'bg-white border-[#E4E9E6] text-[#1E2923]'
      }`}
    >
      {/* Header Bar */}
      <div className="px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center space-x-1 sm:space-x-3 overflow-x-auto">
          <button type="button" onClick={() => openTab('positions')} className={tabClass('positions')}>
            Posisi &amp; order
            {positions.length > 0 && (
              <span className="ml-1.5 px-1.5 rounded-full bg-[#4E7D36] text-white text-[9px] font-extrabold">
                {positions.length}
              </span>
            )}
          </button>

          <button type="button" onClick={() => openTab('history')} className={tabClass('history')}>
            Riwayat
            {history.length > 0 && <span className="ml-1 text-[10px] opacity-65">({history.length})</span>}
          </button>

          <button type="button" onClick={() => openTab('settings')} className={tabClass('settings')}>
            Pengaturan trading
          </button>

          <Link
            href="/journal"
            className={`px-2 py-1 rounded-lg font-bold inline-flex items-center space-x-1 whitespace-nowrap transition-colors ${
              isDark ? 'text-slate-400 hover:text-[#05C46B]' : 'text-[#6B7C72] hover:text-[#05C46B]'
            }`}
          >
            <span>Jurnal</span>
            <ExternalLink className="w-3 h-3" />
          </Link>
        </div>

        {/* Right Side: Live Equity + Statistik + Panel Toggle */}
        <div className="flex items-center space-x-3">
          <div
            className={`hidden md:flex items-center space-x-3 text-[11px] font-bold ${
              isDark ? 'text-slate-400' : 'text-[#6B7C72]'
            }`}
          >
            <span>
              Ekuitas:{' '}
              <strong className={`tabular-nums ${isDark ? 'text-white' : 'text-[#1E2923]'}`}>
                ${equity.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </strong>
            </span>
            <span>
              Floating:{' '}
              <strong
                className={`tabular-nums ${
                  floatingPnl >= 0 ? 'text-[#05C46B]' : 'text-[#EF5350]'
                }`}
              >
                {floatingPnl >= 0 ? '+' : '-'}${Math.abs(floatingPnl).toFixed(2)}
              </strong>
            </span>
          </div>

          <button type="button" onClick={() => openTab('stats')} className={tabClass('stats')}>
            Statistik
          </button>

          <button
            type="button"
            onClick={() => setIsExpanded(!isExpanded)}
            className={`px-2 py-1 rounded-lg border font-bold flex items-center space-x-1 transition-colors ${
              isDark
                ? 'bg-[#1E222D] border-[#2A2E39] text-slate-200 hover:border-[#05C46B]/50'
                : 'bg-[#F8FAF9] border-[#E4E9E6] text-[#1E2923] hover:bg-[#E6F7F0]'
            }`}
          >
            <span>Panel</span>
            {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Expandable Drawer Content */}
      {isExpanded && (
        <div
          className={`border-t h-48 overflow-y-auto p-3 ${
            isDark ? 'border-[#2A2E39] bg-[#181C27]' : 'border-[#E4E9E6] bg-[#FAFBF9]'
          }`}
        >
          {/* TAB: POSITIONS & PENDING ORDERS */}
          {activeTab === 'positions' && (
            <div className="space-y-3">
              {positions.length === 0 ? (
                <div className="h-32 flex flex-col items-center justify-center opacity-70 text-xs">
                  <p className="font-bold">Belum ada posisi terbuka atau pending order.</p>
                  <p className="text-[11px] mt-0.5">
                    Gunakan tombol <strong>BUY / SELL</strong> di panel Trading Simulasi kanan untuk membuka posisi.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[11px]">
                    <thead
                      className={`text-[10px] uppercase font-extrabold border-b ${
                        isDark ? 'text-slate-400 border-[#2A2E39]' : 'text-[#6B7C72] border-[#E4E9E6]'
                      }`}
                    >
                      <tr>
                        <th className="py-1.5 px-2">Simbol</th>
                        <th className="py-1.5 px-2">Tipe</th>
                        <th className="py-1.5 px-2">Lot</th>
                        <th className="py-1.5 px-2">Entry</th>
                        <th className="py-1.5 px-2">Harga Kini</th>
                        <th className="py-1.5 px-2">SL / TP</th>
                        <th className="py-1.5 px-2 text-right">Floating PnL</th>
                        <th className="py-1.5 px-2 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody
                      className={`divide-y font-semibold ${
                        isDark ? 'divide-[#2A2E39]' : 'divide-[#E4E9E6]/70'
                      }`}
                    >
                      {[...openPositions, ...pendingOrders].map((pos) => {
                        const meta = getSymbolMeta(pos.symbol);
                        const cur = getCurrentPriceFor(pos.symbol);
                        const isPending = pos.orderType === 'PENDING';
                        const pnl = isPending
                          ? 0
                          : calculateSimPnl(pos.symbol, pos.side, pos.entryPrice, cur, pos.lotSize);

                        return (
                          <tr key={pos.id} className={isDark ? 'hover:bg-[#1E222D]' : 'hover:bg-white'}>
                            <td className="py-2 px-2 font-extrabold">{pos.symbol}</td>
                            <td className="py-2 px-2">
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold ${
                                  pos.side === 'BUY'
                                    ? 'bg-[#05C46B]/15 text-[#05C46B]'
                                    : 'bg-red-500/15 text-[#EF5350]'
                                }`}
                              >
                                {isPending ? `${pos.side} LIMIT` : pos.side}
                              </span>
                            </td>
                            <td className="py-2 px-2">{pos.lotSize}</td>
                            <td className="py-2 px-2 tabular-nums">
                              {formatMarketPrice(pos.entryPrice, meta.decimals)}
                            </td>
                            <td className="py-2 px-2 tabular-nums">
                              {formatMarketPrice(cur, meta.decimals)}
                            </td>
                            <td className="py-2 px-2 text-[10px] opacity-70 tabular-nums">
                              {pos.sl ? formatMarketPrice(pos.sl, meta.decimals) : '—'} /{' '}
                              {pos.tp ? formatMarketPrice(pos.tp, meta.decimals) : '—'}
                            </td>
                            <td
                              className={`py-2 px-2 text-right font-extrabold tabular-nums ${
                                isPending
                                  ? 'text-amber-500'
                                  : pnl >= 0
                                  ? 'text-[#05C46B]'
                                  : 'text-[#EF5350]'
                              }`}
                            >
                              {isPending
                                ? 'Menunggu'
                                : `${pnl >= 0 ? '+' : '-'}$${Math.abs(pnl).toFixed(2)}`}
                            </td>
                            <td className="py-2 px-2 text-right">
                              <button
                                type="button"
                                onClick={() =>
                                  isPending ? onCancelPending(pos.id) : onClosePosition(pos.id)
                                }
                                className={`px-2.5 py-1 rounded-lg border text-[10px] font-extrabold inline-flex items-center space-x-1 transition-colors ${
                                  isDark
                                    ? 'bg-[#131722] border-[#2A2E39] hover:border-red-500/50 hover:bg-red-500/15 hover:text-red-400'
                                    : 'bg-white border-[#E4E9E6] hover:border-red-300 hover:bg-red-50 hover:text-red-600'
                                }`}
                              >
                                <X className="w-3 h-3" />
                                <span>{isPending ? 'Batal' : 'Tutup'}</span>
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB: HISTORY + 1-CLICK SAVE TO JOURNAL */}
          {activeTab === 'history' && (
            <div>
              {history.length === 0 ? (
                <div className="h-32 flex flex-col items-center justify-center opacity-70 text-xs">
                  <p className="font-bold">Belum ada riwayat trade simulasi.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[11px]">
                    <thead
                      className={`text-[10px] uppercase font-extrabold border-b ${
                        isDark ? 'text-slate-400 border-[#2A2E39]' : 'text-[#6B7C72] border-[#E4E9E6]'
                      }`}
                    >
                      <tr>
                        <th className="py-1.5 px-2">Simbol</th>
                        <th className="py-1.5 px-2">Tipe</th>
                        <th className="py-1.5 px-2">Lot</th>
                        <th className="py-1.5 px-2">Entry → Exit</th>
                        <th className="py-1.5 px-2 text-right">PnL</th>
                        <th className="py-1.5 px-2 text-right">Jurnal</th>
                      </tr>
                    </thead>
                    <tbody
                      className={`divide-y font-semibold ${
                        isDark ? 'divide-[#2A2E39]' : 'divide-[#E4E9E6]/70'
                      }`}
                    >
                      {history.map((trd) => {
                        const meta = getSymbolMeta(trd.symbol);
                        return (
                          <tr key={trd.id} className={isDark ? 'hover:bg-[#1E222D]' : 'hover:bg-white'}>
                            <td className="py-2 px-2 font-extrabold">{trd.symbol}</td>
                            <td className="py-2 px-2">
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold ${
                                  trd.side === 'BUY'
                                    ? 'bg-[#05C46B]/15 text-[#05C46B]'
                                    : 'bg-red-500/15 text-[#EF5350]'
                                }`}
                              >
                                {trd.side}
                              </span>
                            </td>
                            <td className="py-2 px-2">{trd.lotSize}</td>
                            <td className="py-2 px-2 tabular-nums opacity-75">
                              {formatMarketPrice(trd.entryPrice, meta.decimals)} →{' '}
                              {formatMarketPrice(trd.exitPrice, meta.decimals)}
                            </td>
                            <td
                              className={`py-2 px-2 text-right font-extrabold tabular-nums ${
                                trd.pnl >= 0 ? 'text-[#05C46B]' : 'text-[#EF5350]'
                              }`}
                            >
                              {trd.pnl >= 0 ? '+' : '-'}${Math.abs(trd.pnl).toFixed(2)}
                            </td>
                            <td className="py-2 px-2 text-right">
                              {trd.exportedToJournal ? (
                                <span className="inline-flex items-center space-x-1 text-[10px] font-extrabold text-[#05C46B]">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>Tersimpan</span>
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  disabled={exportingId === trd.id}
                                  onClick={() => handleExport(trd)}
                                  className="px-2.5 py-1 rounded-lg bg-[#05C46B]/15 hover:bg-[#05C46B] text-[#05C46B] hover:text-white text-[10px] font-extrabold inline-flex items-center space-x-1 transition-colors disabled:opacity-50"
                                >
                                  <BookOpen className="w-3 h-3" />
                                  <span>{exportingId === trd.id ? 'Menyimpan...' : 'Simpan ke Jurnal'}</span>
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB: SIMULATION SETTINGS */}
          {activeTab === 'settings' && (
            <form onSubmit={handleSaveSettings} className="max-w-lg flex flex-wrap items-end gap-3">
              <div>
                <label className="block text-[10px] font-extrabold opacity-70 uppercase mb-1">
                  Saldo Virtual ($)
                </label>
                <input
                  type="number"
                  min="100"
                  step="any"
                  value={balanceInput}
                  onChange={(e) => setBalanceInput(e.target.value)}
                  className={`w-40 px-3 py-2 rounded-xl border text-xs font-extrabold outline-none focus:border-[#05C46B] ${
                    isDark
                      ? 'bg-[#131722] border-[#2A2E39] text-white'
                      : 'bg-white border-[#E4E9E6] text-[#1E2923]'
                  }`}
                />
              </div>
              <div>
                <label className="block text-[10px] font-extrabold opacity-70 uppercase mb-1">
                  Default Lot Size
                </label>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={lotInput}
                  onChange={(e) => setLotInput(e.target.value)}
                  className={`w-28 px-3 py-2 rounded-xl border text-xs font-extrabold outline-none focus:border-[#05C46B] ${
                    isDark
                      ? 'bg-[#131722] border-[#2A2E39] text-white'
                      : 'bg-white border-[#E4E9E6] text-[#1E2923]'
                  }`}
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#4E7D36] hover:bg-[#3F682B] text-white font-extrabold text-xs"
              >
                Simpan
              </button>
              <button
                type="button"
                onClick={onResetSimulation}
                className={`px-4 py-2 rounded-xl border font-extrabold text-xs inline-flex items-center space-x-1 transition-colors ${
                  isDark
                    ? 'bg-[#131722] border-red-500/40 text-red-400 hover:bg-red-500/15'
                    : 'bg-white border-red-200 text-red-600 hover:bg-red-50'
                }`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Akun Simulasi</span>
              </button>
            </form>
          )}

          {/* TAB: STATS */}
          {activeTab === 'stats' && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                {
                  label: 'Saldo Simulasi',
                  value: `$${simBalance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
                  color: '',
                },
                {
                  label: 'Ekuitas Saat Ini',
                  value: `$${equity.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
                  color: '',
                },
                {
                  label: 'Realized PnL',
                  value: `${totalRealizedPnl >= 0 ? '+' : '-'}$${Math.abs(totalRealizedPnl).toFixed(2)}`,
                  color: totalRealizedPnl >= 0 ? 'text-[#05C46B]' : 'text-[#EF5350]',
                },
                {
                  label: 'Win Rate Simulasi',
                  value: `${winRate}% (${history.length} trade)`,
                  color: '',
                },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className={`p-3 rounded-2xl border ${
                    isDark ? 'bg-[#131722] border-[#2A2E39]' : 'bg-white border-[#E4E9E6]'
                  }`}
                >
                  <p className="text-[10px] font-extrabold opacity-65 uppercase">{stat.label}</p>
                  <p className={`text-base font-black mt-1 tabular-nums ${stat.color}`}>{stat.value}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
