import React, { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

/**
 * Lightweight scroll-progress observer that updates `--vk-scroll-progress` (0..1)
 * and `data-scrolling="true"` on <html> via requestAnimationFrame, powering the
 * CSS-animated stitching thread bar and section seam transitions without re-renders.
 */
export function ScrollStitchProgress() {
  const { pathname } = useLocation();

  useEffect(() => {
    const root = document.documentElement;
    let rafId = 0;
    let scrollIdleTimer: number | null = null;

    const updateProgress = () => {
      rafId = 0;
      const scrollTop = window.scrollY || root.scrollTop || 0;
      const maxScroll = Math.max(0, root.scrollHeight - window.innerHeight);
      const progress = maxScroll > 0 ? Math.min(1, Math.max(0, scrollTop / maxScroll)) : 0;
      root.style.setProperty('--vk-scroll-progress', progress.toFixed(4));
    };

    const onScroll = () => {
      root.setAttribute('data-scrolling', 'true');
      if (scrollIdleTimer !== null) {
        window.clearTimeout(scrollIdleTimer);
      }
      scrollIdleTimer = window.setTimeout(() => {
        root.removeAttribute('data-scrolling');
        scrollIdleTimer = null;
      }, 180);

      if (!rafId) {
        rafId = window.requestAnimationFrame(updateProgress);
      }
    };

    const onResize = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(updateProgress);
      }
    };

    updateProgress();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(onResize);
      ro.observe(document.body);
    }

    // Recompute shortly after route transitions or async layout settles
    const settleTimer = window.setTimeout(updateProgress, 160);

    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      if (ro) ro.disconnect();
      window.clearTimeout(settleTimer);
      if (scrollIdleTimer !== null) window.clearTimeout(scrollIdleTimer);
      if (rafId) window.cancelAnimationFrame(rafId);
      root.removeAttribute('data-scrolling');
    };
  }, [pathname]);

  return (
    <div className="vk-scroll-stitch-bar" aria-hidden="true">
      <div className="vk-scroll-stitch-guide" />
      <div className="vk-scroll-stitch-thread" />
      <div className="vk-scroll-stitch-needle" />
    </div>
  );
}
