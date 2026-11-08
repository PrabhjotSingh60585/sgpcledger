'use client';

import React, { createContext, useContext, useEffect, useCallback, useState, ReactNode } from 'react';

/**
 * Immersive ("Slide Full Screen") mode.
 *
 * Every dashboard module (a "slide") is rendered inside the dashboard layout, so
 * one toggle here expands the CURRENT slide edge-to-edge across ALL slides at
 * once - no per-page wiring is required.
 *
 * Activation paths (all funnel into this single state):
 *   1. Header "Slide Full Screen" maximize button
 *   2. User menu -> Slide Full Screen
 *   3. Keyboard: Alt+F toggles, Esc exits (Esc is ignored while a dialog,
 *      dropdown or text field is focused so those keep their own behaviour)
 *   4. Desktop engine / native menu via window events
 *      'sgpc-immersive-toggle' | 'sgpc-immersive-enter' | 'sgpc-immersive-exit'
 *
 * The state is mirrored onto <html data-sgpc-immersive="1"> and broadcast as an
 * 'sgpc-immersive-change' DOM event, mirroring the existing
 * data-sgpc-fullscreen / 'sgpc-fullscreen-change' contract used by the Electron
 * engine and by the edge-to-edge rules in globals.css.
 */
export interface ImmersiveModeContextType {
  isImmersive: boolean;
  setImmersive: (value: boolean) => void;
  toggleImmersive: () => void;
  enterImmersive: () => void;
  exitImmersive: () => void;
}

const ImmersiveModeContext = createContext<ImmersiveModeContextType | undefined>(undefined);

/** Mirrors the mode onto <html> and notifies every listener (engine + CSS). */
function applyImmersiveMarker(isImmersive: boolean) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (isImmersive) {
    root.dataset.sgpcImmersive = '1';
  } else {
    delete root.dataset.sgpcImmersive;
  }
  document.dispatchEvent(new CustomEvent('sgpc-immersive-change', { detail: { isImmersive } }));
}

/** True while a Radix overlay is open, so Esc must close that overlay first. */
function hasOpenOverlay(): boolean {
  if (typeof document === 'undefined') return false;
  return !!document.querySelector(
    '[role="dialog"][data-state="open"], ' +
    '[role="alertdialog"][data-state="open"], ' +
    '[role="menu"][data-state="open"], ' +
    '[role="listbox"][data-state="open"], ' +
    '[data-radix-popper-content-wrapper]'
  );
}

export function ImmersiveModeProvider({ children }: { children: ReactNode }) {
  // Slide toggle is permanently blocked to prevent app freezing and navigation loss
  const [isImmersive] = useState(false);

  const setImmersive = useCallback((_value: boolean) => {
    applyImmersiveMarker(false);
  }, []);

  const toggleImmersive = useCallback(() => {
    applyImmersiveMarker(false);
  }, []);

  const enterImmersive = useCallback(() => setImmersive(false), [setImmersive]);
  const exitImmersive = useCallback(() => setImmersive(false), [setImmersive]);

  useEffect(() => {
    applyImmersiveMarker(false);
  }, []);

  // Desktop engine / native menu bridge
  useEffect(() => {
    const handleToggle = () => toggleImmersive();
    const handleEnter = () => enterImmersive();
    const handleExit = () => exitImmersive();
    window.addEventListener('sgpc-immersive-toggle', handleToggle);
    window.addEventListener('sgpc-immersive-enter', handleEnter);
    window.addEventListener('sgpc-immersive-exit', handleExit);
    return () => {
      window.removeEventListener('sgpc-immersive-toggle', handleToggle);
      window.removeEventListener('sgpc-immersive-enter', handleEnter);
      window.removeEventListener('sgpc-immersive-exit', handleExit);
    };
  }, [toggleImmersive, enterImmersive, exitImmersive]);

  // Never leave the marker behind when the shell unmounts (logout / navigation away)
  useEffect(() => () => {
    if (typeof document !== 'undefined') delete document.documentElement.dataset.sgpcImmersive;
  }, []);

  return (
    <ImmersiveModeContext.Provider
      value={{ isImmersive, setImmersive, toggleImmersive, enterImmersive, exitImmersive }}
    >
      {children}
    </ImmersiveModeContext.Provider>
  );
}

export function useImmersiveMode(): ImmersiveModeContextType {
  const context = useContext(ImmersiveModeContext);
  if (!context) {
    // Safe no-op fallback for trees rendered outside the dashboard shell
    return {
      isImmersive: false,
      setImmersive: () => {},
      toggleImmersive: () => {},
      enterImmersive: () => {},
      exitImmersive: () => {},
    };
  }
  return context;
}
