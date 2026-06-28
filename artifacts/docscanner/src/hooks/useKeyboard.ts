import { useEffect } from 'react';

type KeyCombo = {
  key: string;
  ctrlCmd?: boolean;
  shift?: boolean;
  alt?: boolean;
};

export function useKeyboardShortcut(
  combo: KeyCombo,
  callback: (e: KeyboardEvent) => void,
  options: { preventDefault?: boolean; stopPropagation?: boolean } = { preventDefault: true }
) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const keyMatch = event.key.toLowerCase() === combo.key.toLowerCase();
      const ctrlCmdMatch = combo.ctrlCmd ? (event.ctrlKey || event.metaKey) : !(event.ctrlKey || event.metaKey);
      const shiftMatch = combo.shift ? event.shiftKey : !event.shiftKey;
      const altMatch = combo.alt ? event.altKey : !event.altKey;

      if (keyMatch && ctrlCmdMatch && shiftMatch && altMatch) {
        if (options.preventDefault) event.preventDefault();
        if (options.stopPropagation) event.stopPropagation();
        callback(event);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [combo, callback, options]);
}
