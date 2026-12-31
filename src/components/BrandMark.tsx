import React from 'react';

interface BrandMarkProps {
  className?: string;
}

/**
 * Brand emblem for প্রজ্ঞাচর্চা:
 * Smooth emerald & brushed-gold open-book wisdom-star mark matching PWA & splash icons.
 */
export const BrandMark: React.FC<BrandMarkProps> = ({ className = 'h-11 w-11' }) => (
  <span
    className={`inline-flex shrink-0 overflow-hidden rounded-[26%] border border-[#dfb04b]/55 bg-[#064C34] shadow-[0_2px_10px_rgba(0,0,0,0.28)] ${className}`}
    aria-hidden="true"
  >
    <img
      src="./icon-192.png"
      alt=""
      width={192}
      height={192}
      decoding="async"
      draggable={false}
      className="h-full w-full object-cover select-none"
    />
  </span>
);
