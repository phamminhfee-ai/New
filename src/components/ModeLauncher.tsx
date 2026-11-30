import { Shield, Crosshair, Play, RotateCcw, ChevronRight } from 'lucide-react';
import type { GameMode } from '../game/types.ts';

interface ModeLauncherProps {
  selectedMode: GameMode;
  hasSurvivalSave: boolean;
  hasAttackSave: boolean;
  onSelectMode: (mode: GameMode) => void;
  onStart: (mode: GameMode, continueSave: boolean) => void;
}

export function ModeLauncher({
  selectedMode,
  hasSurvivalSave,
  hasAttackSave,
  onSelectMode,
  onStart,
}: ModeLauncherProps) {
  const canContinue = selectedMode === 'survival' ? hasSurvivalSave : hasAttackSave;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 sm:p-6"
      style={{
        background:
          'radial-gradient(circle at 50% 35%, rgba(20, 34, 62, 0.72) 0%, rgba(10, 15, 28, 0.92) 78%, rgba(7, 10, 20, 0.96) 100%)',
      }}
    >
      <div className="w-full max-w-[780px] rounded-xl border border-[#324668] bg-[#0e1628]/95 p-5 sm:p-8 shadow-2xl">
        {/* Bespoke Emblem + Brand Wordmark */}
        <div className="flex flex-col items-center text-center mb-6">
          <div className="flex items-center gap-3 mb-2">
            <svg
              width="40"
              height="40"
              viewBox="0 0 40 40"
              fill="none"
              aria-hidden="true"
              className="shrink-0"
            >
              <polygon
                points="20,2 37,11 37,29 20,38 3,29 3,11"
                fill="#16223b"
                stroke="#ffc857"
                strokeWidth="2"
              />
              <polygon
                points="20,9 30,15 30,25 20,31 10,25 10,15"
                fill="#ffc857"
                fillOpacity="0.18"
                stroke="#38bdf8"
                strokeWidth="1.5"
              />
              <circle cx="20" cy="20" r="4" fill="#ffc857" />
            </svg>
            <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-wider text-[#f8fafc] hud-stroke">
              FEETEAM
            </h1>
          </div>
          <p className="text-sm sm:text-base text-[#cbd5e1] max-w-lg leading-relaxed">
            Xây dựng mạng lưới điện, điều phối tộc Kharon &amp; Marivex, dựng pháo đài 3D hoặc chỉ huy đội quân công phá Core địch.
          </p>
        </div>

        {/* Mode Selection Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mb-6" role="radiogroup" aria-label="Chọn chế độ chơi">
          <button
            type="button"
            role="radio"
            aria-checked={selectedMode === 'survival'}
            onClick={() => onSelectMode('survival')}
            className={`group text-left rounded-lg border p-4 transition-colors cursor-pointer ${
              selectedMode === 'survival'
                ? 'border-[#ffc857] bg-[#1a2844]'
                : 'border-[#2b3b58] bg-[#121c32] hover:border-[#4b638f] hover:bg-[#16223c]'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2.5">
                <span
                  className={`flex h-9 w-9 items-center justify-center rounded-md border ${
                    selectedMode === 'survival'
                      ? 'border-[#ffc857]/60 bg-[#ffc857]/15 text-[#ffc857]'
                      : 'border-[#334666] bg-[#192642] text-[#94a3b8]'
                  }`}
                >
                  <Shield className="w-5 h-5" />
                </span>
                <div>
                  <div className="font-display text-lg font-bold text-[#f8fafc] tracking-wide">
                    SURVIVAL
                  </div>
                  <div className="text-xs font-medium text-[#ffc857]">Xây dựng &amp; Phòng thủ</div>
                </div>
              </div>
              {hasSurvivalSave && (
                <span className="rounded border border-[#39ff55]/40 bg-[#39ff55]/10 px-2 py-0.5 text-[11px] font-semibold text-[#86efac]">
                  Có bản lưu
                </span>
              )}
            </div>
            <p className="text-xs sm:text-[13px] text-[#cbd5e1] leading-snug">
              Khai thác đồng &amp; chì trên bản đồ 64×64, kéo dây điện từ tuabin gió, nâng cấp 12 loại turret 3D chống 45–60 đợt quái và Boss.
            </p>
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={selectedMode === 'attack'}
            onClick={() => onSelectMode('attack')}
            className={`group text-left rounded-lg border p-4 transition-colors cursor-pointer ${
              selectedMode === 'attack'
                ? 'border-[#38bdf8] bg-[#152844]'
                : 'border-[#2b3b58] bg-[#121c32] hover:border-[#4b638f] hover:bg-[#16223c]'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2.5">
                <span
                  className={`flex h-9 w-9 items-center justify-center rounded-md border ${
                    selectedMode === 'attack'
                      ? 'border-[#38bdf8]/60 bg-[#38bdf8]/15 text-[#38bdf8]'
                      : 'border-[#334666] bg-[#192642] text-[#94a3b8]'
                  }`}
                >
                  <Crosshair className="w-5 h-5" />
                </span>
                <div>
                  <div className="font-display text-lg font-bold text-[#f8fafc] tracking-wide">
                    ATTACK
                  </div>
                  <div className="text-xs font-medium text-[#38bdf8]">Tấn công Core địch</div>
                </div>
              </div>
              {hasAttackSave && (
                <span className="rounded border border-[#39ff55]/40 bg-[#39ff55]/10 px-2 py-0.5 text-[11px] font-semibold text-[#86efac]">
                  Có bản lưu
                </span>
              )}
            </div>
            <p className="text-xs sm:text-[13px] text-[#cbd5e1] leading-snug">
              Chiến trường 50×50 với 3 nhà máy Ground Factory, sản xuất Bront &amp; Varkon, khoanh vùng điều khiển quân phá tháp T1–T3 và Core đỏ.
            </p>
          </button>
        </div>

        {/* Primary Launch Controls */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={() => onStart(selectedMode, false)}
            className={`flex items-center justify-center gap-2 rounded-lg px-7 py-3.5 font-display text-base font-bold tracking-wide text-[#090d16] transition-transform active:scale-[0.99] cursor-pointer ${
              selectedMode === 'attack'
                ? 'bg-[#38bdf8] hover:bg-[#5ccbfa]'
                : 'bg-[#ffc857] hover:bg-[#ffd57a]'
            }`}
          >
            <Play className="w-4 h-4 fill-current" />
            <span>{selectedMode === 'survival' ? 'Chơi Survival' : 'Vào nhiệm vụ Attack'}</span>
            <ChevronRight className="w-4 h-4" />
          </button>

          {canContinue && (
            <button
              type="button"
              onClick={() => onStart(selectedMode, true)}
              className="flex items-center justify-center gap-2 rounded-lg border border-[#3c547a] bg-[#16233b] px-5 py-3.5 text-sm font-semibold text-[#e2e8f0] hover:bg-[#1e2e4c] cursor-pointer"
            >
              <RotateCcw className="w-4 h-4 text-[#86efac]" />
              <span>Tiếp tục bản lưu</span>
            </button>
          )}
        </div>

        {/* Compact Control Hints */}
        <div className="mt-5 pt-4 border-t border-[#22314c] flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-xs text-[#94a3b8]">
          <span>
            <strong className="text-[#e2e8f0]">Chuột / Chạm:</strong> Đặt công trình &amp; chọn unit
          </span>
          <span>
            <strong className="text-[#e2e8f0]">Kéo chuột:</strong> Di chuyển bản đồ / Kéo dây điện / Khoanh unit
          </span>
          <span>
            <strong className="text-[#e2e8f0]">Cuộn chuột:</strong> Thu phóng
          </span>
          <span>
            <strong className="text-[#e2e8f0]">P / Esc:</strong> Tạm dừng
          </span>
        </div>
      </div>
    </div>
  );
}
