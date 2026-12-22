import { BottomHud } from './components/BottomHud';
import { LeftLayerRail } from './components/LeftLayerRail';
import { MapViewport } from './components/MapViewport';
import { RightToolDock } from './components/RightToolDock';
import { TopHudBar } from './components/TopHudBar';
import { TwinProvider } from './state/useTwinStore';

export function App() {
  return (
    <TwinProvider>
      <main className="relative h-screen w-screen overflow-hidden bg-[#04040a] text-[#f5f0e0]">
        <MapViewport />
        <TopHudBar />
        <LeftLayerRail />
        <RightToolDock />
        <BottomHud />
      </main>
    </TwinProvider>
  );
}

export default App;
