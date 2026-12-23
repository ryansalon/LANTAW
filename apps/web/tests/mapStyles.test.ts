import { describe, expect, it } from 'vitest';
import {
  buildTwinBaseStyle,
  ESRI_CAMIGUIN_MAX_ZOOM,
} from '../src/lib/mapStyles';

describe('mapStyles Esri maxzoom safety', () => {
  it('caps all Esri basemap raster sources at z<=16 so z17-z18 zooms overzoom cleanly instead of showing placeholder tiles', () => {
    const style = buildTwinBaseStyle('sat');
    const sources = style.sources as Record<string, { type?: string; maxzoom?: number }>;

    expect(ESRI_CAMIGUIN_MAX_ZOOM).toBeLessThanOrEqual(16);
    expect(sources['basemap-sat']?.maxzoom).toBeLessThanOrEqual(16);
    expect(sources['basemap-civic']?.maxzoom).toBeLessThanOrEqual(16);
    expect(sources['basemap-night']?.maxzoom).toBeLessThanOrEqual(16);
    expect(sources['basemap-night-ref']?.maxzoom).toBeLessThanOrEqual(15);
  });
});
