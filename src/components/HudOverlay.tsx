import { useState } from 'react';
import { Volume2, VolumeX, Pause, Play, LayoutGrid, ChevronDown, ChevronUp } from 'lucide-react';
import type { HudSnapshot } from '../game/types.ts';

interface HudOverlayProps {
  snap: HudSnapshot;
  onToggleSound: () => void;
  onTogglePause: () => void;
  onBackToMenu: () => void;
}

export function HudOverlay({
  snap,
  onToggleSound,
  onTogglePause,
  onBackToMenu,
}: HudOverlayProps) {
  const [tribesOpen, setTribesOpen] = useState(true);
  const remainSec = Math.max(0, Math.ceil(snap.waveDuration - snap.waveTimer));
  const corePct = Math.max(0, Math.min(100, (snap.coreHp / Math.max(1, snap.coreMaxHp)) * 100));
  const enemyCorePct = Math.max(
    0,
    Math.min(100, (snap.enemyCoreHp / Math.max(1, snap.enemyCoreMaxHp)) * 100),
  );

  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-20 p-2 sm:p-3 flex flex-col gap-2">
      {/* Top Perimeter Strip */}
      <div className="flex items-start justify-between gap-2">
        {/* Primary Telemetry Bar */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg border border-[#324668] bg-[#0e1628]/94 px-3 py-2 text-xs sm:text-[13px] shadow-lg">
          {snap.mode === 'survival' ? (
            <>
              <div className="flex items-center gap-1.5 pr-2 border-r border-[#273854]">
                <span className="text-[#94a3b8] font-medium">Đợt</span>
                <span className="font-mono-num font-bold text-[#f8fafc]">
                  {snap.wave}/{snap.totalWaves}
                </span>
                <span className="font-mono-num text-[#38bdf8] font-semibold">
                  {remainSec}s
                </span>
              </div>

              <div className="flex items-center gap-2 pr-2 border-r border-[#273854]">
                <span className="text-[#94a3b8] font-medium">Core</span>
                <div className="w-16 h-2 rounded-sm bg-[#1e293b] overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      corePct > 50 ? 'bg-[#39ff55]' : corePct > 25 ? 'bg-[#ffc857]' : 'bg-[#ff536b]'
                    }`}
                    style={{ width: `${corePct}%` }}
                  />
                </div>
                <span className="font-mono-num font-bold text-[#f8fafc]">{snap.coreHp}</span>
              </div>

              <div className="flex items-center gap-1.5 pr-2 border-r border-[#273854]">
                <span className="text-[#e08a4a] font-bold">Cu</span>
                <span className="font-mono-num font-bold text-[#f8fafc]">{snap.cu}</span>
                <span className="font-mono-num text-[11px] text-[#94a3b8]">
                  +{snap.rc.toFixed(1)}/s
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-[#b9c7e6] font-bold">Pb</span>
                <span className="font-mono-num font-bold text-[#f8fafc]">{snap.pb}</span>
                <span className="font-mono-num text-[11px] text-[#94a3b8]">
                  +{snap.rl.toFixed(1)}/s
                </span>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2 pr-2 border-r border-[#273854]">
                <span className="text-[#ff8596] font-semibold">Core địch</span>
                <div className="w-20 h-2 rounded-sm bg-[#2b151e] overflow-hidden">
                  <div
                    className="h-full bg-[#ff536b] transition-all"
                    style={{ width: `${enemyCorePct}%` }}
                  />
                </div>
                <span className="font-mono-num font-bold text-[#ffe4e8]">
                  {snap.enemyCoreHp}/{snap.enemyCoreMaxHp}
                </span>
              </div>

              <div className="flex items-center gap-1.5 pr-2 border-r border-[#273854]">
                <span className="text-[#94a3b8]">Turret địch</span>
                <span className="font-mono-num font-bold text-[#ffc857]">
                  {snap.enemyTurretsAlive}/{snap.enemyTurretsTotal}
                </span>
              </div>

              <div className="flex items-center gap-1.5 pr-2 border-r border-[#273854]">
                <span className="text-[#94a3b8]">Unit</span>
                <span className="font-mono-num font-bold text-[#38bdf8]">
                  {snap.unitAlive}/{snap.unitMax}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-[#94a3b8]">Core ta</span>
                <span className="font-mono-num font-bold text-[#86efac]">{snap.coreHp}</span>
              </div>
            </>
          )}
        </div>

        {/* Top-Right Compact Utility Buttons */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleSound}
            title={snap.soundEnabled ? 'Tắt âm thanh (M)' : 'Bật âm thanh (M)'}
            aria-label={snap.soundEnabled ? 'Tắt âm thanh' : 'Bật âm thanh'}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#324668] bg-[#0e1628]/94 text-[#e2e8f0] hover:border-[#ffc857] hover:text-[#ffc857] cursor-pointer"
          >
            {snap.soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-[#ff536b]" />}
          </button>

          <button
            type="button"
            onClick={onTogglePause}
            title={snap.paused ? 'Tiếp tục (P)' : 'Tạm dừng (P)'}
            aria-label={snap.paused ? 'Tiếp tục' : 'Tạm dừng'}
            className={`flex h-9 w-9 items-center justify-center rounded-lg border bg-[#0e1628]/94 cursor-pointer ${
              snap.paused
                ? 'border-[#ffc857] text-[#ffc857]'
                : 'border-[#324668] text-[#e2e8f0] hover:border-[#ffc857] hover:text-[#ffc857]'
            }`}
          >
            {snap.paused ? <Play className="w-4 h-4 fill-current" /> : <Pause className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onBackToMenu}
            title="Chọn chế độ chơi"
            aria-label="Chọn chế độ chơi"
            className="flex h-9 px-2.5 items-center gap-1.5 rounded-lg border border-[#324668] bg-[#0e1628]/94 text-xs font-semibold text-[#e2e8f0] hover:border-[#38bdf8] hover:text-[#38bdf8] cursor-pointer"
          >
            <LayoutGrid className="w-4 h-4" />
            <span className="hidden sm:inline">Chế độ</span>
          </button>
        </div>
      </div>

      {/* Survival Tribe & City Status Strip (Compact & Collapsible) */}
      {snap.mode === 'survival' && (
        <div className="pointer-events-auto self-start max-w-[340px] rounded-lg border border-[#2a3b58] bg-[#0e1628]/92 px-2.5 py-1.5 text-[11px] shadow-md">
          <button
            type="button"
            onClick={() => setTribesOpen((o) => !o)}
            className="flex w-full items-center justify-between gap-4 text-left text-[#cbd5e1] cursor-pointer"
          >
            <span className="font-semibold">
              Dân số <span className="font-mono-num text-[#f8fafc]">{Math.round(snap.tribes[0].pop + snap.tribes[1].pop)}</span>
              {' · '}Việc <span className="font-mono-num text-[#38bdf8]">{Math.round(snap.work * 100)}%</span>
              {' · '}Vui <span className="font-mono-num text-[#86efac]">{snap.avgH}%</span>
            </span>
            {tribesOpen ? <ChevronUp className="w-3.5 h-3.5 text-[#94a3b8]" /> : <ChevronDown className="w-3.5 h-3.5 text-[#94a3b8]" />}
          </button>

          {tribesOpen && (
            <div className="mt-1.5 pt-1.5 border-t border-[#22314c] space-y-1.5">
              {snap.tribes.map((r) => (
                <div key={r.n} className="space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold" style={{ color: r.c }}>
                      {r.n}
                    </span>
                    <span className="font-mono-num text-[#cbd5e1]">
                      Dân {Math.round(r.pop)} · ⚡{Math.round(r.pw * 100)}% · 😊{Math.round(r.h)}%
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <div className="h-1 rounded-sm bg-[#1e293b] overflow-hidden" title="Tiếng ồn">
                      <div
                        className={`h-full ${r.no > r.tN ? 'bg-[#ff536b]' : 'bg-[#b04dff]'}`}
                        style={{ width: `${Math.min(100, (r.no / Math.max(1, r.tN)) * 100)}%` }}
                      />
                    </div>
                    <div className="h-1 rounded-sm bg-[#1e293b] overflow-hidden" title="Ô nhiễm">
                      <div
                        className={`h-full ${r.po > r.tP ? 'bg-[#ff536b]' : 'bg-[#84cc16]'}`}
                        style={{ width: `${Math.min(100, (r.po / Math.max(1, r.tP)) * 100)}%` }}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Alerts & Brief Status Message */}
      {(snap.alerts.length > 0 || snap.msg) && (
        <div className="flex flex-wrap items-center gap-1.5">
          {snap.alerts.map((al) => (
            <div
              key={al}
              className="rounded border border-[#ff536b]/60 bg-[#2a121b]/95 px-2 py-0.5 text-[11px] font-semibold text-[#fecdd3]"
            >
              {al}
            </div>
          ))}
          {snap.msg && (
            <div className="rounded border border-[#324668] bg-[#0e1628]/92 px-2.5 py-0.5 text-xs text-[#e2e8f0] hud-stroke">
              {snap.msg}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
