import React from 'react';

interface BrandLogoProps {
  size?: number;
  showWordmark?: boolean;
  compactWordmark?: boolean;
}

/**
 * Unified Daymark Optical Glass Brand Lockup (matching public/daymark-icon.png & bot/bot-avatar.png).
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 28,
  showWordmark = true,
  compactWordmark = false,
}) => {
  return (
    <span className="dm-brand-lockup">
      <span
        className="dm-brand-frame"
        style={{ width: size, height: size, borderRadius: Math.round(size * 0.28) }}
      >
        <img src="/daymark-icon.png" alt="" width={size} height={size} draggable={false} />
      </span>

      {showWordmark && (
        <span className={`dm-brand-wordmark ${compactWordmark ? 'hide-sm' : ''}`}>
          Daymark
        </span>
      )}
    </span>
  );
};
