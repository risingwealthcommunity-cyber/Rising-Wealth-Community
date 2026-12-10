import { useT } from './pageText';
import { useState } from 'react';
import type { Review, SiteAssets } from '../site';
import Lightbox from './Lightbox';
import { initials } from './initials';

/**
 * Member reviews as screenshots. Only reviews that have a screenshot are shown, and the
 * whole section is hidden when there are none. With two or more it scrolls sideways on
 * its own (pausing on hover); clicking a card opens the screenshot full size.
 */
export default function ReviewsSection({ reviews, assets }: { reviews: Review[] | null; assets: SiteAssets }) {
  const t = useT();
  const [open, setOpen] = useState<{ src: string; alt: string } | null>(null);

  const shown = (reviews ?? []).filter((r) => r.id && assets[`review-${r.id}`]);
  if (shown.length === 0) return null;

  // two or more stories slide side by side without stopping (one story just stands there). The list is repeated until one round is
  // wider than any screen, then shown twice so the loop has no gap; each round takes a few seconds per card.
  const scrolling = shown.length >= 2;
  const round = scrolling ? Array.from({ length: Math.ceil(8 / shown.length) }, () => shown).flat() : shown;
  const loop = scrolling ? [...round, ...round] : shown;
  const roundSeconds = Math.max(30, round.length * 7);

  return (
    <section className="lp-section lp-reviews-wrap" id="reviews">
      <h2>{t('reviews.title')}</h2>
      <p className="lp-section-sub">{t('reviews.sub')}</p>

      <div className={`lp-reviews ${scrolling ? 'is-scrolling' : ''}`}>
        <div className="lp-reviews-track" style={scrolling ? { animationDuration: `${roundSeconds}s` } : undefined}>
          {loop.map((r, i) => {
            const src = assets[`review-${r.id}`].url;
            const duplicate = scrolling && i >= shown.length; // only the first copy of each story is for screen readers and the keyboard
            return (
              <button
                type="button"
                className="lp-review"
                key={`${r.id}-${i}`}
                aria-hidden={duplicate || undefined}
                tabIndex={duplicate ? -1 : undefined}
                onClick={() => setOpen({ src, alt: `Review from ${r.name}` })}
              >
                <img src={src} alt={`Review from ${r.name}`} loading="lazy" decoding="async" />
                <span className="lp-review-meta">
                  <span className="lp-avatar" aria-hidden="true">
                    {initials(r.name)}
                  </span>
                  <b>{r.name}</b>
                  {r.tag && <small>{'✔'} {r.tag}</small>}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {open && <Lightbox src={open.src} alt={open.alt} onClose={() => setOpen(null)} />}
    </section>
  );
}
