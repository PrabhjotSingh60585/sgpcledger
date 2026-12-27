'use client';

import React, { useEffect, useState } from 'react';
import './homepage-motion.css';

/**
 * Non-destructive motion enhancer mounted inside the preserved SGPC Ledger homepage.
 * Adds:
 * - GPU-accelerated top scroll progress bar
 * - Lightweight IntersectionObserver section reveals + staggered grid card indices
 * - Subtle pointer-responsive depth CSS vars on #overview
 * - Keyboard ArrowLeft/ArrowRight navigation support for slider/tab groups
 * - Strict prefers-reduced-motion opt-out
 */
export function HomepageMotionEnhancer() {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    document.documentElement.classList.add('sgpc-motion-ready');

    const updateProgress = () => {
      const scrollable = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight
      );
      setProgress(Math.min(1, Math.max(0, window.scrollY / scrollable)));
    };

    window.addEventListener('scroll', updateProgress, { passive: true });
    updateProgress();

    const sections = Array.from(document.querySelectorAll('section[id]'));
    sections.forEach((el) => {
      const rect = el.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.95) {
        el.classList.add('sgpc-in-view');
      }
      // Tag direct card children inside preserved grids for subtle stagger (capped at 12)
      const cards = el.querySelectorAll('.grid > a, .grid > div');
      cards.forEach((card, idx) => {
        if (idx < 12 && card instanceof HTMLElement) {
          card.dataset.sgpcStagger = 'true';
          card.style.setProperty('--sgpc-i', String(idx));
        }
      });
    });

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('sgpc-in-view');
          }
        });
      },
      { threshold: 0.08, rootMargin: '0px 0px -40px 0px' }
    );
    sections.forEach((el) => observer.observe(el));

    const hero = document.getElementById('overview');
    const onPointerMove = (e: PointerEvent) => {
      if (!hero) return;
      const rect = hero.getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > window.innerHeight) return;
      const px = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
      const py = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
      hero.style.setProperty('--sgpc-px', px.toFixed(3));
      hero.style.setProperty('--sgpc-py', py.toFixed(3));
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    // Keyboard ArrowLeft / ArrowRight convenience for horizontal tab/slider button groups
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const active = document.activeElement;
      if (!(active instanceof HTMLElement)) return;
      const group = active.closest('[role="tablist"], .embla, [data-carousel]');
      if (!group) return;
      const controls = Array.from(group.querySelectorAll<HTMLElement>('button, [role="tab"]')).filter(
        (el) => !el.hasAttribute('disabled') && el.offsetParent !== null
      );
      const currentIdx = controls.indexOf(active);
      if (currentIdx === -1) return;
      const nextIdx =
        e.key === 'ArrowRight'
          ? (currentIdx + 1) % controls.length
          : (currentIdx - 1 + controls.length) % controls.length;
      controls[nextIdx]?.focus();
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('scroll', updateProgress);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('keydown', onKeyDown);
      observer.disconnect();
      document.documentElement.classList.remove('sgpc-motion-ready');
    };
  }, []);

  return (
    <div
      className="sgpc-scroll-progress"
      style={{ transform: `scaleX(${progress})` }}
      aria-hidden="true"
    />
  );
}
