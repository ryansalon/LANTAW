import { describe, expect, it } from 'vitest';
import {
  matchGlobalShortcut,
  type GlobalShortcutEvent,
} from '../src/lib/shortcuts';

function makeEvent(
  overrides: Partial<GlobalShortcutEvent> & { key: string },
): GlobalShortcutEvent {
  return {
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    isComposing: false,
    ...overrides,
  };
}

describe('matchGlobalShortcut', () => {
  it('matches Ctrl+F and Cmd+F to search, even inside editable elements', () => {
    expect(matchGlobalShortcut(makeEvent({ key: 'f', ctrlKey: true }))).toBe('search');
    expect(matchGlobalShortcut(makeEvent({ key: 'F', metaKey: true }))).toBe('search');
    expect(
      matchGlobalShortcut(
        makeEvent({ key: 'f', ctrlKey: true, targetTagName: 'INPUT' }),
      ),
    ).toBe('search');
    expect(
      matchGlobalShortcut(
        makeEvent({ key: 'f', metaKey: true, targetTagName: 'TEXTAREA' }),
      ),
    ).toBe('search');
    expect(
      matchGlobalShortcut(
        makeEvent({ key: 'f', ctrlKey: true, isContentEditable: true }),
      ),
    ).toBe('search');
  });

  it('does not hijack Ctrl+Shift+F or Cmd+Shift+F or other Ctrl/Meta combos', () => {
    expect(
      matchGlobalShortcut(makeEvent({ key: 'f', ctrlKey: true, shiftKey: true })),
    ).toBeNull();
    expect(
      matchGlobalShortcut(makeEvent({ key: 'r', ctrlKey: true })),
    ).toBeNull();
    expect(
      matchGlobalShortcut(makeEvent({ key: 'r', metaKey: true })),
    ).toBeNull();
    expect(
      matchGlobalShortcut(makeEvent({ key: 'i', ctrlKey: true })),
    ).toBeNull();
    expect(
      matchGlobalShortcut(makeEvent({ key: 'h', ctrlKey: true })),
    ).toBeNull();
    expect(
      matchGlobalShortcut(makeEvent({ key: 'h', metaKey: true })),
    ).toBeNull();
  });

  it('matches single-key shortcuts for alerts, reset, fullscreen, toggle_hud, shortcuts, and escape', () => {
    expect(matchGlobalShortcut(makeEvent({ key: 'i' }))).toBe('alerts');
    expect(matchGlobalShortcut(makeEvent({ key: 'I' }))).toBe('alerts');
    expect(matchGlobalShortcut(makeEvent({ key: 'r' }))).toBe('reset');
    expect(matchGlobalShortcut(makeEvent({ key: 'R' }))).toBe('reset');
    expect(matchGlobalShortcut(makeEvent({ key: 'f' }))).toBe('fullscreen');
    expect(matchGlobalShortcut(makeEvent({ key: 'F' }))).toBe('fullscreen');
    expect(matchGlobalShortcut(makeEvent({ key: 'h' }))).toBe('toggle_hud');
    expect(matchGlobalShortcut(makeEvent({ key: 'H' }))).toBe('toggle_hud');
    expect(matchGlobalShortcut(makeEvent({ key: '?' }))).toBe('shortcuts');
    expect(
      matchGlobalShortcut(makeEvent({ key: '?', shiftKey: true })),
    ).toBe('shortcuts');
    expect(
      matchGlobalShortcut(makeEvent({ key: '/', shiftKey: true })),
    ).toBe('shortcuts');
    expect(matchGlobalShortcut(makeEvent({ key: 'Escape' }))).toBe('escape');
  });

  it('ignores plain slash and unrelated keys', () => {
    expect(matchGlobalShortcut(makeEvent({ key: '/' }))).toBeNull();
    expect(matchGlobalShortcut(makeEvent({ key: 'k' }))).toBeNull();
    expect(matchGlobalShortcut(makeEvent({ key: 'Enter' }))).toBeNull();
  });

  it('ignores single-key shortcuts when focused in INPUT, TEXTAREA, SELECT, or contentEditable', () => {
    for (const targetTagName of ['INPUT', 'TEXTAREA', 'SELECT', 'input']) {
      for (const key of ['i', 'r', 'f', 'h', 'H', '?']) {
        expect(
          matchGlobalShortcut(makeEvent({ key, targetTagName })),
        ).toBeNull();
      }
      expect(
        matchGlobalShortcut(makeEvent({ key: 'Escape', targetTagName })),
      ).toBe('escape');
    }

    for (const key of ['i', 'r', 'f', 'h', '?']) {
      expect(
        matchGlobalShortcut(makeEvent({ key, isContentEditable: true })),
      ).toBeNull();
    }
    expect(
      matchGlobalShortcut(makeEvent({ key: 'Escape', isContentEditable: true })),
    ).toBe('escape');
  });

  it('returns null when IME composition is active or Alt is pressed', () => {
    expect(
      matchGlobalShortcut(makeEvent({ key: 'r', isComposing: true })),
    ).toBeNull();
    expect(
      matchGlobalShortcut(makeEvent({ key: 'f', ctrlKey: true, isComposing: true })),
    ).toBeNull();
    expect(
      matchGlobalShortcut(makeEvent({ key: 'Escape', isComposing: true })),
    ).toBeNull();
    expect(
      matchGlobalShortcut(makeEvent({ key: 'f', altKey: true })),
    ).toBeNull();
    expect(
      matchGlobalShortcut(makeEvent({ key: 'f', ctrlKey: true, altKey: true })),
    ).toBeNull();
    expect(
      matchGlobalShortcut(makeEvent({ key: '?', altKey: true })),
    ).toBeNull();
    expect(
      matchGlobalShortcut(makeEvent({ key: 'h', isComposing: true })),
    ).toBeNull();
    expect(
      matchGlobalShortcut(makeEvent({ key: 'h', altKey: true })),
    ).toBeNull();
  });
});
