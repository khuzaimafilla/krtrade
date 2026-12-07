'use client';

import React, { useState } from 'react';
import { X, Plus, Trash2, RotateCcw } from 'lucide-react';
import {
  ChartTheme,
  DEFAULT_FIB_CONFIG,
  DEFAULT_FIB_LEVELS,
  FibConfig,
  FibLevelConfig,
} from './types';

interface FibSettingsModalProps {
  isOpen: boolean;
  config: FibConfig;
  theme: ChartTheme;
  onSave: (nextConfig: FibConfig) => void;
  onClose: () => void;
}

const PRESETS: { id: string; label: string; config: FibConfig }[] = [
  {
    id: 'standard',
    label: 'Standard',
    config: DEFAULT_FIB_CONFIG,
  },
  {
    id: 'ict_ote',
    label: 'ICT / OTE',
    config: {
      levels: [
        { ratio: -0.272, enabled: true, color: '#05C46B' },
        { ratio: 0, enabled: true, color: '#64748B' },
        { ratio: 0.5, enabled: true, color: '#10B981' },
        { ratio: 0.62, enabled: true, color: '#F59E0B' },
        { ratio: 0.705, enabled: true, color: '#D97706' },
        { ratio: 0.79, enabled: true, color: '#EF4444' },
        { ratio: 1, enabled: true, color: '#64748B' },
      ],
      reversed: false,
      extendRight: true,
      showPrices: true,
      showPercents: false,
      showBackground: true,
    },
  },
  {
    id: 'full',
    label: 'Full + Ext',
    config: {
      levels: DEFAULT_FIB_LEVELS.map((l) => ({ ...l, enabled: true })),
      reversed: false,
      extendRight: true,
      showPrices: true,
      showPercents: true,
      showBackground: true,
    },
  },
];

export default function FibSettingsModal({
  isOpen,
  config,
  theme,
  onSave,
  onClose,
}: FibSettingsModalProps) {
  const [levels, setLevels] = useState<FibLevelConfig[]>(
    config.levels.map((l) => ({ ...l }))
  );
  const [reversed, setReversed] = useState(Boolean(config.reversed));
  const [extendRight, setExtendRight] = useState(Boolean(config.extendRight));
  const [showPrices, setShowPrices] = useState(config.showPrices !== false);
  const [showPercents, setShowPercents] = useState(Boolean(config.showPercents));
  const [showBackground, setShowBackground] = useState(config.showBackground !== false);
  const [newRatioInput, setNewRatioInput] = useState('');

  if (!isOpen) return null;

  const isDark = theme === 'dark';

  const applyPreset = (preset: FibConfig) => {
    setLevels(preset.levels.map((l) => ({ ...l })));
    setReversed(Boolean(preset.reversed));
    setExtendRight(Boolean(preset.extendRight));
    setShowPrices(preset.showPrices !== false);
    setShowPercents(Boolean(preset.showPercents));
    setShowBackground(preset.showBackground !== false);
  };

  const handleAddLevel = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(newRatioInput);
    if (!Number.isFinite(val)) return;
    setLevels((prev) =>
      [...prev, { ratio: val, enabled: true, color: '#05C46B' }].sort((a, b) => a.ratio - b.ratio)
    );
    setNewRatioInput('');
  };

  const handleSave = () => {
    onSave({
      levels: [...levels].sort((a, b) => a.ratio - b.ratio),
      reversed,
      extendRight,
      showPrices,
      showPercents,
      showBackground,
    });
    onClose();
  };

  return (
    <div
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
      className="fixed inset-0 z-[250] bg-black/55 backdrop-blur-xs flex items-center justify-center p-4 font-poppins"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[88vh] ${
          isDark
            ? 'bg-[#181C27] border-[#2A2E39] text-slate-200'
            : 'bg-white border-[#E4E9E6] text-[#1E2923]'
        }`}
      >
        {/* Header */}
        <div
          className={`px-4 py-3 border-b flex items-center justify-between ${
            isDark ? 'border-[#2A2E39]' : 'border-[#E4E9E6]'
          }`}
        >
          <div>
            <h3 className="text-sm font-extrabold font-montserrat">Pengaturan Fibonacci Retracement</h3>
            <p className="text-[10px] opacity-65">Atur rasio, preset ICT/OTE, warna, dan perpanjangan garis</p>
          </div>
          <button type="button" onClick={onClose} className="p-1 opacity-60 hover:opacity-100">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 overflow-y-auto space-y-4">
          {/* Quick Presets */}
          <div>
            <p className="text-[10px] font-extrabold uppercase opacity-65 mb-1.5">Preset Cepat</p>
            <div className="grid grid-cols-3 gap-2">
              {PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPreset(p.config)}
                  className={`py-1.5 px-2 rounded-xl border text-[11px] font-extrabold transition-colors ${
                    isDark
                      ? 'bg-[#131722] border-[#2A2E39] hover:border-[#05C46B] hover:text-[#05C46B]'
                      : 'bg-[#F8FAF9] border-[#E4E9E6] hover:border-[#05C46B] hover:text-[#05C46B]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Display Options */}
          <div className="grid grid-cols-2 gap-2 text-xs font-bold">
            {[
              { label: 'Balik (Reverse 0↔1)', checked: reversed, set: setReversed },
              { label: 'Extend Lines Right', checked: extendRight, set: setExtendRight },
              { label: 'Tampilkan Harga', checked: showPrices, set: setShowPrices },
              { label: 'Tampilkan Persen (%)', checked: showPercents, set: setShowPercents },
              { label: 'Background Arsiran', checked: showBackground, set: setShowBackground },
            ].map((opt) => (
              <label
                key={opt.label}
                className={`flex items-center space-x-2 p-2 rounded-xl border cursor-pointer ${
                  isDark ? 'bg-[#131722] border-[#2A2E39]' : 'bg-[#F8FAF9] border-[#E4E9E6]'
                }`}
              >
                <input
                  type="checkbox"
                  checked={opt.checked}
                  onChange={(e) => opt.set(e.target.checked)}
                  className="accent-[#05C46B] w-3.5 h-3.5"
                />
                <span className="text-[11px]">{opt.label}</span>
              </label>
            ))}
          </div>

          {/* Levels List */}
          <div>
            <p className="text-[10px] font-extrabold uppercase opacity-65 mb-1.5">Level Rasio</p>
            <div className="grid grid-cols-2 gap-1.5 max-h-48 overflow-y-auto pr-1">
              {levels.map((lv, idx) => (
                <div
                  key={`${idx}_${lv.ratio}`}
                  className={`flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-xl border ${
                    isDark ? 'bg-[#131722] border-[#2A2E39]' : 'bg-[#F8FAF9] border-[#E4E9E6]'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={lv.enabled}
                    onChange={(e) =>
                      setLevels((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, enabled: e.target.checked } : item))
                      )
                    }
                    className="accent-[#05C46B] w-3.5 h-3.5 shrink-0"
                  />
                  <input
                    type="number"
                    step="0.001"
                    value={lv.ratio}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      if (Number.isFinite(val)) {
                        setLevels((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, ratio: val } : item))
                        );
                      }
                    }}
                    className={`w-16 px-1.5 py-0.5 rounded text-[11px] font-extrabold outline-none border ${
                      isDark
                        ? 'bg-[#1E222D] border-[#2A2E39] text-white'
                        : 'bg-white border-[#E4E9E6] text-[#1E2923]'
                    }`}
                  />
                  <input
                    type="color"
                    value={lv.color}
                    onChange={(e) =>
                      setLevels((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, color: e.target.value } : item))
                      )
                    }
                    className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer shrink-0"
                  />
                  <button
                    type="button"
                    onClick={() => setLevels((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-0.5 opacity-50 hover:text-red-500 hover:opacity-100"
                    title="Hapus level"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>

            {/* Add Custom Level */}
            <form onSubmit={handleAddLevel} className="flex items-center gap-2 mt-2">
              <input
                type="number"
                step="0.001"
                value={newRatioInput}
                onChange={(e) => setNewRatioInput(e.target.value)}
                placeholder="Tambah rasio custom (mis. 0.886)"
                className={`flex-1 px-3 py-1.5 rounded-xl border text-xs font-bold outline-none focus:border-[#05C46B] ${
                  isDark
                    ? 'bg-[#131722] border-[#2A2E39] text-white'
                    : 'bg-[#F8FAF9] border-[#E4E9E6] text-[#1E2923]'
                }`}
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-xl bg-[#05C46B] hover:bg-[#04A75B] text-white text-xs font-extrabold inline-flex items-center space-x-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah</span>
              </button>
            </form>
          </div>
        </div>

        {/* Footer */}
        <div
          className={`px-4 py-3 border-t flex items-center justify-between ${
            isDark ? 'border-[#2A2E39]' : 'border-[#E4E9E6]'
          }`}
        >
          <button
            type="button"
            onClick={() => applyPreset(DEFAULT_FIB_CONFIG)}
            className="text-xs font-bold opacity-70 hover:opacity-100 inline-flex items-center space-x-1"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Default</span>
          </button>
          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={onClose}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold border ${
                isDark ? 'border-[#2A2E39] hover:bg-[#1E222D]' : 'border-[#E4E9E6] hover:bg-[#F8FAF9]'
              }`}
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="px-4 py-2 rounded-xl bg-[#05C46B] hover:bg-[#04A75B] text-white text-xs font-extrabold shadow-sm"
            >
              Simpan
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
