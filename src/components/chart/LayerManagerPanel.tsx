'use client';

import React from 'react';
import {
  Layers,
  X,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Copy,
  Trash2,
  ArrowUp,
  ArrowDown,
} from 'lucide-react';
import { ChartDrawing, ChartTheme } from './types';

const TOOL_LABELS: Record<ChartDrawing['tool'], string> = {
  trendline: 'Trend Line',
  ray: 'Ray / Garis Sinar',
  hline: 'Horizontal S/R',
  vline: 'Vertical Line',
  channel: 'Parallel Channel',
  fib: 'Fib Retracement',
  brush: 'Coret Bebas (Brush)',
  rect: 'Zona S&D',
  arrow: 'Panah (Arrow)',
  circle: 'Lingkaran',
  text: 'Teks',
  callout: 'Price Callout',
  long: 'Long Position R:R',
  short: 'Short Position R:R',
  measure: 'Ruler / Ukur',
};

interface LayerManagerPanelProps {
  symbol: string;
  drawings: ChartDrawing[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onUpdate: (id: string, patch: Partial<ChartDrawing>) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  onReorder: (id: string, direction: 'up' | 'down') => void;
  onClearAll: () => void;
  onClose: () => void;
  theme: ChartTheme;
}

export default function LayerManagerPanel({
  symbol,
  drawings,
  selectedId,
  onSelect,
  onUpdate,
  onDuplicate,
  onDelete,
  onReorder,
  onClearAll,
  onClose,
  theme,
}: LayerManagerPanelProps) {
  const isDark = theme === 'dark';

  // Display top-most layer first (reverse of SVG array order)
  const layersTopDown = [...drawings].reverse();

  return (
    <div
      className={`w-64 shrink-0 border-r flex flex-col overflow-hidden select-none z-20 ${
        isDark
          ? 'bg-[#131722] border-[#2A2E39] text-slate-200'
          : 'bg-white border-[#E4E9E6] text-[#1E2923]'
      }`}
    >
      {/* Header */}
      <div
        className={`px-3 py-2.5 border-b flex items-center justify-between ${
          isDark ? 'border-[#2A2E39]' : 'border-[#E4E9E6]'
        }`}
      >
        <div className="flex items-center space-x-1.5">
          <Layers className="w-3.5 h-3.5 text-[#05C46B]" />
          <span className="text-xs font-extrabold font-montserrat">Object Tree / Layer</span>
          <span className="px-1.5 py-0.2 rounded-full bg-[#05C46B]/15 text-[#05C46B] text-[9px] font-extrabold">
            {drawings.length}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-0.5 opacity-60 hover:opacity-100"
          title="Tutup Layer Panel"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Info Hint */}
      <div
        className={`px-3 py-1.5 text-[10px] border-b ${
          isDark
            ? 'bg-[#1E222D]/60 border-[#2A2E39] text-slate-400'
            : 'bg-[#FAFBF9] border-[#E4E9E6] text-[#6B7C72]'
        }`}
      >
        Semua layer <strong>{symbol}</strong> otomatis sinkron di seluruh timeframe (M1–W1).
      </div>

      {/* Layers List */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {layersTopDown.length === 0 ? (
          <div className="py-10 text-center px-3">
            <Layers className="w-8 h-8 mx-auto mb-2 opacity-25" />
            <p className="text-xs font-bold opacity-70">Belum ada layer gambar.</p>
            <p className="text-[10px] opacity-55 mt-1">
              Pilih alat di toolbar kiri untuk menggambar. Klik gambar kapan saja untuk geser atau ubah ukurannya.
            </p>
          </div>
        ) : (
          layersTopDown.map((d, displayIdx) => {
            const isSelected = selectedId === d.id;
            const isVisible = d.visible !== false;
            const isLocked = Boolean(d.locked);
            const title = d.label ? `${TOOL_LABELS[d.tool]}: ${d.label}` : TOOL_LABELS[d.tool];

            return (
              <div
                key={d.id}
                onClick={() => onSelect(isSelected ? null : d.id)}
                className={`p-2 rounded-xl border cursor-pointer transition-all ${
                  isSelected
                    ? isDark
                      ? 'bg-[#05C46B]/15 border-[#05C46B]/50'
                      : 'bg-[#E6F7F0] border-[#05C46B]/50'
                    : isDark
                    ? 'bg-[#1E222D]/70 border-[#2A2E39] hover:border-slate-600'
                    : 'bg-[#FAFBF9] border-[#E4E9E6] hover:bg-white'
                } ${!isVisible ? 'opacity-50' : ''}`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center space-x-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/40"
                      style={{ backgroundColor: d.color }}
                    />
                    <span className="text-[11px] font-extrabold truncate">{title}</span>
                  </div>
                  {d.createdTf && (
                    <span
                      className={`text-[9px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                        isDark ? 'bg-[#131722] text-slate-400' : 'bg-white text-[#6B7C72] border border-[#E4E9E6]'
                      }`}
                    >
                      {d.createdTf}
                    </span>
                  )}
                </div>

                {/* Per-layer quick actions */}
                <div className="flex items-center justify-between mt-1.5 pt-1 border-t border-black/5">
                  <div className="flex items-center space-x-0.5">
                    <button
                      type="button"
                      disabled={displayIdx === 0}
                      onClick={(e) => {
                        e.stopPropagation();
                        onReorder(d.id, 'up');
                      }}
                      title="Naikkan Layer (Ke Depan)"
                      className="p-1 rounded hover:bg-black/5 disabled:opacity-25"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={displayIdx === layersTopDown.length - 1}
                      onClick={(e) => {
                        e.stopPropagation();
                        onReorder(d.id, 'down');
                      }}
                      title="Turunkan Layer (Ke Belakang)"
                      className="p-1 rounded hover:bg-black/5 disabled:opacity-25"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                  </div>

                  <div className="flex items-center space-x-0.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onUpdate(d.id, { visible: !isVisible });
                      }}
                      title={isVisible ? 'Sembunyikan Layer' : 'Tampilkan Layer'}
                      className={`p-1 rounded hover:bg-black/5 ${!isVisible ? 'text-amber-500' : ''}`}
                    >
                      {isVisible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onUpdate(d.id, { locked: !isLocked });
                      }}
                      title={isLocked ? 'Buka Kunci Layer' : 'Kunci Layer'}
                      className={`p-1 rounded hover:bg-black/5 ${isLocked ? 'text-amber-500' : ''}`}
                    >
                      {isLocked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDuplicate(d.id);
                      }}
                      title="Duplikasi Layer"
                      className="p-1 rounded hover:bg-black/5"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDelete(d.id);
                      }}
                      title="Hapus Layer"
                      className="p-1 rounded hover:bg-red-500/15 text-red-500"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Footer Clear All */}
      {drawings.length > 0 && (
        <div
          className={`p-2 border-t ${
            isDark ? 'border-[#2A2E39]' : 'border-[#E4E9E6]'
          }`}
        >
          <button
            type="button"
            onClick={onClearAll}
            className="w-full py-1.5 rounded-xl bg-red-500/10 hover:bg-red-500 text-red-500 hover:text-white text-[11px] font-extrabold transition-colors"
          >
            Hapus Semua Layer ({drawings.length})
          </button>
        </div>
      )}
    </div>
  );
}
