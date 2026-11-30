import { useEffect, useRef, useState } from 'react';
import { BuildDock } from './components/BuildDock.tsx';
import { BottomInspectPanels, GameModals } from './components/GameModals.tsx';
import { HudOverlay } from './components/HudOverlay.tsx';
import { ModeLauncher } from './components/ModeLauncher.tsx';
import { FeeteamEngine } from './game/engine.ts';
import type { GameMode, HudSnapshot } from './game/types.ts';

export default function App() {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvas2dRef = useRef<HTMLCanvasElement | null>(null);
  const canvas3dRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<FeeteamEngine | null>(null);

  const [snap, setSnap] = useState<HudSnapshot | null>(null);
  const [selectedMode, setSelectedMode] = useState<GameMode>('survival');
  const [showTribePicker, setShowTribePicker] = useState(false);
  const [showTurretPicker, setShowTurretPicker] = useState(false);
  const [showOwnerModal, setShowOwnerModal] = useState(false);

  useEffect(() => {
    const scrollEl = scrollRef.current;
    const wrapEl = wrapRef.current;
    const canvas2d = canvas2dRef.current;
    const canvas3d = canvas3dRef.current;
    if (!scrollEl || !wrapEl || !canvas2d || !canvas3d) return;

    const engine = new FeeteamEngine((nextSnap) => {
      setSnap(nextSnap);
    });
    engineRef.current = engine;
    engine.mount({ scrollEl, wrapEl, canvas2d, canvas3d });

    const params = new URLSearchParams(window.location.search);
    const paramMode = params.get('mode') === 'attack' ? 'attack' : 'survival';
    const autostart = params.get('autostart') === '1';
    setSelectedMode(paramMode);
    if (autostart) {
      engine.startMode(paramMode, true, false);
    } else if (paramMode === 'attack') {
      engine.startMode('attack', false, false);
    }

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');
      if (inInput) return;

      const engine = engineRef.current;
      if (!engine || !snap) return;

      if (snap.phase === 'menu' && (e.code === 'Enter' || e.code === 'Space')) {
        if (target?.tagName === 'BUTTON') return;
        e.preventDefault();
        engine.startMode(selectedMode, true, false);
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (showTribePicker) {
          setShowTribePicker(false);
          return;
        }
        if (showTurretPicker) {
          setShowTurretPicker(false);
          return;
        }
        if (showOwnerModal) {
          setShowOwnerModal(false);
          return;
        }
        if (snap.turretInspect) {
          engine.closeTurretInspect();
          return;
        }
        if (snap.factoryInspect) {
          engine.closeFactoryPanel();
          return;
        }
        if (snap.phase === 'play') {
          e.preventDefault();
          engine.togglePause();
        }
        return;
      }

      if (e.code === 'KeyM') {
        engine.toggleSound();
      } else if (e.code === 'KeyZ' && snap.phase === 'play') {
        engine.zoomReset();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [snap, selectedMode, showTribePicker, showTurretPicker, showOwnerModal]);

  const handleModePreview = (mode: GameMode) => {
    setSelectedMode(mode);
    engineRef.current?.startMode(mode, false, false);
  };

  const handleStart = (mode: GameMode, continueSave: boolean) => {
    setSelectedMode(mode);
    engineRef.current?.startMode(mode, true, continueSave);
  };

  const handleBackToMenu = () => {
    setShowTribePicker(false);
    setShowTurretPicker(false);
    setShowOwnerModal(false);
    engineRef.current?.enterTitleState();
  };

  const hasSurvivalSave = FeeteamEngine.checkSaveExists('survival');
  const hasAttackSave = FeeteamEngine.checkSaveExists('attack');

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0a0f1c]">
      {/* Scrollable Map Viewport */}
      <div
        ref={scrollRef}
        id="sc"
        className="game-scroll absolute inset-0 overflow-auto touch-pan-x touch-pan-y"
        style={{ background: '#0b1120' }}
      >
        <div ref={wrapRef} id="mapWrap" className="relative">
          <canvas ref={canvas2dRef} className="block cursor-crosshair" />
          <canvas
            ref={canvas3dRef}
            className="pointer-events-none absolute top-0 left-0"
          />
        </div>
      </div>

      {/* Mode Launcher / Title Screen */}
      {snap && snap.phase === 'menu' && (
        <ModeLauncher
          selectedMode={selectedMode}
          hasSurvivalSave={hasSurvivalSave}
          hasAttackSave={hasAttackSave}
          onSelectMode={handleModePreview}
          onStart={handleStart}
        />
      )}

      {/* Active Gameplay HUD & Docks */}
      {snap && snap.phase !== 'menu' && (
        <>
          <HudOverlay
            snap={snap}
            onToggleSound={() => engineRef.current?.toggleSound()}
            onTogglePause={() => engineRef.current?.togglePause()}
            onBackToMenu={handleBackToMenu}
          />

          <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col items-center gap-2 p-2 pb-[max(8px,env(safe-area-inset-bottom))]">
            <BottomInspectPanels
              snap={snap}
              unitDefs={engineRef.current?.getUnitDefs() ?? {}}
              onCloseTurretInspect={() => engineRef.current?.closeTurretInspect()}
              onUpgradeTurret={(x, y) => engineRef.current?.upgradeTurret(x, y)}
              onCloseFactoryInspect={() => engineRef.current?.closeFactoryPanel()}
              onSelectFactoryUnitType={(x, y, ut) =>
                engineRef.current?.selectFactoryUnitType(x, y, ut)
              }
              onStartUnitBuild={(x, y) => engineRef.current?.startUnitBuild(x, y)}
              onIssueUnitCommand={(cmd) => engineRef.current?.setPendingUnitCommand(cmd)}
            />

            <BuildDock
              snap={snap}
              onSelectTool={(k) => engineRef.current?.selectTool(k)}
              onOpenTribePicker={() => setShowTribePicker(true)}
              onOpenTurretPicker={() => setShowTurretPicker(true)}
              onUndo={() => engineRef.current?.undo()}
              onCycleDifficulty={() => engineRef.current?.cycleDifficulty()}
              onSave={() => engineRef.current?.save(false)}
              onCycleSpeed={() => engineRef.current?.cycleSpeed()}
              onZoomDelta={(d) => engineRef.current?.zoomDelta(d)}
              onZoomReset={() => engineRef.current?.zoomReset()}
              onSkipWave={() => engineRef.current?.skipWave()}
              onCycleOverlay={() => engineRef.current?.cycleOverlay()}
              onOpenOwnerModal={() => setShowOwnerModal(true)}
              onToggleOwnerOff={() => engineRef.current?.toggleOwnerOff()}
              onSelectAllUnits={() => engineRef.current?.selectAllUnits()}
              onAttackEnemyCore={() => engineRef.current?.issueAllAttackEnemyCore()}
              onJumpEnemyBase={() => engineRef.current?.jumpTo(44, 25)}
              onJumpPlayerBase={() => engineRef.current?.jumpTo(5, 25)}
            />
          </div>

          <GameModals
            snap={snap}
            showTribePicker={showTribePicker}
            showTurretPicker={showTurretPicker}
            showOwnerModal={showOwnerModal}
            onCloseTribePicker={() => setShowTribePicker(false)}
            onCloseTurretPicker={() => setShowTurretPicker(false)}
            onCloseOwnerModal={() => setShowOwnerModal(false)}
            onSelectTribe={(r) => engineRef.current?.selectTribe(r)}
            onSelectTurret={(k) => engineRef.current?.selectTurret(k)}
            onSubmitOwnerCode={(code) => engineRef.current?.submitOwnerCode(code) ?? false}
            onResume={() => engineRef.current?.togglePause()}
            onRestart={() => engineRef.current?.restart()}
            onBackToMenu={handleBackToMenu}
          />
        </>
      )}
    </div>
  );
}
