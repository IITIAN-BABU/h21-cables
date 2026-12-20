import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { Banner } from '../types/catalog';

interface HeroCarouselProps {
  banners: Banner[];
  autoSlide: boolean;
  onCtaClick?: (target?: string) => void;
}

export const HeroCarousel: React.FC<HeroCarouselProps> = ({ banners, autoSlide, onCtaClick }) => {
  const activeBanners = banners.filter((b) => b.active).sort((a, b) => a.order - b.order);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    if (index >= activeBanners.length && activeBanners.length > 0) {
      setIndex(0);
    }
  }, [activeBanners.length, index]);

  useEffect(() => {
    if (!autoSlide || paused || activeBanners.length <= 1) return;
    const timer = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % activeBanners.length);
    }, 5200);
    return () => window.clearInterval(timer);
  }, [autoSlide, paused, activeBanners.length]);

  if (activeBanners.length === 0) return null;

  const current = activeBanners[index] || activeBanners[0];

  const handlePrev = () => {
    setIndex((prev) => (prev - 1 + activeBanners.length) % activeBanners.length);
  };

  const handleNext = () => {
    setIndex((prev) => (prev + 1) % activeBanners.length);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    const delta = e.changedTouches[0].clientX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(delta) > 45) {
      if (delta < 0) handleNext();
      else handlePrev();
    }
  };

  return (
    <section
      className="relative w-full overflow-hidden rounded-2xl bg-slate-900 border border-slate-200/60"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      aria-label="Promotional highlights"
    >
      <div className="relative aspect-[16/10] sm:aspect-[21/9] lg:aspect-[24/8] w-full max-h-[420px]">
        {/* Desktop image */}
        <img
          src={current.desktopImage}
          alt={current.title}
          referrerPolicy="no-referrer"
          className="hidden sm:block absolute inset-0 w-full h-full object-cover transition-opacity duration-500"
        />
        {/* Mobile image */}
        <img
          src={current.mobileImage || current.desktopImage}
          alt={current.title}
          referrerPolicy="no-referrer"
          className="sm:hidden absolute inset-0 w-full h-full object-cover transition-opacity duration-500"
        />

        {/* Measured contrast scrim for crisp white text legibility */}
        <div className="absolute inset-0 bg-gradient-to-r from-slate-950/90 via-slate-950/65 to-slate-950/20" />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-transparent to-transparent" />

        {/* Text content */}
        <div className="relative h-full flex flex-col justify-end sm:justify-center p-5 sm:p-10 lg:p-14 max-w-2xl">
          <h1
            className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-white leading-[1.12]"
            style={{ textWrap: 'balance' }}
          >
            {current.title}
          </h1>
          {current.subtitle && (
            <p className="mt-2.5 sm:mt-3 text-xs sm:text-sm lg:text-base text-slate-200 leading-relaxed max-w-xl line-clamp-3">
              {current.subtitle}
            </p>
          )}
          <div className="mt-4 sm:mt-6 flex items-center gap-3">
            {current.ctaText && (
              <button
                type="button"
                onClick={() => onCtaClick?.(current.ctaTarget)}
                className="inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 min-h-[42px] rounded-lg bg-white text-slate-900 text-xs sm:text-sm font-bold hover:bg-slate-100 transition-colors whitespace-nowrap"
              >
                <span>{current.ctaText}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Arrow controls */}
        {activeBanners.length > 1 && (
          <>
            <button
              type="button"
              onClick={handlePrev}
              className="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-slate-950/55 text-white hover:bg-slate-950/80 items-center justify-center transition-colors backdrop-blur-xs"
              aria-label="Previous slide"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              className="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-slate-950/55 text-white hover:bg-slate-950/80 items-center justify-center transition-colors backdrop-blur-xs"
              aria-label="Next slide"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </>
        )}

        {/* Dots */}
        {activeBanners.length > 1 && (
          <div className="absolute bottom-3.5 right-4 sm:bottom-5 sm:right-6 flex items-center gap-1.5">
            {activeBanners.map((b, i) => (
              <button
                key={b.id}
                type="button"
                onClick={() => setIndex(i)}
                aria-label={`Go to slide ${i + 1}`}
                className={`h-1.5 rounded-full transition-all ${
                  i === index ? 'w-6 bg-white' : 'w-1.5 bg-white/45 hover:bg-white/75'
                }`}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
