import { useEffect } from 'react';
import { BottomHud } from './components/BottomHud';
import { LeftLayerRail } from './components/LeftLayerRail';
import { MapViewport } from './components/MapViewport';
import { RightToolDock } from './components/RightToolDock';
import { SpotlightSearch } from './components/SpotlightSearch';
import { TopHudBar } from './components/TopHudBar';
import { useTelemetryFeeds } from './hooks/useTelemetryFeeds';
import { TwinProvider, useTwinStore } from './state/useTwinStore';

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}

function AppShell() {
  const { activeDrawer, setActiveDrawer, toggleDrawer } = useTwinStore();
  useTelemetryFeeds();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing) return;
      if (
        (event.ctrlKey || event.metaKey) &&
        !event.altKey &&
        !event.shiftKey &&
        event.key.toLowerCase() === 'f'
      ) {
        event.preventDefault();
        setActiveDrawer('search');
        return;
      }

      if (
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        !isEditableElement(event.target) &&
        event.key.toLowerCase() === 'i'
      ) {
        event.preventDefault();
        toggleDrawer('alerts');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setActiveDrawer, toggleDrawer]);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#04040a] text-[#f5f0e0]">
      <MapViewport />
      <TopHudBar />
      <LeftLayerRail />
      <RightToolDock />
      <BottomHud />
      {activeDrawer === 'search' && <SpotlightSearch />}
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
