'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
  MousePointer2,
  TrendingUp,
  MoveUpRight,
  Minus,
  SeparatorVertical,
  GitCommitHorizontal,
  AlignJustify,
  PenTool,
  Square,
  ArrowRight,
  Circle,
  Type,
  MessageSquare,
  ArrowUpRight,
  ArrowDownRight,
  Ruler,
  Magnet,
  Lock,
  Unlock,
  Undo2,
  Redo2,
  Eye,
  EyeOff,
  Trash2,
  ChevronRight,
  Layers,
} from 'lucide-react';
import { ChartTheme, DrawingTool } from './types';

interface ToolDef {
  id: DrawingTool;
  label: string;
  shortcut?: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface ToolGroup {
  id: string;
  label: string;
  tools: ToolDef[];
}

const TOOL_GROUPS: ToolGroup[] = [
  {
    id: 'cursor',
    label: 'Kursor',
    tools: [{ id: 'cursor', label: 'Crosshair / Pilih Gambar', shortcut: 'Esc', icon: MousePointer2 }],
  },
  {
    id: 'lines',
    label: 'Garis & Channel',
    tools: [
      { id: 'trendline', label: 'Trend Line (2 klik)', icon: TrendingUp },
      { id: 'ray', label: 'Ray / Garis Sinar (2 klik)', icon: MoveUpRight },
      { id: 'hline', label: 'Garis Horizontal S/R (1 klik)', icon: Minus },
      { id: 'vline', label: 'Garis Vertikal Waktu (1 klik)', icon: SeparatorVertical },
      { id: 'channel', label: 'Parallel Channel (3 klik)', icon: GitCommitHorizontal },
    ],
  },
  {
    id: 'fib',
    label: 'Fibonacci',
    tools: [{ id: 'fib', label: 'Fib Retracement (2 klik)', icon: AlignJustify }],
  },
  {
    id: 'shapes',
    label: 'Coret & Bentuk',
    tools: [
      { id: 'brush', label: 'Brush / Coret Bebas (tahan & geser)', icon: PenTool },
      { id: 'rect', label: 'Rectangle / Zona S&D (2 klik)', icon: Square },
      { id: 'arrow', label: 'Panah / Arrow (2 klik)', icon: ArrowRight },
      { id: 'circle', label: 'Lingkaran / Highlight (2 klik)', icon: Circle },
    ],
  },
  {
    id: 'annotations',
    label: 'Teks & Catatan',
    tools: [
      { id: 'text', label: 'Teks / Label (BOS, OB, dll)', icon: Type },
      { id: 'callout', label: 'Price Callout / Tag Harga', icon: MessageSquare },
    ],
  },
  {
    id: 'positions',
    label: 'Posisi R:R & Ukur',
    tools: [
      { id: 'long', label: 'Long Position R:R (2 klik)', icon: ArrowUpRight },
      { id: 'short', label: 'Short Position R:R (2 klik)', icon: ArrowDownRight },
      { id: 'measure', label: 'Ruler / Ukur Harga & Bar (2 klik)', icon: Ruler },
    ],
  },
];

interface DrawingToolbarProps {
  activeTool: DrawingTool;
  onSelectTool: (tool: DrawingTool) => void;
  magnetMode: boolean;
  onToggleMagnet: () => void;
  lockDrawings: boolean;
  onToggleLockDrawings: () => void;
  showDrawings: boolean;
  onToggleShowDrawings: () => void;
  showLayersPanel: boolean;
  onToggleLayersPanel: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onClearAll: () => void;
  drawingsCount: number;
  theme: ChartTheme;
}

export default function DrawingToolbar({
  activeTool,
  onSelectTool,
  magnetMode,
  onToggleMagnet,
  lockDrawings,
  onToggleLockDrawings,
  showDrawings,
  onToggleShowDrawings,
  showLayersPanel,
  onToggleLayersPanel,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onClearAll,
  drawingsCount,
  theme,
}: DrawingToolbarProps) {
  const [openGroupId, setOpenGroupId] = useState<string | null>(null);
  const [lastUsedByGroup, setLastUsedByGroup] = useState<Record<string, DrawingTool>>({
    cursor: 'cursor',
    lines: 'trendline',
    fib: 'fib',
    shapes: 'brush',
    annotations: 'text',
    positions: 'long',
  });

  const barRef = useRef<HTMLDivElement>(null);
  const isDark = theme === 'dark';

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenGroupId(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const pickTool = (groupId: string, toolId: DrawingTool) => {
    setLastUsedByGroup((prev) => ({ ...prev, [groupId]: toolId }));
    onSelectTool(toolId);
    setOpenGroupId(null);
  };

  return (
    <aside
      ref={barRef}
      className={`w-12 shrink-0 border-r flex flex-col items-center justify-between py-2 select-none z-20 relative ${
        isDark ? 'bg-[#131722] border-[#2A2E39]' : 'bg-white border-[#E4E9E6]'
      }`}
    >
      {/* Top: Grouped Drawing Tools */}
      <div className="flex flex-col items-center space-y-1">
        {TOOL_GROUPS.map((group) => {
          const activeInGroup = group.tools.find((t) => t.id === activeTool);
          const displayTool =
            activeInGroup ||
            group.tools.find((t) => t.id === lastUsedByGroup[group.id]) ||
            group.tools[0];
          const Icon = displayTool.icon;
          const isGroupActive = Boolean(activeInGroup);
          const hasFlyout = group.tools.length > 1;

          return (
            <div key={group.id} className="relative flex items-center">
              <button
                type="button"
                onClick={() => {
                  if (hasFlyout && isGroupActive) {
                    setOpenGroupId(openGroupId === group.id ? null : group.id);
                  } else {
                    pickTool(group.id, displayTool.id);
                  }
                }}
                title={displayTool.label}
                className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all ${
                  isGroupActive
                    ? isDark
                      ? 'bg-[#05C46B]/20 text-[#05C46B] border border-[#05C46B]/40'
                      : 'bg-[#E6F7F0] text-[#4E7D36] border border-[#05C46B]/40'
                    : isDark
                    ? 'text-slate-400 hover:bg-[#1E222D] hover:text-white'
                    : 'text-[#6B7C72] hover:bg-[#F8FAF9] hover:text-[#1E2923]'
                }`}
              >
                <Icon className="w-4 h-4" />
              </button>

              {/* Little flyout trigger chevron (TradingView style) */}
              {hasFlyout && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpenGroupId(openGroupId === group.id ? null : group.id);
                  }}
                  title={`Lainnya di ${group.label}`}
                  className={`absolute -right-1.5 bottom-0.5 w-3.5 h-3.5 rounded flex items-center justify-center transition-colors ${
                    openGroupId === group.id
                      ? 'text-[#05C46B]'
                      : isDark
                      ? 'text-slate-500 hover:text-white'
                      : 'text-slate-400 hover:text-[#1E2923]'
                  }`}
                >
                  <ChevronRight className="w-2.5 h-2.5" />
                </button>
              )}

              {/* Flyout Submenu */}
              {hasFlyout && openGroupId === group.id && (
                <div
                  className={`absolute left-full top-0 ml-2 w-56 rounded-2xl shadow-2xl border p-1.5 z-50 ${
                    isDark
                      ? 'bg-[#1E222D] border-[#2A2E39] text-slate-200'
                      : 'bg-white border-[#E4E9E6] text-[#1E2923]'
                  }`}
                >
                  <p
                    className={`px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-wider ${
                      isDark ? 'text-slate-400' : 'text-[#6B7C72]'
                    }`}
                  >
                    {group.label}
                  </p>
                  <div className="space-y-0.5">
                    {group.tools.map((sub) => {
                      const SubIcon = sub.icon;
                      const selected = activeTool === sub.id;
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => pickTool(group.id, sub.id)}
                          className={`w-full flex items-center space-x-2.5 px-2.5 py-2 rounded-xl text-left text-[11px] font-bold transition-colors ${
                            selected
                              ? isDark
                                ? 'bg-[#05C46B]/20 text-[#05C46B]'
                                : 'bg-[#E6F7F0] text-[#4E7D36]'
                              : isDark
                              ? 'hover:bg-[#2A2E39] text-slate-200'
                              : 'hover:bg-[#F8FAF9] text-[#1E2923]'
                          }`}
                        >
                          <SubIcon className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{sub.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          );
        })}

        <div className={`w-6 h-px my-1.5 ${isDark ? 'bg-[#2A2E39]' : 'bg-[#E4E9E6]'}`} />

        {/* Magnet Mode (Snap to OHLC) */}
        <button
          type="button"
          onClick={onToggleMagnet}
          title={magnetMode ? 'Magnet Mode AKTIF (Snap ke OHLC Candle)' : 'Aktifkan Magnet Mode (Snap OHLC)'}
          className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all ${
            magnetMode
              ? 'bg-blue-500/15 text-blue-500 border border-blue-500/40'
              : isDark
              ? 'text-slate-400 hover:bg-[#1E222D] hover:text-white'
              : 'text-[#6B7C72] hover:bg-[#F8FAF9] hover:text-[#1E2923]'
          }`}
        >
          <Magnet className="w-4 h-4" />
        </button>

        {/* Lock Drawings */}
        <button
          type="button"
          onClick={onToggleLockDrawings}
          title={lockDrawings ? 'Gambar Terkunci (Klik untuk buka)' : 'Kunci Semua Gambar'}
          className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all ${
            lockDrawings
              ? 'bg-amber-500/15 text-amber-500 border border-amber-500/40'
              : isDark
              ? 'text-slate-400 hover:bg-[#1E222D] hover:text-white'
              : 'text-[#6B7C72] hover:bg-[#F8FAF9] hover:text-[#1E2923]'
          }`}
        >
          {lockDrawings ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
        </button>

        {/* Object Tree / Layer Manager Toggle */}
        <button
          type="button"
          onClick={onToggleLayersPanel}
          title="Object Tree / Daftar Layer Gambar"
          className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all relative ${
            showLayersPanel
              ? isDark
                ? 'bg-[#05C46B]/20 text-[#05C46B] border border-[#05C46B]/40'
                : 'bg-[#E6F7F0] text-[#4E7D36] border border-[#05C46B]/40'
              : isDark
              ? 'text-slate-400 hover:bg-[#1E222D] hover:text-white'
              : 'text-[#6B7C72] hover:bg-[#F8FAF9] hover:text-[#1E2923]'
          }`}
        >
          <Layers className="w-4 h-4" />
          {drawingsCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[14px] h-[14px] px-0.5 rounded-full bg-[#05C46B] text-white text-[8px] font-black flex items-center justify-center">
              {drawingsCount}
            </span>
          )}
        </button>

        {/* Toggle Visibility */}
        <button
          type="button"
          onClick={onToggleShowDrawings}
          title={showDrawings ? 'Sembunyikan Gambar' : 'Tampilkan Gambar'}
          className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all ${
            !showDrawings
              ? 'bg-amber-500/15 text-amber-500'
              : isDark
              ? 'text-slate-400 hover:bg-[#1E222D] hover:text-white'
              : 'text-[#6B7C72] hover:bg-[#F8FAF9] hover:text-[#1E2923]'
          }`}
        >
          {showDrawings ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
        </button>
      </div>

      {/* Bottom: Undo / Redo / Clear */}
      <div
        className={`flex flex-col items-center space-y-1 pt-2 border-t ${
          isDark ? 'border-[#2A2E39]' : 'border-[#E4E9E6]'
        }`}
      >
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          title="Undo (Ctrl+Z)"
          className={`w-8 h-8 rounded-lg flex items-center justify-center disabled:opacity-30 disabled:cursor-not-allowed transition-all ${
            isDark
              ? 'text-slate-400 hover:bg-[#1E222D] hover:text-white'
              : 'text-[#6B7C72] hover:bg-[#F8FAF9] hover:text-[#1E2923]'
          }`}
        >
          <Undo2 className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          title="Redo (Ctrl+Y)"
          className={`w-8 h-8 rounded-lg flex items-center justify-center disabled:opacity-30 disabled:cursor-not-allowed transition-all ${
            isDark
              ? 'text-slate-400 hover:bg-[#1E222D] hover:text-white'
              : 'text-[#6B7C72] hover:bg-[#F8FAF9] hover:text-[#1E2923]'
          }`}
        >
          <Redo2 className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onClearAll}
          disabled={drawingsCount === 0}
          title={`Hapus Semua Gambar (${drawingsCount})`}
          className="w-8 h-8 rounded-lg flex items-center justify-center text-[#6B7C72] hover:bg-red-500/15 hover:text-red-500 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
    </aside>
  );
}
