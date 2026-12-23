import { Keyboard, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useTwinStore } from '../state/useTwinStore';

interface ShortcutEntry {
  keys: readonly string[];
  description: string;
  scope?: string;
}

const GLOBAL_SHORTCUTS: readonly ShortcutEntry[] = [
  {
    keys: ['Ctrl', 'F'],
    scope: 'or Cmd+F',
    description: 'Open Spotlight Search for barangays, facilities, presets, or coordinates.',
  },
  {
    keys: ['I'],
    description: 'Toggle the Live Alerts drawer for seismic, weather, thermal, and volcano feeds.',
  },
  {
    keys: ['R'],
    description: 'Reset the camera to the Camiguin Island home view.',
  },
  {
    keys: ['F'],
    description: 'Toggle browser fullscreen mode.',
  },
  {
    keys: ['H'],
    description: 'Toggle Clean Presentation Mode (hide or show HUD panels).',
  },
  {
    keys: ['?'],
    description: 'Open or close this keyboard shortcuts reference.',
  },
  {
    keys: ['Esc'],
    description: 'Dismiss this dialog or close the active right-side drawer.',
  },
];

export function ShortcutsModal() {
  const { setShortcutsOpen } = useTwinStore();
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    closeButtonRef.current?.focus();
  }, []);

  const handleClose = () => {
    setShortcutsOpen(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Keyboard shortcuts"
      onClick={handleClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#04040a]/62 px-4 backdrop-blur-sm"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className="lantaw-glass-elevated lantaw-enter-modal flex w-full max-w-[490px] flex-col overflow-hidden rounded-2xl border border-[rgba(212,175,55,0.44)]"
      >
        <div className="flex items-center justify-between border-b border-[rgba(212,175,55,0.2)] px-4 py-3">
          <div className="flex items-center gap-2">
            <Keyboard className="h-4 w-4 text-[#d4af37]" strokeWidth={1.8} />
            <h2 className="font-mono-hud text-[11px] font-semibold tracking-[0.22em] text-[#f0d060]">
              KEYBOARD SHORTCUTS
            </h2>
            <span className="font-mono-hud rounded border border-[rgba(0,229,255,0.3)] bg-[rgba(0,229,255,0.08)] px-1.5 py-0.5 text-[8px] tracking-[0.14em] text-[#00e5ff]">
              HUD
            </span>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={handleClose}
            aria-label="Close keyboard shortcuts"
            className="flex h-6 w-6 cursor-pointer items-center justify-center rounded text-[#9b978e] transition-colors hover:bg-[rgba(245,240,224,0.08)] hover:text-[#f5f0e0]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <ul className="divide-y divide-[rgba(245,240,224,0.07)] px-4 py-2">
          {GLOBAL_SHORTCUTS.map((entry) => (
            <li
              key={entry.keys.join('+')}
              className="flex items-center justify-between gap-4 py-2.5"
            >
              <p className="text-[12.5px] leading-snug text-[#e8e6e0]">
                {entry.description}
              </p>
              <div className="flex shrink-0 items-center gap-1">
                {entry.keys.map((keyLabel, idx) => (
                  <span key={keyLabel} className="inline-flex items-center gap-1">
                    {idx > 0 && (
                      <span className="font-mono-hud text-[9px] text-[#9b978e]">
                        +
                      </span>
                    )}
                    <kbd className="font-mono-hud min-w-[24px] rounded border border-[rgba(212,175,55,0.42)] bg-[rgba(4,4,10,0.72)] px-1.5 py-0.5 text-center text-[10px] font-semibold tracking-[0.06em] text-[#f0d060] shadow-[inset_0_-1px_0_rgba(212,175,55,0.28)]">
                      {keyLabel}
                    </kbd>
                  </span>
                ))}
                {entry.scope && (
                  <span className="font-mono-hud ml-1 text-[9px] text-[#9b978e]">
                    {entry.scope}
                  </span>
                )}
              </div>
            </li>
          ))}
        </ul>

        <div className="font-mono-hud flex items-center justify-between border-t border-[rgba(212,175,55,0.16)] bg-[rgba(4,4,10,0.64)] px-4 py-2 text-[9px] tracking-[0.12em] text-[#9b978e]">
          <span>In Search: ↑↓ move · ↵ jump</span>
          <span className="text-[#00e5ff]/85">Click map to drop pin</span>
        </div>
      </div>
    </div>
  );
}
