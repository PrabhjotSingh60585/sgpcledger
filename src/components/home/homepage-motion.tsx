'use client';

import { useEffect } from 'react';

/**
 * Adds coordinated, lightweight cinematic motion to the existing public homepage.
 * It deliberately does not animate authenticated ERP portals or change page content.
 */
export function HomepageMotion() {
  useEffect(() => {
    const root = document.querySelector('.sgpc-cinematic-home');
    if (!root) return;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const progress = document.createElement('div');
    progress.className = 'sgpc-scroll-progress';
    progress.setAttribute('aria-hidden', 'true');
    root.prepend(progress);

    const sectionIds = [
      'overview',
      'accounting-engine',
      'communication-hub',
      'budget-norms',
      'modules',
      'module-directory',
      'academic',
      'portals',
    ];

    const sections = sectionIds
      .map((id) => root.querySelector<HTMLElement>(`#${id}`))
      .filter((element): element is HTMLElement => Boolean(element));

    sections.forEach((section, sectionIndex) => {
      section.classList.add('sgpc-motion-section');
      section.style.setProperty('--sgpc-section-order', String(sectionIndex));
      const candidates = section.querySelectorAll<HTMLElement>(
        ':scope > div > h1, :scope > div > h2, :scope > div > p, :scope > div > .grid > *, :scope > div > div.grid > *, :scope > div > div.flex > *'
      );
      candidates.forEach((element, index) => {
        element.classList.add('sgpc-motion-item');
        element.style.setProperty('--sgpc-item-order', String(Math.min(index, 8)));
      });
    });

    const revealTargets = root.querySelectorAll<HTMLElement>(
      '#overview h1, #overview h2, #overview p, #overview a, #accounting-engine .grid > *, #communication-hub .grid > *, #budget-norms .grid > *, #modules .grid > *, #module-directory .grid > *, #academic .grid > *, #portals .grid > *'
    );
    revealTargets.forEach((element, index) => {
      element.classList.add('sgpc-motion-item');
      element.style.setProperty('--sgpc-item-order', String(index % 7));
    });

    let observer: IntersectionObserver | undefined;
    if (!reduceMotion && 'IntersectionObserver' in window) {
      observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('sgpc-in-view');
            observer?.unobserve(entry.target);
          }
        });
      }, { threshold: 0.12, rootMargin: '0px 0px -7% 0px' });
      root.querySelectorAll('.sgpc-motion-section, .sgpc-motion-item').forEach((element) => observer?.observe(element));
    } else {
      root.querySelectorAll('.sgpc-motion-section, .sgpc-motion-item').forEach((element) => element.classList.add('sgpc-in-view'));
    }

    let frame = 0;
    const updateProgress = () => {
      frame = 0;
      const scrollable = document.documentElement.scrollHeight - window.innerHeight;
      const ratio = scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 0;
      progress.style.transform = `scaleX(${ratio})`;
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(updateProgress);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    updateProgress();

    const hero = root.querySelector<HTMLElement>('#overview');
    const onPointerMove = (event: PointerEvent) => {
      if (reduceMotion || window.matchMedia('(hover: none)').matches || !hero) return;
      const bounds = hero.getBoundingClientRect();
      const x = (event.clientX - bounds.left) / Math.max(1, bounds.width) - 0.5;
      const y = (event.clientY - bounds.top) / Math.max(1, bounds.height) - 0.5;
      hero.style.setProperty('--sgpc-pointer-x', String(x * 10));
      hero.style.setProperty('--sgpc-pointer-y', String(y * 8));
    };
    hero?.addEventListener('pointermove', onPointerMove);

    return () => {
      observer?.disconnect();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      hero?.removeEventListener('pointermove', onPointerMove);
      if (frame) window.cancelAnimationFrame(frame);
      progress.remove();
    };
  }, []);

  return null;
}
