'use client';

import * as React from 'react';
import './slide-scene-stage.css';

export type SceneMotif = 'ledger' | 'verify' | 'flow' | 'analytics' | 'people' | 'network';

interface SlideSceneStageProps {
  slideId: string;
  slideTitleEn: string;
  activeTabTitle: string;
}

const PREF_KEY = 'sgpc_slide_scene_collapsed_v1';

function resolveMotif(slideId: string, tabTitle: string): { motif: SceneMotif; subtitle: string } {
  const hay = `${slideId} ${tabTitle}`.toLowerCase();
  if (/(voucher|bill|ocr|approval|quotation|disburse|exception|returned)/.test(hay)) {
    return { motif: 'verify', subtitle: 'Verification & governance path' };
  }
  if (/(bank|brs|fee|receipt|recon|tally|collection|deposit|mapping)/.test(hay)) {
    return { motif: 'flow', subtitle: 'Connected treasury & reconciliation flow' };
  }
  if (/(report|budget|grant|benchmark|opening|utilisation|trial)/.test(hay)) {
    return { motif: 'analytics', subtitle: 'Analytical oversight & allocation view' };
  }
  if (/(salary|payroll|attendance|hr|leave|academic|staff|student)/.test(hay)) {
    return { motif: 'people', subtitle: 'Workforce & institutional lifecycle' };
  }
  if (/(account|ledger|day book|cash book|chart of accounts|income)/.test(hay)) {
    return { motif: 'ledger', subtitle: 'Structured double-entry ledger layers' };
  }
  return { motif: 'network', subtitle: 'Connected institutional control room' };
}

/**
 * Purely additive, decorative 3D animated visual strip rendered immediately
 * beneath horizontal slide tabs. Displays ZERO fake financial figures.
 */
export function SlideSceneStage({ slideId, slideTitleEn, activeTabTitle }: SlideSceneStageProps) {
  const [collapsed, setCollapsed] = React.useState(false);

  React.useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(PREF_KEY) === '1');
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(PREF_KEY, next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  };

  const { motif, subtitle } = React.useMemo(
    () => resolveMotif(slideId, activeTabTitle),
    [slideId, activeTabTitle]
  );

  const sceneKey = `${slideId}__${activeTabTitle}`;

  if (collapsed) {
    return (
      <div className="no-print flex justify-end border-t border-[#d4a843]/20 bg-[#061321]/95 px-4 py-1 md:px-6">
        <button type="button" onClick={toggleCollapsed} className="sgpc-scene-toggle">
          Show Scene
        </button>
      </div>
    );
  }

  return (
    <div className="sgpc-scene-stage no-print" aria-label={`${slideTitleEn} visual scene`}>
      <div key={`copy-${sceneKey}`} className="sgpc-scene-copy">
        <span className="sgpc-scene-kicker">{slideTitleEn} · {subtitle}</span>
        <span className="sgpc-scene-title">{activeTabTitle}</span>
      </div>

      <div key={`vis-${sceneKey}`} className="sgpc-scene-visual" aria-hidden="true">
        {motif === 'ledger' && (
          <div className="sgpc-motif-ledger">
            <span /><span /><span /><span /><span />
          </div>
        )}
        {motif === 'verify' && (
          <div className="sgpc-motif-verify">
            <div className="sgpc-doc-tile"><i /><i /><i /></div>
            <div className="sgpc-doc-tile"><i /><i /><i /></div>
            <div className="sgpc-scan-line" />
          </div>
        )}
        {motif === 'flow' && (
          <div className="sgpc-motif-flow">
            <svg width="200" height="58" viewBox="0 0 200 58" fill="none">
              <path
                className="sgpc-flow-arc"
                d="M14 44 C64 4, 136 4, 186 44"
                stroke="#f5d98b"
                strokeWidth="2"
              />
              <path
                className="sgpc-flow-arc"
                d="M14 34 C72 52, 128 52, 186 34"
                stroke="#27c489"
                strokeWidth="1.5"
              />
              <circle cx="14" cy="40" r="5" fill="#d4a843" />
              <circle cx="100" cy="18" r="4" fill="#27c489" />
              <circle cx="186" cy="40" r="5" fill="#f5d98b" />
            </svg>
          </div>
        )}
        {motif === 'analytics' && (
          <div className="sgpc-motif-analytics">
            <span /><span /><span /><span /><span /><span />
          </div>
        )}
        {motif === 'people' && (
          <div className="sgpc-motif-people">
            <span /><span /><span />
          </div>
        )}
        {motif === 'network' && (
          <div className="sgpc-motif-network">
            <span />
          </div>
        )}
      </div>

      <button type="button" onClick={toggleCollapsed} className="sgpc-scene-toggle">
        Hide Scene
      </button>
    </div>
  );
}
