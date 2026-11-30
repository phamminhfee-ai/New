import { useState, type FormEvent } from 'react';
import { X, Zap, ArrowUpCircle, Play, RotateCcw, LayoutGrid } from 'lucide-react';
import { FACTORY_DEFS, TLIST, newInfo, turInfo } from '../game/config.ts';
import type { HudSnapshot, UnitDef } from '../game/types.ts';
import { unitGroupAllowed } from '../game/unitsLogic.ts';

interface GameModalsProps {
  snap: HudSnapshot;
  unitDefs: Record<string, UnitDef>;
  showTribePicker: boolean;
  showTurretPicker: boolean;
  showOwnerModal: boolean;
  onCloseTribePicker: () => void;
  onCloseTurretPicker: () => void;
  onCloseOwnerModal: () => void;
  onSelectTribe: (r: number) => void;
  onSelectTurret: (k: string) => void;
  onSubmitOwnerCode: (code: string) => boolean;
  onResume: () => void;
  onRestart: () => void;
  onBackToMenu: () => void;
  onCloseTurretInspect: () => void;
  onUpgradeTurret: (x: number, y: number) => void;
  onCloseFactoryInspect: () => void;
  onSelectFactoryUnitType: (x: number, y: number, unitType: string) => void;
  onStartUnitBuild: (x: number, y: number) => void;
  onIssueUnitCommand: (cmd: 'move' | 'attack' | 'protect' | 'follow' | 'return') => void;
}

export function BottomInspectPanels({
  snap,
  unitDefs,
  onCloseTurretInspect,
  onUpgradeTurret,
  onCloseFactoryInspect,
  onSelectFactoryUnitType,
  onStartUnitBuild,
  onIssueUnitCommand,
}: Pick<
  GameModalsProps,
  | 'snap'
  | 'unitDefs'
  | 'onCloseTurretInspect'
  | 'onUpgradeTurret'
  | 'onCloseFactoryInspect'
  | 'onSelectFactoryUnitType'
  | 'onStartUnitBuild'
  | 'onIssueUnitCommand'
>) {
  return (
    <>
      {/* Selected Units Command Bar */}
      {snap.phase === 'play' && !snap.paused && snap.selectedUnits.length > 0 && !snap.factoryInspect && (
        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 rounded-xl border border-[#38bdf8]/60 bg-[#0e1628]/95 px-3 py-2 shadow-2xl max-w-[96vw]">
          <div className="w-full text-center text-xs font-semibold text-[#e2e8f0]">
            Đang chọn <span className="font-mono-num text-[#38bdf8]">{snap.selectedUnits.length}</span> unit:{' '}
            {snap.selectedUnits.slice(0, 4).map((u) => `${u.icon} ${u.name}`).join(', ')}
            {snap.selectedUnits.length > 4 ? ` +${snap.selectedUnits.length - 4}` : ''}
          </div>
          {(
            [
              ['move', '↗️ Di chuyển'],
              ['attack', '🎯 Tấn công'],
              ['protect', '🛡️ Bảo vệ'],
              ['follow', '👥 Theo sau'],
              ['return', '🏠 Về Core'],
            ] as const
          ).map(([cmd, label]) => (
            <button
              key={cmd}
              type="button"
              onClick={() => onIssueUnitCommand(cmd)}
              className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                snap.pendingUnitCommand === cmd
                  ? 'border-[#ffc857] bg-[#3b2d12] text-[#ffc857]'
                  : 'border-[#324668] bg-[#16233b] text-[#e2e8f0] hover:border-[#38bdf8]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {/* Factory Production Panel */}
      {snap.phase === 'play' && snap.factoryInspect && (
        <div className="pointer-events-auto w-[min(460px,96vw)] rounded-xl border border-[#324668] bg-[#0e1628]/96 p-3.5 shadow-2xl">
          <div className="flex items-center justify-between mb-2">
            <div>
              <div className="font-display text-sm font-bold text-[#f8fafc]">
                {FACTORY_DEFS[snap.factoryInspect.factoryType].icon} {snap.factoryInspect.factoryName}
              </div>
              <div className="text-[11px] text-[#94a3b8]">
                {snap.factoryInspect.powered ? (
                  <span className="text-[#86efac]">⚡ Đã cấp điện</span>
                ) : (
                  <span className="text-[#ff536b]">⚡ Chưa nối điện (nối dây từ tuabin gió)</span>
                )}{' '}
                · Unit {snap.factoryInspect.unitCount}/{snap.factoryInspect.unitMax}
              </div>
            </div>
            <button
              type="button"
              onClick={onCloseFactoryInspect}
              aria-label="Đóng bảng Factory"
              className="flex h-7 w-7 items-center justify-center rounded border border-[#324668] bg-[#16233b] text-[#cbd5e1] hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2 mb-3">
            {Object.entries(unitDefs)
              .filter(([ut]) => unitGroupAllowed(snap.factoryInspect!.factoryType, ut, unitDefs))
              .map(([ut, d]) => {
                const chosen = snap.factoryInspect!.selectedUnitType === ut;
                return (
                  <button
                    key={ut}
                    type="button"
                    onClick={() => onSelectFactoryUnitType(snap.factoryInspect!.x, snap.factoryInspect!.y, ut)}
                    className={`flex flex-col items-center rounded-lg border p-2 text-center cursor-pointer ${
                      chosen
                        ? 'border-[#38bdf8] bg-[#1b2f4f] text-[#f8fafc]'
                        : 'border-[#273854] bg-[#131d33] text-[#cbd5e1] hover:border-[#415a85]'
                    }`}
                  >
                    <span className="text-lg leading-none mb-1">{d.icon}</span>
                    <span className="text-xs font-bold">{d.name}</span>
                    <span className="text-[10px] text-[#94a3b8]">{d.role}</span>
                  </button>
                );
              })}
          </div>

          {snap.factoryInspect.building ? (
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-[#e2e8f0]">
                <span>
                  Đang sản xuất {unitDefs[snap.factoryInspect.building.type]?.name ?? snap.factoryInspect.building.type}
                </span>
                <span className="font-mono-num font-bold text-[#38bdf8]">
                  {Math.round(snap.factoryInspect.building.progress * 100)}%
                </span>
              </div>
              <div className="h-2 w-full rounded bg-[#1b2842] overflow-hidden">
                <div
                  className="h-full bg-[#38bdf8] transition-all"
                  style={{ width: `${Math.round(snap.factoryInspect.building.progress * 100)}%` }}
                />
              </div>
            </div>
          ) : (
            <button
              type="button"
              disabled={
                !snap.factoryInspect.selectedUnitType ||
                snap.factoryInspect.unitCount >= snap.factoryInspect.unitMax
              }
              onClick={() => onStartUnitBuild(snap.factoryInspect!.x, snap.factoryInspect!.y)}
              className="w-full rounded-lg bg-[#2e7d52] py-2 text-xs font-bold text-white hover:bg-[#389462] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
            >
              {snap.factoryInspect.selectedUnitType
                ? `🔨 Xây dựng ${unitDefs[snap.factoryInspect.selectedUnitType]?.name ?? ''}`
                : 'Chọn loại unit ở trên để sản xuất'}
            </button>
          )}
        </div>
      )}

      {/* Turret Upgrade Inspector */}
      {snap.phase === 'play' && snap.turretInspect && (
        <div className="pointer-events-auto w-[min(370px,94vw)] rounded-xl border border-[#324668] bg-[#0e1628]/96 p-3.5 shadow-2xl">
          <div className="flex items-start justify-between gap-2 mb-2">
            <div>
              <div className="font-display text-sm font-bold text-[#f8fafc]">
                {snap.turretInspect.icon} {snap.turretInspect.name}{' '}
                <span className="text-[#ffc857]">
                  {'★'.repeat(snap.turretInspect.level)}
                  {'☆'.repeat(snap.turretInspect.maxLevel - snap.turretInspect.level)}
                </span>
              </div>
              <div className="text-[11px] mt-0.5 flex items-center gap-1.5">
                <Zap className="w-3 h-3 text-[#ffc857]" />
                {snap.turretInspect.on ? (
                  <span className="text-[#86efac]">Hoạt động bình thường</span>
                ) : !snap.turretInspect.wired ? (
                  <span className="text-[#ffc857]">Chưa nối dây điện từ Tuabin gió</span>
                ) : (
                  <span className="text-[#ff536b]">Quá tải tuabin (3 turret / tuabin)</span>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={onCloseTurretInspect}
              aria-label="Đóng bảng Turret"
              className="flex h-7 w-7 items-center justify-center rounded border border-[#324668] bg-[#16233b] text-[#cbd5e1] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2 rounded-lg border border-[#22314c] bg-[#131d33] p-2 text-center text-[11px] mb-2.5">
            <div>
              <div className="text-[#94a3b8]">Sát thương</div>
              <div className="font-mono-num font-bold text-[#f8fafc]">
                ×{snap.turretInspect.mults.d.toFixed(2)}
                {snap.turretInspect.nextMults && (
                  <span className="text-[#86efac]"> → ×{snap.turretInspect.nextMults.d.toFixed(2)}</span>
                )}
              </div>
            </div>
            <div>
              <div className="text-[#94a3b8]">Tầm bắn</div>
              <div className="font-mono-num font-bold text-[#f8fafc]">
                ×{snap.turretInspect.mults.r.toFixed(2)}
                {snap.turretInspect.nextMults && (
                  <span className="text-[#86efac]"> → ×{snap.turretInspect.nextMults.r.toFixed(2)}</span>
                )}
              </div>
            </div>
            <div>
              <div className="text-[#94a3b8]">Tốc độ</div>
              <div className="font-mono-num font-bold text-[#f8fafc]">
                ×{snap.turretInspect.mults.f.toFixed(2)}
                {snap.turretInspect.nextMults && (
                  <span className="text-[#86efac]"> → ×{snap.turretInspect.nextMults.f.toFixed(2)}</span>
                )}
              </div>
            </div>
          </div>

          {snap.turretInspect.nextCost ? (
            <button
              type="button"
              disabled={!snap.turretInspect.canAfford}
              onClick={() => onUpgradeTurret(snap.turretInspect!.x, snap.turretInspect!.y)}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#ffc857] py-2 text-xs font-bold text-[#090d16] hover:bg-[#ffd57a] disabled:opacity-45 cursor-pointer"
            >
              <ArrowUpCircle className="w-4 h-4" />
              <span>
                Nâng Cấp {snap.turretInspect.level + 1} ({snap.turretInspect.nextCost[0]}Cu{' '}
                {snap.turretInspect.nextCost[1]}Pb)
              </span>
            </button>
          ) : (
            <div className="text-center text-xs font-semibold text-[#ffc857]">Đã đạt cấp tối đa</div>
          )}
        </div>
      )}
    </>
  );
}

export function GameModals({
  snap,
  showTribePicker,
  showTurretPicker,
  showOwnerModal,
  onCloseTribePicker,
  onCloseTurretPicker,
  onCloseOwnerModal,
  onSelectTribe,
  onSelectTurret,
  onSubmitOwnerCode,
  onResume,
  onRestart,
  onBackToMenu,
}: Omit<
  GameModalsProps,
  | 'unitDefs'
  | 'onCloseTurretInspect'
  | 'onUpgradeTurret'
  | 'onCloseFactoryInspect'
  | 'onSelectFactoryUnitType'
  | 'onStartUnitBuild'
  | 'onIssueUnitCommand'
>) {
  const [ownerInput, setOwnerInput] = useState('');
  const [ownerErr, setOwnerErr] = useState('');

  const handleOwnerSubmit = (e: FormEvent) => {
    e.preventDefault();
    const ok = onSubmitOwnerCode(ownerInput);
    if (ok) {
      setOwnerErr('');
      setOwnerInput('');
      onCloseOwnerModal();
    } else {
      setOwnerErr('Mã Owner không chính xác');
    }
  };

  return (
    <>
      {/* Tribe Picker Modal */}
      {showTribePicker && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#060a14]/75 p-4">
          <div className="w-full max-w-sm rounded-xl border border-[#324668] bg-[#0e1628] p-4 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-base font-bold text-[#f8fafc]">Chọn tộc dân sinh sống</h2>
              <button
                type="button"
                onClick={onCloseTribePicker}
                aria-label="Đóng"
                className="flex h-7 w-7 items-center justify-center rounded border border-[#324668] bg-[#16233b] text-[#cbd5e1] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  onSelectTribe(0);
                  onCloseTribePicker();
                }}
                className={`w-full text-left rounded-lg border p-3 cursor-pointer ${
                  snap.tribe === 0
                    ? 'border-[#ffc857] bg-[#1e2d4a]'
                    : 'border-[#2a3b58] bg-[#131d33] hover:border-[#4b638f]'
                }`}
              >
                <div className="font-bold text-sm text-[#e2e8f0]">Kharon · Sống trên đất</div>
                <div className="text-xs text-[#94a3b8] mt-0.5">
                  Chịu tiếng ồn &amp; ô nhiễm tốt (ngưỡng 65 / 95). Xây dựng công nghiệp ổn định.
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  onSelectTribe(1);
                  onCloseTribePicker();
                }}
                className={`w-full text-left rounded-lg border p-3 cursor-pointer ${
                  snap.tribe === 1
                    ? 'border-[#38bdf8] bg-[#162b4a]'
                    : 'border-[#2a3b58] bg-[#131d33] hover:border-[#4b638f]'
                }`}
              >
                <div className="font-bold text-sm text-[#38bdf8]">Marivex · Sống trên nước</div>
                <div className="text-xs text-[#94a3b8] mt-0.5">
                  Tăng dân nhanh, nhận +25% hiệu suất điện từ Tuabin gió khi có nhà ở trên nước.
                </div>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Turret Picker Modal */}
      {showTurretPicker && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#060a14]/75 p-4">
          <div className="w-full max-w-2xl max-h-[82vh] flex flex-col rounded-xl border border-[#324668] bg-[#0e1628] p-4 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-base font-bold text-[#f8fafc]">
                Chọn loại Turret phòng thủ (12 mẫu 3D)
              </h2>
              <button
                type="button"
                onClick={onCloseTurretPicker}
                aria-label="Đóng"
                className="flex h-7 w-7 items-center justify-center rounded border border-[#324668] bg-[#16233b] text-[#cbd5e1] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="game-scroll overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2 pr-1">
              {TLIST.map((k) => {
                const [icon, name, cost] = turInfo(k);
                const selected = snap.tcur === k;
                const desc =
                  k === 't1'
                    ? 'Không cần điện · Bắn đa năng đất & không · Tầm 5.2 ô'
                    : k === 't2'
                      ? 'Cần điện · Pháo phòng không nổ lan 1.3 ô · Tầm 8 ô'
                      : newInfo(k);
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() => {
                      onSelectTurret(k);
                      onCloseTurretPicker();
                    }}
                    className={`flex items-start gap-2.5 rounded-lg border p-2.5 text-left cursor-pointer ${
                      selected
                        ? 'border-[#ffc857] bg-[#21304d]'
                        : 'border-[#253552] bg-[#131d33] hover:border-[#415a85]'
                    }`}
                  >
                    <span className="text-xl leading-none pt-0.5">{icon}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#f8fafc] truncate">{name}</span>
                        <span className="font-mono-num text-[11px] font-semibold text-[#ffc857] shrink-0">
                          {cost[0]}Cu · {cost[1]}Pb
                        </span>
                      </div>
                      <p className="text-[11px] text-[#94a3b8] mt-0.5 leading-snug">{desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Owner Code Modal */}
      {showOwnerModal && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#060a14]/75 p-4">
          <form
            onSubmit={handleOwnerSubmit}
            className="w-full max-w-xs rounded-xl border border-[#324668] bg-[#0e1628] p-4 shadow-2xl"
          >
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-sm font-bold text-[#f8fafc]">Nhập mã Owner</h2>
              <button
                type="button"
                onClick={onCloseOwnerModal}
                aria-label="Đóng"
                className="flex h-7 w-7 items-center justify-center rounded border border-[#324668] bg-[#16233b] text-[#cbd5e1] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="password"
              value={ownerInput}
              onChange={(e) => setOwnerInput(e.target.value)}
              placeholder="Nhập mã kích hoạt..."
              autoFocus
              className="w-full rounded-lg border border-[#324668] bg-[#131d33] px-3 py-2 text-sm text-[#f8fafc] outline-none focus:border-[#ffc857]"
            />
            {ownerErr && <div className="text-xs text-[#ff536b] mt-1.5">{ownerErr}</div>}
            <div className="flex justify-end gap-2 mt-3">
              <button
                type="button"
                onClick={onCloseOwnerModal}
                className="rounded-lg border border-[#324668] bg-[#16233b] px-3 py-1.5 text-xs font-semibold text-[#cbd5e1] cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#ffc857] px-4 py-1.5 text-xs font-bold text-[#090d16] cursor-pointer"
              >
                Xác nhận
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Pause Modal */}
      {snap.phase === 'play' && snap.paused && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#060a14]/75 p-4">
          <div className="w-full max-w-xs rounded-xl border border-[#324668] bg-[#0e1628] p-5 text-center shadow-2xl">
            <h2 className="font-display text-2xl font-bold text-[#f8fafc] mb-1">Tạm dừng</h2>
            <p className="text-xs text-[#94a3b8] mb-5">
              {snap.mode === 'survival' ? `Đang ở đợt ${snap.wave}/${snap.totalWaves}` : 'Nhiệm vụ Attack'}
            </p>
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={onResume}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#ffc857] py-2.5 text-sm font-bold text-[#090d16] hover:bg-[#ffd57a] cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Tiếp tục</span>
              </button>
              <button
                type="button"
                onClick={onRestart}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#324668] bg-[#16233b] py-2.5 text-sm font-semibold text-[#e2e8f0] hover:border-[#38bdf8] cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Chơi lại</span>
              </button>
              <button
                type="button"
                onClick={onBackToMenu}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#324668] bg-[#131d33] py-2.5 text-sm font-semibold text-[#cbd5e1] hover:text-white cursor-pointer"
              >
                <LayoutGrid className="w-4 h-4" />
                <span>Về màn hình chế độ</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* End-of-Run Outcome Overlay */}
      {snap.phase === 'over' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#060a14]/80 p-4">
          <div className="w-full max-w-md rounded-xl border border-[#324668] bg-[#0e1628] p-6 text-center shadow-2xl">
            <h2
              className={`font-display text-3xl font-bold mb-2 ${
                snap.win ? 'text-[#86efac]' : 'text-[#ff536b]'
              }`}
            >
              {snap.win ? 'Chiến thắng!' : 'Lõi đã sụp đổ'}
            </h2>
            <p className="text-sm text-[#cbd5e1] mb-5">
              {snap.mode === 'attack'
                ? snap.win
                  ? 'Bạn đã tiêu diệt hoàn toàn Core đỏ của địch!'
                  : 'Căn cứ phòng thủ của bạn đã thất thủ.'
                : snap.win
                  ? `Bạn đã giữ vững Core và hạ Boss ở đợt ${snap.totalWaves}.`
                  : `Bạn dừng bước ở đợt ${snap.wave}.`}
            </p>

            {/* 3 Stat Tiles */}
            <div className="grid grid-cols-3 gap-2.5 mb-5">
              <div className="rounded-lg border border-[#253552] bg-[#131d33] p-2.5">
                <div className="text-[11px] text-[#94a3b8]">
                  {snap.mode === 'attack' ? 'Core địch' : 'Đợt đạt'}
                </div>
                <div className="font-mono-num text-base font-bold text-[#f8fafc]">
                  {snap.mode === 'attack' ? `${snap.enemyCoreHp}` : `${snap.wave}/${snap.totalWaves}`}
                </div>
              </div>
              <div className="rounded-lg border border-[#253552] bg-[#131d33] p-2.5">
                <div className="text-[11px] text-[#94a3b8]">Mục tiêu hạ</div>
                <div className="font-mono-num text-base font-bold text-[#ffc857]">{snap.kills}</div>
              </div>
              <div className="rounded-lg border border-[#253552] bg-[#131d33] p-2.5">
                <div className="text-[11px] text-[#94a3b8]">Thời gian</div>
                <div className="font-mono-num text-base font-bold text-[#38bdf8]">{snap.elapsedSec}s</div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                data-start="true"
                onClick={onRestart}
                className="flex-1 flex items-center justify-center gap-2 rounded-lg bg-[#ffc857] py-3 text-sm font-bold text-[#090d16] hover:bg-[#ffd57a] cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Chơi lại</span>
              </button>
              <button
                type="button"
                onClick={onBackToMenu}
                className="flex-1 flex items-center justify-center gap-2 rounded-lg border border-[#324668] bg-[#16233b] py-3 text-sm font-semibold text-[#e2e8f0] hover:border-[#38bdf8] cursor-pointer"
              >
                <LayoutGrid className="w-4 h-4" />
                <span>Đổi chế độ</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
