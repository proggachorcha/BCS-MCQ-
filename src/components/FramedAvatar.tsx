import React, { useState } from 'react';
import { getAvatarToneClass, isSafeAvatarUrl } from '../lib/avatarPresets';
import { getInitials } from '../lib/gamification';
import { getShopFrameMeta, getShopTitleMeta } from '../lib/xpShop';

interface FramedAvatarProps {
  uid?: string;
  displayName: string;
  avatarUrl?: string | null;
  frameId?: string | null;
  sizeClass?: string;
  textClass?: string;
  badgeSizeClass?: string;
  showFrameBadge?: boolean;
  className?: string;
}

export const FramedAvatar: React.FC<FramedAvatarProps> = ({
  uid,
  displayName,
  avatarUrl,
  frameId,
  sizeClass = 'h-12 w-12',
  textClass = 'text-sm',
  badgeSizeClass = 'h-4.5 w-4.5 text-[9px]',
  showFrameBadge = true,
  className = '',
}) => {
  const [failed, setFailed] = useState(false);
  const frame = getShopFrameMeta(frameId);
  const hasPhoto = !failed && isSafeAvatarUrl(avatarUrl);
  const isCustomFrame = frame.id !== 'default';

  return (
    <div className={`relative inline-flex shrink-0 items-center justify-center rounded-full ${sizeClass} ${className}`}>
      <div
        className={`relative flex h-full w-full items-center justify-center overflow-hidden rounded-full ${
          isCustomFrame ? frame.ringClass : 'ring-2 ring-surface/90 shadow-xs'
        }`}
      >
        {hasPhoto ? (
          <img
            src={avatarUrl}
            alt={displayName}
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
            className="h-full w-full rounded-full object-cover"
          />
        ) : (
          <span
            className={`flex h-full w-full items-center justify-center rounded-full font-extrabold ${textClass} ${getAvatarToneClass(
              uid || displayName,
            )}`}
          >
            {getInitials(displayName)}
          </span>
        )}
      </div>

      {showFrameBadge && isCustomFrame && frame.badgeText && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute -top-1 -right-1 z-10 flex items-center justify-center rounded-full border shadow-sm leading-none ${badgeSizeClass} ${
            frame.badgeBgClass || 'bg-brass text-[#11221c] border-white'
          }`}
        >
          {frame.badgeText}
        </span>
      )}
    </div>
  );
};

export const TitleBadge: React.FC<{
  titleId?: string | null;
  compact?: boolean;
  className?: string;
}> = ({ titleId, compact = false, className = '' }) => {
  const meta = getShopTitleMeta(titleId);
  if (!meta) return null;
  return (
    <span
      className={`inline-flex items-center gap-0.5 rounded-full border font-extrabold whitespace-nowrap ${
        compact ? 'px-1.5 py-0.5 text-[9.5px]' : 'px-2 py-0.5 text-[10.5px]'
      } ${meta.pillClass} ${className}`}
    >
      <span aria-hidden="true">✦</span>
      <span>{meta.label}</span>
    </span>
  );
};
