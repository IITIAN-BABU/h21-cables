import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { getBannerDesktopImage, getBannerMobileImage } from '../lib/catalogService';
import { Banner } from '../types/catalog';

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
  const activeBanners = banners.filter((b) => b.active).sort((a, b) => a.order - b.order);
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

          return (
            <div
              key={banner.id}
              aria-hidden={!isCurrent}
              className={`absolute inset-0 transition-opacity duration-500 ease-out ${
                isCurrent ? 'opacity-100 z-10' : 'opacity-0 z-0 pointer-events-none'
              }`}
            >
              {/* Desktop image (>= 768px, recommended 1600x900 / 16:9) */}
              {!showDesktopFallback ? (
                <img
                  src={desktopSrc}
                  alt={banner.title}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setBrokenDesktopIds((prev) => ({ ...prev, [banner.id]: true }))
                  }
                  className="hidden md:block absolute inset-0 w-full h-full object-cover object-center"
                />
              ) : (
                <div className="hidden md:block absolute inset-0 bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900" />
              )}

              {/* Mobile image (< 768px, recommended 1080x608 or 4:3) */}
              {!showMobileFallback ? (
                <img
                  src={mobileSrc}
                  alt={banner.title}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setBrokenMobileIds((prev) => ({ ...prev, [banner.id]: true }))
                  }
                  className="md:hidden absolute inset-0 w-full h-full object-cover object-center"
                />
              ) : (
                <div className="md:hidden absolute inset-0 bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900" />
              )}

              {/* Measured contrast scrim for crisp white text legibility */}
              <div className="absolute inset-0 bg-gradient-to-r from-slate-950/90 via-slate-950/60 to-slate-950/20" />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-transparent" />

              {/* Text & CTA content */}
              <div className="relative h-full flex flex-col justify-end md:justify-center p-5 sm:p-8 md:p-12 lg:p-14 max-w-2xl">
                {isCurrent ? (
                  <h1
                    className="text-xl sm:text-3xl md:text-4xl font-extrabold tracking-tight text-white leading-[1.14]"
                    style={{ textWrap: 'balance' }}
                  >
                    {banner.title}
                  </h1>
                ) : (
                  <h2
                    className="text-xl sm:text-3xl md:text-4xl font-extrabold tracking-tight text-white leading-[1.14]"
                    style={{ textWrap: 'balance' }}
                  >
                    {banner.title}
                  </h2>
                )}
                {banner.subtitle && (
                  <p className="mt-2 sm:mt-3 text-xs sm:text-sm md:text-base text-slate-200 leading-relaxed max-w-xl line-clamp-3">
                    {banner.subtitle}
                  </p>
                )}
                {banner.ctaText && (
                  <div className="mt-4 sm:mt-6 flex items-center gap-3">
                    <button
                      type="button"
                      tabIndex={isCurrent ? 0 : -1}
                      onClick={() => onCtaClick?.(banner.ctaTarget)}
                      className="inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 min-h-[42px] rounded-lg bg-white text-slate-900 text-xs sm:text-sm font-bold hover:bg-slate-100 transition-colors whitespace-nowrap"
                    >
                      <span>{banner.ctaText}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {/* Arrow controls (desktop & tablet) */}
        {activeBanners.length > 1 && (
          <>
            <button
              type="button"
              onClick={handlePrev}
              className="hidden sm:flex absolute left-3 md:left-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-slate-950/55 text-white hover:bg-slate-950/85 items-center justify-center transition-colors backdrop-blur-xs"
              aria-label="Previous slide"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              className="hidden sm:flex absolute right-3 md:right-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-slate-950/55 text-white hover:bg-slate-950/85 items-center justify-center transition-colors backdrop-blur-xs"
              aria-label="Next slide"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </>
        )}

        {/* Dot indicators */}
        {activeBanners.length > 1 && (
          <div
            className="absolute bottom-3.5 right-4 sm:bottom-5 sm:right-6 z-20 flex items-center gap-1.5"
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
                    ? 'w-6 bg-white'
                    : 'w-2 bg-white/45 hover:bg-white/80'
                }`}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
