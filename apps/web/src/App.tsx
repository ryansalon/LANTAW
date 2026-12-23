import { Eye } from 'lucide-react';
import { useEffect } from 'react';
import { BootLoaderOverlay } from './components/BootLoaderOverlay';
import { BottomHud } from './components/BottomHud';
import { LeftLayerRail } from './components/LeftLayerRail';
import { LiveWeatherHudControls } from './components/LiveWeatherHudControls';
import { MapLegendStrip } from './components/MapLegendStrip';
import { MapViewport } from './components/MapViewport';
import { RightToolDock } from './components/RightToolDock';
import { ShortcutsModal } from './components/ShortcutsModal';
import { SpotlightSearch } from './components/SpotlightSearch';
import { TopHudBar } from './components/TopHudBar';
import { WelcomeQuickStart } from './components/WelcomeQuickStart';
import { useTelemetryFeeds } from './hooks/useTelemetryFeeds';
import { matchGlobalShortcut } from './lib/shortcuts';
import { TwinProvider, useTwinStore } from './state/useTwinStore';

function toggleFullscreen(): void {
  if (typeof document === 'undefined') return;
  if (document.fullscreenElement) {
    void document.exitFullscreen?.().catch(() => {});
  } else {
    void document.documentElement.requestFullscreen?.().catch(() => {});
  }
}

function AppShell() {
  const {
    activeDrawer,
    setActiveDrawer,
    toggleDrawer,
    shortcutsOpen,
    setShortcutsOpen,
    hudHidden,
    setHudHidden,
    introPhase,
    mapControllerRef,
  } = useTwinStore();
  useTelemetryFeeds();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target instanceof HTMLElement ? event.target : null;
      const action = matchGlobalShortcut({
        key: event.key,
        ctrlKey: event.ctrlKey,
        metaKey: event.metaKey,
        altKey: event.altKey,
        shiftKey: event.shiftKey,
        isComposing: event.isComposing,
        targetTagName: target?.tagName,
        isContentEditable: target?.isContentEditable,
      });
      if (!action) return;

      switch (action) {
        case 'search':
          event.preventDefault();
          setShortcutsOpen(false);
          setActiveDrawer('search');
          break;
        case 'alerts':
          event.preventDefault();
          setShortcutsOpen(false);
          toggleDrawer('alerts');
          break;
        case 'reset':
          event.preventDefault();
          mapControllerRef.current?.resetIslandView();
          break;
        case 'fullscreen':
          event.preventDefault();
          toggleFullscreen();
          break;
        case 'toggle_hud':
          event.preventDefault();
          setHudHidden(!hudHidden);
          break;
        case 'shortcuts':
          event.preventDefault();
          setShortcutsOpen(!shortcutsOpen);
          break;
        case 'escape':
          if (shortcutsOpen) {
            event.preventDefault();
            setShortcutsOpen(false);
          } else if (activeDrawer) {
            event.preventDefault();
            setActiveDrawer(null);
          }
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeDrawer,
    hudHidden,
    mapControllerRef,
    setActiveDrawer,
    setHudHidden,
    setShortcutsOpen,
    shortcutsOpen,
    toggleDrawer,
  ]);

  const showMainHud = !hudHidden && introPhase === 'complete';

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#04040a] text-[#f5f0e0]">
      <MapViewport />
      <BootLoaderOverlay />
      {showMainHud && (
        <div className="lantaw-hud-reveal">
          <TopHudBar />
          <LeftLayerRail />
          <RightToolDock />
          <MapLegendStrip />
          <WelcomeQuickStart />
          <LiveWeatherHudControls />
          <BottomHud />
        </div>
      )}
      {hudHidden && introPhase === 'complete' && (
        <button
          type="button"
          onClick={() => setHudHidden(false)}
          aria-label="Show HUD panels"
          className="lantaw-glass font-mono-hud fixed bottom-4 right-4 z-40 inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[rgba(212,175,55,0.42)] px-3 py-1.5 text-[10px] font-semibold tracking-[0.14em] text-[#f0d060] transition-colors hover:border-[#f0d060] hover:bg-[rgba(212,175,55,0.16)]"
        >
          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
          <span>SHOW HUD · H</span>
        </button>
      )}
      {activeDrawer === 'search' && <SpotlightSearch />}
      {shortcutsOpen && <ShortcutsModal />}
    </main>
  );
}

export function App() {
  return (
    <TwinProvider>
      <AppShell />
    </TwinProvider>
  );
}

export default App;
