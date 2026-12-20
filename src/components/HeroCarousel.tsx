import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  getBannerDesktopImage,
  getBannerMobileImage,
  getSafeBannerLink,
} from '../lib/catalogService';
import { Banner, LIMITS } from '../types/catalog';

interface HeroCarouselProps {
  banners: Banner[];
  autoSlide: boolean;
  intervalSeconds?: number;
  onCtaClick?: (target?: string) => void;
}

export const HeroCarousel: React.FC<HeroCarouselProps> = ({
  banners,
  autoSlide,
  intervalSeconds = 4,
  onCtaClick,
}) => {
  const activeBanners = banners
    .filter((b) => b.active)
    .sort((a, b) => a.order - b.order)
    .slice(0, LIMITS.BANNER_COUNT_MAX);

  const [index, setIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [isTouching, setIsTouching] = useState(false);
  const [isTabHidden, setIsTabHidden] = useState(
    typeof document !== 'undefined' ? document.hidden : false
  );
  const [brokenDesktopIds, setBrokenDesktopIds] = useState<Record<string, boolean>>({});
  const [brokenMobileIds, setBrokenMobileIds] = useState<Record<string, boolean>>({});

  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);
  const resumeTimerRef = useRef<number | null>(null);

  const clampedSeconds = Number.isFinite(intervalSeconds)
    ? Math.max(3, Math.min(10, Math.round(intervalSeconds)))
    : 4;

  useEffect(() => {
    if (index >= activeBanners.length && activeBanners.length > 0) {
      setIndex(0);
    }
  }, [activeBanners.length, index]);

  // Pause auto-slide when the browser tab is hidden
  useEffect(() => {
    const handleVisibilityChange = () => {
      setIsTabHidden(document.hidden);
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  // Cleanup any pending resume delay timer on unmount
  useEffect(() => {
    return () => {
      if (resumeTimerRef.current !== null) {
        window.clearTimeout(resumeTimerRef.current);
      }
    };
  }, []);

  // Auto-slide engine (resets cleanly whenever user navigates manually)
  const isPaused = isHovered || isTouching || isTabHidden;
  useEffect(() => {
    if (!autoSlide || isPaused || activeBanners.length <= 1) return;
    const timer = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % activeBanners.length);
    }, clampedSeconds * 1000);
    return () => window.clearInterval(timer);
  }, [autoSlide, isPaused, activeBanners.length, clampedSeconds, index]);

  if (activeBanners.length === 0) return null;

  const scheduleResume = () => {
    if (resumeTimerRef.current !== null) {
      window.clearTimeout(resumeTimerRef.current);
    }
    resumeTimerRef.current = window.setTimeout(() => {
      setIsTouching(false);
      resumeTimerRef.current = null;
    }, 1800);
  };

  const handlePrev = () => {
    setIndex((prev) => (prev - 1 + activeBanners.length) % activeBanners.length);
  };

  const handleNext = () => {
    setIndex((prev) => (prev + 1) % activeBanners.length);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (resumeTimerRef.current !== null) {
      window.clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
    setIsTouching(true);
    touchStartX.current = e.touches[0].clientX;
    touchStartY.current = e.touches[0].clientY;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current !== null && touchStartY.current !== null) {
      const dx = e.changedTouches[0].clientX - touchStartX.current;
      const dy = e.changedTouches[0].clientY - touchStartY.current;
      // Only treat as horizontal swipe when clearly sideways
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
        if (dx < 0) handleNext();
        else handlePrev();
      }
    }
    touchStartX.current = null;
    touchStartY.current = null;
    scheduleResume();
  };

  const handleTouchCancel = () => {
    touchStartX.current = null;
    touchStartY.current = null;
    scheduleResume();
  };

  const handleAnchorLink = (e: React.MouseEvent<HTMLAnchorElement>, target: string) => {
    e.preventDefault();
    if (onCtaClick) {
      onCtaClick(target);
      return;
    }
    const id = target.slice(1);
    if (id) {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <section
      className="relative w-full overflow-hidden rounded-2xl bg-slate-900 border border-slate-200/70 select-none"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchCancel}
      aria-label="Promotional highlights"
      aria-roledescription="carousel"
    >
      {/* Responsive aspect ratio container: 4:3 compact mobile (<768px), 16:9 clean desktop (>=768px) */}
      <div className="relative aspect-[4/3] sm:aspect-[16/9] md:aspect-[16/9] w-full max-h-[500px] overflow-hidden bg-slate-900">
        {activeBanners.map((banner, i) => {
          const isCurrent = i === index;
          const desktopSrc = getBannerDesktopImage(banner);
          const mobileSrc = getBannerMobileImage(banner);
          const showDesktopFallback = !desktopSrc || Boolean(brokenDesktopIds[banner.id]);
          const showMobileFallback = !mobileSrc || Boolean(brokenMobileIds[banner.id]);
          const safeLink = getSafeBannerLink(banner);
          const altText = banner.title?.trim() || `Promotional banner ${i + 1}`;

          const imageMedia = (
            <>
              {/* Desktop image (>= 768px, recommended 1600x900 / 16:9) */}
              {!showDesktopFallback ? (
                <img
                  src={desktopSrc}
                  alt={altText}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setBrokenDesktopIds((prev) => ({ ...prev, [banner.id]: true }))
                  }
                  className="hidden md:block absolute inset-0 w-full h-full object-cover object-center"
                />
              ) : (
                <div className="hidden md:block absolute inset-0 bg-slate-900" />
              )}

              {/* Mobile image (< 768px, recommended 1080x608 or 4:3) */}
              {!showMobileFallback ? (
                <img
                  src={mobileSrc}
                  alt={altText}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setBrokenMobileIds((prev) => ({ ...prev, [banner.id]: true }))
                  }
                  className="md:hidden absolute inset-0 w-full h-full object-cover object-center"
                />
              ) : (
                <div className="md:hidden absolute inset-0 bg-slate-900" />
              )}
            </>
          );

          const isHashLink = safeLink.startsWith('#');
          const isExternalLink = safeLink.startsWith('http://') || safeLink.startsWith('https://');

          return (
            <div
              key={banner.id}
              aria-hidden={!isCurrent}
              className={`absolute inset-0 transition-opacity duration-500 ease-out ${
                isCurrent ? 'opacity-100 z-10' : 'opacity-0 z-0 pointer-events-none'
              }`}
            >
              {safeLink ? (
                <a
                  href={safeLink}
                  tabIndex={isCurrent ? 0 : -1}
                  aria-label={altText}
                  onClick={isHashLink ? (e) => handleAnchorLink(e, safeLink) : undefined}
                  target={isExternalLink ? '_blank' : undefined}
                  rel={isExternalLink ? 'noopener noreferrer' : undefined}
                  className="block relative w-full h-full focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/80"
                >
                  {imageMedia}
                </a>
              ) : (
                <div className="relative w-full h-full">{imageMedia}</div>
              )}
            </div>
          );
        })}

        {/* Arrow controls (desktop & tablet) */}
        {activeBanners.length > 1 && (
          <>
            <button
              type="button"
              onClick={handlePrev}
              className="hidden sm:flex absolute left-3 md:left-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-slate-950/50 text-white hover:bg-slate-950/80 items-center justify-center transition-colors backdrop-blur-xs"
              aria-label="Previous slide"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              className="hidden sm:flex absolute right-3 md:right-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-slate-950/50 text-white hover:bg-slate-950/80 items-center justify-center transition-colors backdrop-blur-xs"
              aria-label="Next slide"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </>
        )}

        {/* Dot indicators */}
        {activeBanners.length > 1 && (
          <div
            className="absolute bottom-3 left-1/2 -translate-x-1/2 sm:bottom-4 z-20 flex items-center gap-1.5"
            role="tablist"
            aria-label="Choose slide"
          >
            {activeBanners.map((b, i) => (
              <button
                key={b.id}
                type="button"
                role="tab"
                aria-selected={i === index}
                onClick={() => setIndex(i)}
                aria-label={`Go to slide ${i + 1}`}
                className={`h-2 rounded-full transition-all duration-200 ${
                  i === index
                    ? 'w-6 bg-white shadow-xs'
                    : 'w-2 bg-white/55 hover:bg-white/90'
                }`}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
