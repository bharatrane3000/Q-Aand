import React from 'react';
import Image from 'next/image';

export function Avatar({
  src,
  name,
  size = 36,
  className = '',
}: {
  src?: string | null;
  name: string;
  size?: number;
  className?: string;
}) {
  const initials = (name || 'U')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  if (src) {
    return (
      <Image
        src={src}
        alt={name}
        width={size}
        height={size}
        style={{ width: size, height: size }}
        className={`rounded-full object-cover border border-white/10 shrink-0 ${className}`}
      />
    );
  }

  return (
    <div
      style={{ width: size, height: size, fontSize: Math.max(11, Math.round(size * 0.38)) }}
      className={`rounded-full bg-gradient-to-br from-indigo-500/80 to-cyan-500/80 text-white font-semibold flex items-center justify-center shrink-0 border border-white/15 ${className}`}
      aria-label={name}
    >
      {initials}
    </div>
  );
}
