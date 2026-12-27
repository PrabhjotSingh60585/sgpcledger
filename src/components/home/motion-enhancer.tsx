'use client';

import React, { useEffect, useState } from 'react';
import './homepage-motion.css';

/**
 * Non-destructive 3D cinematic motion enhancer mounted inside the preserved SGPC Ledger homepage.
 * Adds:
 * - GPU-accelerated top sovereign-gold scroll progress bar
 * - Pure-CSS 3D orbital gold rings & floating micro-particles (fades out cleanly below the hero)
 * - Lightweight IntersectionObserver section reveals + staggered grid card indices
 * - Pointer-responsive depth CSS vars (--sgpc-px / --sgpc-py)
 * - Keyboard ArrowLeft/ArrowRight navigation support for slider/tab groups
 * - Strict prefers-reduced-motion opt-out
 */
export function HomepageMotionEnhancer() {
  const [progress, setProgress] = useState(0);
  const [heroOpacity, setHeroOpacity] = useState(0.55);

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
      // Fade orbital 3D rings cleanly as user scrolls past the hero fold
      const fade = Math.max(0, 0.55 - (window.scrollY / Math.max(1, window.innerHeight)) * 0.55);
      setHeroOpacity(Number(fade.toFixed(3)));
    };

    window.addEventListener('scroll', updateProgress, { passive: true });
    updateProgress();

    const sections = Array.from(document.querySelectorAll('section[id]'));
    sections.forEach((el) => {
      const rect = el.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.95) {
        el.classList.add('sgpc-in-view');
      }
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
      const px = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      const py = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
      document.documentElement.style.setProperty('--sgpc-px', px.toFixed(3));
      document.documentElement.style.setProperty('--sgpc-py', py.toFixed(3));
      if (hero) {
        hero.style.setProperty('--sgpc-px', px.toFixed(3));
        hero.style.setProperty('--sgpc-py', py.toFixed(3));
      }
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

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
    <>
      <div
        className="sgpc-scroll-progress"
        style={{ transform: `scaleX(${progress})` }}
        aria-hidden="true"
      />
      <div
        className="sgpc-hero-3d-layer"
        style={{ '--sgpc-hero-opacity': String(heroOpacity) } as React.CSSProperties}
        aria-hidden="true"
      >
        <div className="sgpc-orbit-ring" />
        <div className="sgpc-orbit-ring is-outer" />
        {Array.from({ length: 14 }, (_, i) => (
          <span key={i} className="sgpc-particle" style={{ '--i': i } as React.CSSProperties} />
        ))}
      </div>
    </>
  );
}
