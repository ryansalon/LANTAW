export type GlobalShortcutAction =
  | 'search'
  | 'alerts'
  | 'reset'
  | 'fullscreen'
  | 'toggle_hud'
  | 'shortcuts'
  | 'escape';

export interface GlobalShortcutEvent {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  isComposing?: boolean;
  targetTagName?: string;
  isContentEditable?: boolean;
}

const EDITABLE_TAG_NAMES = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

function isEditableTarget(event: GlobalShortcutEvent): boolean {
  if (event.isContentEditable) return true;
  if (!event.targetTagName) return false;
  return EDITABLE_TAG_NAMES.has(event.targetTagName.toUpperCase());
}

/**
 * Pure matcher for LANTAW's global keyboard shortcuts.
 * Keeps Spotlight search (Ctrl/Cmd+F) and Escape active inside editable fields,
 * while suppressing single-key shortcuts during text input, Alt combos, or IME composition.
 */
export function matchGlobalShortcut(
  event: GlobalShortcutEvent,
): GlobalShortcutAction | null {
  if (event.isComposing || event.altKey) return null;

  const lowerKey = event.key.toLowerCase();

  if ((event.ctrlKey || event.metaKey) && !event.shiftKey && lowerKey === 'f') {
    return 'search';
  }

  if (event.ctrlKey || event.metaKey) return null;

  if (event.key === 'Escape') {
    return 'escape';
  }

  if (isEditableTarget(event)) return null;

  if (lowerKey === 'i') return 'alerts';
  if (lowerKey === 'r') return 'reset';
  if (lowerKey === 'f') return 'fullscreen';
  if (lowerKey === 'h') return 'toggle_hud';
  if (event.key === '?' || (event.key === '/' && event.shiftKey)) {
    return 'shortcuts';
  }

  return null;
}
