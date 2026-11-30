import { useRef } from 'react';
import {
  Undo2,
  Save,
  FastForward,
  ZoomIn,
  ZoomOut,
  SkipForward,
  Layers,
  KeyRound,
  ChevronUp,
  Crosshair,
  Users,
  Eye,
  Home,
} from 'lucide-react';
import { DFN, TOOLS, turInfo } from '../game/config.ts';
import type { HudSnapshot } from '../game/types.ts';

interface BuildDockProps {
  snap: HudSnapshot;
  onSelectTool: (tool: string) => void;
  onOpenTribePicker: () => void;
  onOpenTurretPicker: () => void;
  onUndo: () => void;
  onCycleDifficulty: () => void;
  onSave: () => void;
  onCycleSpeed: () => void;
  onZoomDelta: (delta: number) => void;
  onZoomReset: () => void;
  onSkipWave: () => void;
  onCycleOverlay: () => void;
  onOpenOwnerModal: () => void;
  onToggleOwnerOff: () => void;
  // Attack shortcuts
  onSelectAllUnits: () => void;
  onAttackEnemyCore: () => void;
  onJumpEnemyBase: () => void;
  onJumpPlayerBase: () => void;
}

export function BuildDock({
  snap,
  onSelectTool,
  onOpenTribePicker,
  onOpenTurretPicker,
  onUndo,
  onCycleDifficulty,
  onSave,
  onCycleSpeed,
  onZoomDelta,
  onZoomReset,
  onSkipWave,
  onCycleOverlay,
  onOpenOwnerModal,
  onToggleOwnerOff,
  onSelectAllUnits,
  onAttackEnemyCore,
  onJumpEnemyBase,
  onJumpPlayerBase,
}: BuildDockProps) {
  const lpTimer = useRef<number | null>(null);
  const currentTur = turInfo(snap.tcur);
  const currentTribe = snap.tribes[snap.tribe] ?? snap.tribes[0];

  const startLongPress = (fn: () => void) => {
    if (lpTimer.current) window.clearTimeout(lpTimer.current);
    lpTimer.current = window.setTimeout(fn, 450);
  };
  const cancelLongPress = () => {
    if (lpTimer.current) {
      window.clearTimeout(lpTimer.current);
      lpTimer.current = null;
    }
  };

  // Hide dock completely only if a bottom-anchored inspector is active, or lift gently?
  // Modals render cleanly above z-30, so keeping dock fixed at bottom-0 z-20 keeps HUD layout consistent.
  if (snap.mode === 'attack') {
    return (
      <div className="pointer-events-none flex justify-center w-full">
        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 rounded-xl border border-[#324668] bg-[#0e1628]/95 px-2.5 py-2 shadow-2xl max-w-[96vw]">
          <button
            type="button"
            onClick={onSelectAllUnits}
            className="flex items-center gap-1.5 rounded-lg border border-[#324668] bg-[#16233b] px-3 py-2 text-xs font-semibold text-[#f8fafc] hover:border-[#38bdf8] cursor-pointer"
          >
            <Users className="w-3.5 h-3.5 text-[#38bdf8]" />
            <span>Chọn tất cả ({snap.unitAlive})</span>
          </button>

          <button
            type="button"
            onClick={onAttackEnemyCore}
            className="flex items-center gap-1.5 rounded-lg border border-[#ff536b]/70 bg-[#5c1d28] px-3 py-2 text-xs font-bold text-[#ffe4e8] hover:bg-[#752534] cursor-pointer"
          >
            <Crosshair className="w-3.5 h-3.5" />
            <span>Tấn công Core địch</span>
          </button>

          <button
            type="button"
            onClick={onJumpEnemyBase}
            className="flex items-center gap-1.5 rounded-lg border border-[#324668] bg-[#16233b] px-2.5 py-2 text-xs font-medium text-[#cbd5e1] hover:border-[#ffc857] cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5 text-[#ff8596]" />
            <span>Căn cứ địch</span>
          </button>

          <button
            type="button"
            onClick={onJumpPlayerBase}
            className="flex items-center gap-1.5 rounded-lg border border-[#324668] bg-[#16233b] px-2.5 py-2 text-xs font-medium text-[#cbd5e1] hover:border-[#ffc857] cursor-pointer"
          >
            <Home className="w-3.5 h-3.5 text-[#86efac]" />
            <span>Căn cứ ta</span>
          </button>

          <div className="h-5 w-px bg-[#2a3b58] mx-0.5 hidden sm:block" />

          <button
            type="button"
            onClick={onCycleSpeed}
            className="flex items-center gap-1 rounded-lg border border-[#324668] bg-[#16233b] px-2.5 py-2 text-xs font-mono-num font-semibold text-[#ffc857] hover:border-[#ffc857] cursor-pointer"
          >
            <FastForward className="w-3.5 h-3.5" />
            <span>×{snap.speed}</span>
          </button>

          <div className="flex items-center rounded-lg border border-[#324668] bg-[#16233b] overflow-hidden">
            <button
              type="button"
              onClick={() => onZoomDelta(-0.15)}
              aria-label="Thu nhỏ"
              className="px-2 py-2 text-[#cbd5e1] hover:bg-[#1f3050] cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onZoomReset}
              className="px-2 py-2 text-xs font-mono-num text-[#f8fafc] hover:bg-[#1f3050] cursor-pointer"
            >
              {Math.round(snap.zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => onZoomDelta(0.15)}
              aria-label="Phóng to"
              className="px-2 py-2 text-[#cbd5e1] hover:bg-[#1f3050] cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="pointer-events-none flex flex-col items-center gap-1.5 w-full">
      {/* Survival Utility Bar */}
      <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1 rounded-lg border border-[#2a3b58] bg-[#0e1628]/93 px-2 py-1 text-[11px] shadow-lg max-w-[96vw]">
        <button
          type="button"
          onClick={onUndo}
          title="Hoàn tác"
          className="flex items-center gap-1 rounded px-2 py-1 text-[#cbd5e1] hover:bg-[#1b2944] cursor-pointer"
        >
          <Undo2 className="w-3.5 h-3.5" />
          <span>Hoàn tác{snap.undoCount > 0 ? ` (${snap.undoCount})` : ''}</span>
        </button>

        <button
          type="button"
          onClick={onCycleDifficulty}
          className="rounded px-2 py-1 text-[#cbd5e1] hover:bg-[#1b2944] cursor-pointer"
        >
          Độ khó: <strong className="text-[#ffc857]">{DFN[snap.difficulty]}</strong>
        </button>

        <button
          type="button"
          onClick={onSave}
          className="flex items-center gap-1 rounded px-2 py-1 text-[#cbd5e1] hover:bg-[#1b2944] cursor-pointer"
        >
          <Save className="w-3.5 h-3.5 text-[#38bdf8]" />
          <span>Lưu</span>
        </button>

        <button
          type="button"
          onClick={onCycleSpeed}
          className="flex items-center gap-1 rounded px-2 py-1 font-mono-num font-semibold text-[#ffc857] hover:bg-[#1b2944] cursor-pointer"
        >
          <FastForward className="w-3.5 h-3.5" />
          <span>×{snap.speed}</span>
        </button>

        <div className="flex items-center rounded border border-[#2a3b58] bg-[#131d33] overflow-hidden">
          <button
            type="button"
            onClick={() => onZoomDelta(-0.15)}
            aria-label="Thu nhỏ"
            className="px-1.5 py-1 text-[#cbd5e1] hover:bg-[#1f3050] cursor-pointer"
          >
            <ZoomOut className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={onZoomReset}
            className="px-1.5 py-1 font-mono-num text-[#f8fafc] hover:bg-[#1f3050] cursor-pointer"
          >
            {Math.round(snap.zoom * 100)}%
          </button>
          <button
            type="button"
            onClick={() => onZoomDelta(0.15)}
            aria-label="Phóng to"
            className="px-1.5 py-1 text-[#cbd5e1] hover:bg-[#1f3050] cursor-pointer"
          >
            <ZoomIn className="w-3 h-3" />
          </button>
        </div>

        <button
          type="button"
          onClick={onSkipWave}
          className="flex items-center gap-1 rounded px-2 py-1 text-[#cbd5e1] hover:bg-[#1b2944] cursor-pointer"
        >
          <SkipForward className="w-3.5 h-3.5 text-[#38bdf8]" />
          <span>Bỏ qua đợt</span>
        </button>

        <button
          type="button"
          onClick={onCycleOverlay}
          className={`flex items-center gap-1 rounded px-2 py-1 cursor-pointer ${
            snap.overlay > 0 ? 'bg-[#2a1f44] text-[#d8b4fe]' : 'text-[#cbd5e1] hover:bg-[#1b2944]'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>{snap.overlay === 0 ? 'Vùng' : snap.overlay === 1 ? 'Ồn' : 'Ô nhiễm'}</span>
        </button>

        <button
          type="button"
          onClick={() => (snap.owner ? onToggleOwnerOff() : onOpenOwnerModal())}
          className={`flex items-center gap-1 rounded px-2 py-1 cursor-pointer ${
            snap.owner ? 'border border-[#39ff55]/60 bg-[#123022] text-[#86efac]' : 'text-[#cbd5e1] hover:bg-[#1b2944]'
          }`}
        >
          <KeyRound className="w-3.5 h-3.5" />
          <span>{snap.owner ? 'Owner ON' : 'Owner'}</span>
        </button>
      </div>

      {/* Survival Tool Strip */}
      <div className="pointer-events-auto game-scroll flex items-stretch gap-1.5 overflow-x-auto rounded-xl border border-[#324668] bg-[#0e1628]/95 px-1.5 pt-2 pb-1.5 shadow-2xl max-w-[96vw]">
        {TOOLS.map(([k, icon, label, cost]) => {
          const active = snap.tool === k;
          const isHouse = k === 'h';
          const isTur = k === 'tur';
          const dispIcon = isTur ? currentTur[0] : icon;
          const dispLabel = isHouse
            ? currentTribe.n
            : isTur
              ? currentTur[1]
              : label;
          const dispCost = isTur ? currentTur[2][0] : cost;

          return (
            <div key={k} className="relative flex shrink-0">
              <button
                type="button"
                onClick={() => onSelectTool(k)}
                onPointerDown={() => {
                  if (isHouse) startLongPress(onOpenTribePicker);
                  else if (isTur) startLongPress(onOpenTurretPicker);
                }}
                onPointerUp={cancelLongPress}
                onPointerLeave={cancelLongPress}
                onPointerCancel={cancelLongPress}
                className={`flex min-w-[66px] flex-col items-center justify-center rounded-lg border px-2 py-1.5 transition-colors cursor-pointer ${
                  active
                    ? 'border-[#ffc857] bg-[#22314f] text-[#fff8e6]'
                    : 'border-[#253552] bg-[#131d33] text-[#cbd5e1] hover:border-[#415a85] hover:bg-[#192642]'
                }`}
              >
                <span className="text-base leading-none mb-0.5">{dispIcon}</span>
                <span className="text-[11px] font-semibold leading-tight whitespace-nowrap">
                  {dispLabel}
                </span>
                <span className="font-mono-num text-[10px] text-[#94a3b8]">
                  {dispCost > 0 ? `${dispCost}Cu` : k === 'x' ? 'Hoàn 60%' : 'Tăng 20s'}
                </span>
              </button>

              {(isHouse || isTur) && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (isHouse) onOpenTribePicker();
                    else onOpenTurretPicker();
                  }}
                  title={isHouse ? 'Đổi tộc dân' : 'Chọn loại Turret'}
                  aria-label={isHouse ? 'Đổi tộc dân' : 'Chọn loại Turret'}
                  className="absolute -top-1.5 right-0.5 flex h-5 w-5 items-center justify-center rounded border border-[#3c547a] bg-[#1c2b48] text-[#ffc857] hover:bg-[#2a406b] cursor-pointer"
                >
                  <ChevronUp className="w-3 h-3" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
