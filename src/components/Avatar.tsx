import React, { useEffect, useState } from 'react';
import type { AvatarColor } from '../types';
import { AVATAR_PALETTE, getInitials } from '../utils/sportConfig';

interface AvatarProps {
  name: string;
  color: AvatarColor;
  avatarUrl?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  showRing?: boolean;
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  title?: string;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'w-7 h-7 text-[11px]',
  sm: 'w-9 h-9 text-xs',
  md: 'w-11 h-11 text-sm',
  lg: 'w-14 h-14 text-base',
  xl: 'w-20 h-20 text-2xl',
};

export const Avatar: React.FC<AvatarProps> = ({
  name,
  color,
  avatarUrl,
  size = 'md',
  className = '',
  showRing = false,
  onClick,
  title,
}) => {
  const [imgFailed, setImgFailed] = useState<boolean>(false);

  useEffect(() => {
    setImgFailed(false);
  }, [avatarUrl]);

  const palette = AVATAR_PALETTE[color] ?? AVATAR_PALETTE.emerald;
  const initials = getInitials(name);
  const ringCls = showRing ? `ring-2 ${palette.ring}` : '';
  const showPhoto = Boolean(avatarUrl && !imgFailed);
  const bgAndTextCls = showPhoto
    ? 'bg-zinc-200 dark:bg-zinc-800'
    : `${palette.bg} ${palette.text}`;
  const baseCls = `${SIZE_CLASSES[size]} ${bgAndTextCls} ${ringCls} rounded-full inline-flex items-center justify-center font-bold tracking-tight select-none shrink-0 shadow-sm overflow-hidden ${className}`;

  const content = showPhoto ? (
    <img
      src={avatarUrl}
      alt={name}
      loading="lazy"
      onError={() => setImgFailed(true)}
      className="w-full h-full object-cover rounded-full"
    />
  ) : (
    initials
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        title={title || `Vezi profilul lui ${name}`}
        aria-label={`Vezi profilul lui ${name}`}
        className={`${baseCls} transition-transform duration-150 hover:scale-105 active:scale-95 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-1 cursor-pointer`}
      >
        {content}
      </button>
    );
  }

  return (
    <div
      className={baseCls}
      title={title || name}
      aria-hidden={showPhoto ? undefined : 'true'}
    >
      {content}
    </div>
  );
};
