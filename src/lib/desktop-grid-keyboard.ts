const INTERACTIVE_GRID_TARGETS = 'input, textarea, select, button, a, [contenteditable="true"], [role="combobox"], [role="dialog"], [role="menu"]';

export function shouldHandleDesktopGridKeyboardTarget(
  target: { closest: (selector: string) => unknown } | null
): boolean {
  return !target?.closest(INTERACTIVE_GRID_TARGETS);
}

export function getNextDesktopGridRowIndex(
  key: string,
  currentIndex: number,
  rowCount: number,
  pageStep: number
): number | null {
  if (rowCount <= 0) return null;
  const current = currentIndex < 0 ? 0 : currentIndex;
  let next: number;

  switch (key) {
    case 'ArrowDown': next = currentIndex < 0 ? 0 : current + 1; break;
    case 'ArrowUp': next = currentIndex < 0 ? 0 : current - 1; break;
    case 'PageDown': next = current + Math.max(1, pageStep); break;
    case 'PageUp': next = current - Math.max(1, pageStep); break;
    case 'Home': next = 0; break;
    case 'End': next = rowCount - 1; break;
    default: return null;
  }

  return Math.max(0, Math.min(rowCount - 1, next));
}
