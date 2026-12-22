import { useEffect } from 'react';
import { BottomHud } from './components/BottomHud';
import { LeftLayerRail } from './components/LeftLayerRail';
import { MapViewport } from './components/MapViewport';
import { RightToolDock } from './components/RightToolDock';
import { SpotlightSearch } from './components/SpotlightSearch';
import { TopHudBar } from './components/TopHudBar';
import { TwinProvider, useTwinStore } from './state/useTwinStore';

function AppShell() {
  const { activeDrawer, setActiveDrawer } = useTwinStore();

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
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setActiveDrawer]);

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
