'use client';

import * as React from 'react';

/**
 * SGPC Ledger — stable overlay portal layer
 * ─────────────────────────────────────────────────────────────────────────────
 * Every Radix overlay (dialogs, sheets, popovers, menus) is rendered into one
 * permanent `<div data-sgpc-portal-layer>` instead of `document.body`.
 *
 * Download anchors, print roots and scroll-lock shards are appended to and
 * removed from `<body>` outside React. When an overlay's node sits directly on
 * `<body>`, React's unmount removal can race with them and throw
 * "Failed to execute 'removeChild' on 'Node': The node to be removed is not a
 * child of this node." A dedicated layer that is never added or removed by any
 * other code keeps React's removal inside a container nobody else touches.
 */
const PORTAL_LAYER_ID = 'sgpc-portal-layer';

export function getPortalLayer(): HTMLElement | null {
  if (typeof document === 'undefined' || !document.body) return null;
  let layer = document.getElementById(PORTAL_LAYER_ID);
  if (!layer) {
    layer = document.createElement('div');
    layer.id = PORTAL_LAYER_ID;
    layer.setAttribute('data-sgpc-portal-layer', '1');
    document.body.appendChild(layer);
  }
  return layer;
}

/** Resolves the portal layer once on the client; `null` during server render. */
export function usePortalLayer(): HTMLElement | null {
  const [layer, setLayer] = React.useState<HTMLElement | null>(null);
  React.useEffect(() => {
    setLayer(getPortalLayer());
  }, []);
  return layer;
}
