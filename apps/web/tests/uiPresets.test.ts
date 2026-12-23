import { describe, expect, it } from 'vitest';
import {
  detectActiveSituationPreset,
  getActiveLegendEntries,
  SITUATION_PRESETS,
} from '../src/lib/uiPresets';
import { ALL_LAYER_IDS, type LayerId } from '../src/lib/urlState';

describe('uiPresets', () => {
  it('defines valid LayerIds for every situation preset and detects exact matches', () => {
    const valid = new Set<LayerId>(ALL_LAYER_IDS);

    for (const preset of SITUATION_PRESETS) {
      expect(preset.layers.length).toBeGreaterThan(0);
      for (const id of preset.layers) {
        expect(valid.has(id)).toBe(true);
      }
      expect(detectActiveSituationPreset(new Set(preset.layers))).toBe(preset.id);
    }

    // Custom combination returns null
    expect(detectActiveSituationPreset(new Set<LayerId>(['flood', 'roads']))).toBeNull();
  });

  it('includes rain radar, wind, flood, landslide, and surge in typhoon preset', () => {
    const typhoon = SITUATION_PRESETS.find((p) => p.id === 'typhoon');
    expect(typhoon).toBeDefined();
    expect(typhoon?.layers).toContain('flood');
    expect(typhoon?.layers).toContain('landslide');
    expect(typhoon?.layers).toContain('storm_surge');
    expect(typhoon?.layers).toContain('weather_rain');
    expect(typhoon?.layers).toContain('weather_wind');
  });

  it('filters map legend entries strictly to currently active layers', () => {
    const active = new Set<LayerId>(['flood', 'volcanic', 'history_2001', 'terrain_3d']);
    const entries = getActiveLegendEntries(active);
    expect(entries.map((e) => e.id)).toEqual(['flood', 'volcanic', 'history_2001']);
    expect(getActiveLegendEntries(new Set<LayerId>(['terrain_3d']))).toEqual([]);
  });
});
