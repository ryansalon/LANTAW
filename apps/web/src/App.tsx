import { useEffect } from 'react';
import { BottomHud } from './components/BottomHud';
import { LeftLayerRail } from './components/LeftLayerRail';
import { LiveWeatherHudControls } from './components/LiveWeatherHudControls';
import { MapViewport } from './components/MapViewport';
import { RightToolDock } from './components/RightToolDock';
import { ShortcutsModal } from './components/ShortcutsModal';
import { SpotlightSearch } from './components/SpotlightSearch';
import { TopHudBar } from './components/TopHudBar';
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
    mapControllerRef,
    setActiveDrawer,
    setShortcutsOpen,
    shortcutsOpen,
    toggleDrawer,
  ]);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#04040a] text-[#f5f0e0]">
      <MapViewport />
      <TopHudBar />
      <LeftLayerRail />
      <RightToolDock />
      <LiveWeatherHudControls />
      <BottomHud />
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
