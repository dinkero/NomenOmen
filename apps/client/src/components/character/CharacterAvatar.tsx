// ---------------------------------------------------------------------------
// CharacterAvatar — circular portrait with upload + fallback initial
//
// Props:
//   name        — character name (used for fallback initial + color seed)
//   portraitUrl — current portrait URL or null
//   size        — 'sm' | 'md' | 'lg'  (default 'md')
//   editable    — show the upload overlay on hover  (default false)
//   onUpload    — called with a base64 data URL when the user picks an image
// ---------------------------------------------------------------------------

import { useRef } from 'react';

interface CharacterAvatarProps {
  name: string;
  portraitUrl?: string | null;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  editable?: boolean;
  onUpload?: (dataUrl: string) => void;
  className?: string;
}

/** Stable color from character name — gives each character a unique avatar colour. */
function nameColor(name: string): string {
  const colors = [
    '#7c3aed', // violet
    '#0ea5e9', // sky
    '#16a34a', // green
    '#ea580c', // orange
    '#db2777', // pink
    '#0891b2', // cyan
    '#ca8a04', // yellow
    '#dc2626', // red
    '#7e22ce', // purple
    '#0d9488', // teal
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return colors[Math.abs(hash) % colors.length] ?? '#7c3aed';
}

const SIZE_MAP = {
  sm: { wh: 'h-8 w-8',   text: 'text-xs',  input: 'text-[8px]' },
  md: { wh: 'h-16 w-16', text: 'text-xl',  input: 'text-xs' },
  lg: { wh: 'h-24 w-24', text: 'text-3xl', input: 'text-xs' },
  xl: { wh: 'h-32 w-32', text: 'text-4xl', input: 'text-xs' },
};

export function CharacterAvatar({
  name,
  portraitUrl,
  size = 'md',
  editable = false,
  onUpload,
  className = '',
}: CharacterAvatarProps) {
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUpload?.(reader.result);
      }
    };
    reader.readAsDataURL(file);
    // Reset input so the same file can be re-selected
    e.target.value = '';
  };

  const initial = (name[0] ?? '?').toUpperCase();
  const bg = nameColor(name);
  const { wh, text } = SIZE_MAP[size];

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-full ${wh} ${className}`}
      style={{ backgroundColor: portraitUrl ? undefined : bg }}
      title={editable ? 'Click to change portrait' : name}
      onClick={editable ? () => fileRef.current?.click() : undefined}
    >
      {portraitUrl ? (
        <img
          src={portraitUrl}
          alt={name}
          className="h-full w-full object-cover"
        />
      ) : (
        <span
          className={`flex h-full w-full items-center justify-center font-bold text-white ${text}`}
        >
          {initial}
        </span>
      )}

      {/* Upload overlay */}
      {editable && (
        <>
          <div className="absolute inset-0 flex cursor-pointer items-center justify-center rounded-full bg-black/0 transition-all hover:bg-black/50">
            <span className="text-white opacity-0 transition-opacity hover:opacity-100 text-xs text-center px-1 leading-tight pointer-events-none group-hover:opacity-100">
              📷
            </span>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleFileChange}
          />
        </>
      )}
    </div>
  );
}
