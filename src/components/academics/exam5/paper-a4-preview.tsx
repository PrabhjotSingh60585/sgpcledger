'use client';

import * as React from 'react';
import { computePaperLayoutPages } from '@/lib/academics/exam-pdf-engine';
import type { PaperFormattingConfig, PaperQuestionSlot } from '@/lib/academics/examination-engine-5';

interface PaperA4PreviewProps {
  slots: PaperQuestionSlot[];
  formatting: PaperFormattingConfig;
  paperStatus?: string;
  zoom?: number;
  selectedSlotId?: string | null;
  onSelectSlot?: (slotId: string) => void;
}

export function PaperA4Preview({
  slots,
  formatting,
  paperStatus = 'draft',
  zoom = 0.78,
  selectedSlotId,
  onSelectSlot,
}: PaperA4PreviewProps) {
  const pages = React.useMemo(
    () => computePaperLayoutPages(slots, formatting),
    [slots, formatting]
  );

  const fontFamilyClass =
    formatting.fontFamily === 'serif'
      ? 'font-serif'
      : formatting.fontFamily === 'mono'
        ? 'font-mono'
        : 'font-sans';

  const watermarkLabel =
    paperStatus === 'draft'
      ? 'DRAFT COPY'
      : formatting.showWatermark
        ? formatting.watermarkText || 'CONFIDENTIAL'
        : '';

  return (
    <div className="flex flex-col items-center gap-6 py-4">
      {pages.map((page) => (
        <div
          key={page.pageNumber}
          className={`relative bg-white text-slate-900 shadow-lg ring-1 ring-slate-300 ${fontFamilyClass}`}
          style={{
            width: '210mm',
            minHeight: '297mm',
            paddingTop: `${formatting.marginTopMm}mm`,
            paddingRight: `${formatting.marginRightMm}mm`,
            paddingBottom: `${formatting.marginBottomMm + 10}mm`,
            paddingLeft: `${formatting.marginLeftMm}mm`,
            fontSize: `${formatting.fontSizePt}pt`,
            lineHeight: formatting.lineHeight,
            transform: `scale(${zoom})`,
            transformOrigin: 'top center',
            marginBottom: `${(zoom - 1) * 297}mm`,
          }}
        >
          {watermarkLabel && (
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden select-none"
            >
              <span className="-rotate-35 text-5xl font-black tracking-widest text-slate-200/70">
                {watermarkLabel}
              </span>
            </div>
          )}

          <div className="relative z-10">
            {page.showHeader && (
              <header className="mb-3 border-b-2 border-slate-800 pb-2.5">
                <h2 className="text-center text-base font-bold tracking-wide uppercase">
                  {formatting.institutionName || 'S.G.P.C. INSTITUTION'}
                </h2>
                <p className="text-center text-xs font-bold">
                  {formatting.examTitle || 'Examination'} ({formatting.academicYear}) — Set{' '}
                  {formatting.paperSetCode}
                </p>
                <p className="text-center text-[11px] text-slate-600">
                  {formatting.branchLabel} · {formatting.paperSubtitle || 'Question Paper'}
                </p>

                <div className="mt-2.5 flex items-center justify-between border-t border-slate-400 pt-1.5 text-xs font-semibold">
                  <span>Class: {formatting.className}</span>
                  <span>Subject: {formatting.subject}</span>
                  <span>Max Marks: {formatting.maxMarks}</span>
                </div>
                <div className="mt-0.5 flex items-center justify-between text-[11px] text-slate-700">
                  <span>Time Allowed: {formatting.durationMinutes} Minutes</span>
                  <span>Total Questions: {slots.length}</span>
                </div>

                {formatting.instructions.trim() && (
                  <div className="mt-2 border-t border-slate-300 pt-1.5 text-[10.5px]">
                    <p className="font-bold">General Instructions:</p>
                    <p className="whitespace-pre-line text-slate-700">{formatting.instructions}</p>
                  </div>
                )}
              </header>
            )}

            {page.items.length === 0 && (
              <div className="flex h-48 items-center justify-center rounded-lg border-2 border-dashed border-slate-300 text-xs text-slate-400">
                Select questions from the Question Bank on the left to build this A4 paper in real time.
              </div>
            )}

            <div className="space-y-2.5">
              {page.items.map((item, idx) => {
                if (item.kind === 'section_header') {
                  return (
                    <div
                      key={`sec-${page.pageNumber}-${idx}`}
                      className="my-2 bg-slate-100 py-1 text-center text-xs font-bold tracking-wider uppercase"
                    >
                      {item.sectionName}
                    </div>
                  );
                }

                const slot = item.slot!;
                const isSelected = selectedSlotId === slot.slotId;

                return (
                  <div
                    key={slot.slotId}
                    onClick={() => onSelectSlot?.(slot.slotId)}
                    className={`cursor-pointer rounded px-1.5 py-1 transition ${
                      isSelected ? 'bg-amber-50 ring-2 ring-amber-400' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <p className="flex-1 whitespace-pre-line">
                        <span className="font-bold">Q{item.questionNumber}. </span>
                        {slot.question}
                      </p>
                      {formatting.showMarksPerQuestion && (
                        <span className="shrink-0 font-bold">[{slot.marks}]</span>
                      )}
                    </div>

                    {formatting.bilingualMode && slot.multilingualText && (
                      <p className="mt-0.5 pl-6 text-[0.92em] italic text-slate-700">
                        {slot.multilingualText}
                      </p>
                    )}

                    {slot.equationText && (
                      <div className="mt-1 ml-6 inline-block rounded border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-[0.9em]">
                        {slot.equationText}
                      </div>
                    )}

                    {slot.diagramDataUrl && (
                      <div className="mt-1.5 ml-6">
                        <img
                          src={slot.diagramDataUrl}
                          alt={`Diagram for Q${item.questionNumber}`}
                          className="max-h-32 max-w-[220px] rounded border border-slate-200 object-contain"
                        />
                      </div>
                    )}

                    {slot.options && slot.options.length > 0 && (
                      <div className="mt-1 grid grid-cols-2 gap-x-4 gap-y-0.5 pl-6 text-[0.95em]">
                        {slot.options.map((opt, oi) => (
                          <span key={oi}>
                            ({String.fromCharCode(97 + oi)}) {opt}
                          </span>
                        ))}
                      </div>
                    )}

                    {slot.orAlternative && (
                      <div className="mt-1.5 border-t border-dashed border-slate-300 pt-1">
                        <p className="text-center text-[0.85em] font-bold tracking-widest text-slate-600">
                          — OR —
                        </p>
                        <p className="pl-3 whitespace-pre-line">{slot.orAlternative.question}</p>
                        {slot.orAlternative.equationText && (
                          <div className="mt-1 ml-6 inline-block rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[0.88em]">
                            {slot.orAlternative.equationText}
                          </div>
                        )}
                      </div>
                    )}

                    {formatting.showAnswerLines && (
                      <div className="mt-2 space-y-3 pl-4">
                        {Array.from({ length: Math.min(5, Math.max(2, Math.ceil(slot.marks))) }).map((_, l) => (
                          <div key={l} className="border-b border-slate-300" />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <footer
            className="absolute right-0 bottom-3 left-0 flex items-center justify-between border-t border-slate-300 pt-1 text-[9px] text-slate-500"
            style={{
              marginLeft: `${formatting.marginLeftMm}mm`,
              marginRight: `${formatting.marginRightMm}mm`,
            }}
          >
            <span>
              {formatting.confidentialFooter
                ? `${formatting.subject} · ${formatting.className} · Set ${formatting.paperSetCode} · Confidential`
                : `${formatting.subject} · ${formatting.className}`}
            </span>
            <span>
              Page {page.pageNumber} of {pages.length}
            </span>
          </footer>
        </div>
      ))}
    </div>
  );
}
