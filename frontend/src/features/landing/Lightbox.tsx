import { useEffect } from 'react';
import { createPortal } from 'react-dom';

/**
 * Full-screen image viewer on the same page. Esc, the close button, or a click outside closes it.
 * It is drawn straight in the page body, not inside the section that opened it: every home page section has its own layer, so a
 * viewer left inside one would show the sections that come after it on top of the picture.
 */
export default function Lightbox({ src, alt, onClose, large }: { src: string; alt: string; onClose: () => void; large?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden'; // freeze the page behind it
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  return createPortal(
    <div className={`lp-lightbox${large ? ' large' : ''}`} role="dialog" aria-modal="true" aria-label={alt} onClick={onClose} data-lenis-prevent>
      <img src={src} alt={alt} onClick={(e) => e.stopPropagation()} />
      <button type="button" className="lp-lightbox-close" onClick={onClose} aria-label="Close">
        {'×'}
      </button>
    </div>,
    document.body
  );
}
