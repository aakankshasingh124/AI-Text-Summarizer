import React, { useState } from 'react';
import heroNotebookImg from '../assets/images/hero_textmint_notebook_1796806816213.jpg';
import uploadFolderImg from '../assets/images/studio_notebook_upload_1796806816895.jpg';
import animatedVideoImg from '../assets/images/studio_animated_video_1796806815967.jpg';
import webReadingImg from '../assets/images/studio_web_reading_1796806817832.jpg';
import grammarDeskImg from '../assets/images/studio_grammar_desk_1796806818618.jpg';

export type StudioVisualVariant =
  | 'hero-notebook'
  | 'upload-folder'
  | 'animated-video'
  | 'web-reading'
  | 'grammar-desk';

interface StudioVisualProps {
  variant: StudioVisualVariant;
  alt: string;
  className?: string;
}

const VISUAL_MAP: Record<StudioVisualVariant, { src: string; label: string }> = {
  'hero-notebook': {
    src: heroNotebookImg,
    label: 'TextMint Notebook',
  },
  'upload-folder': {
    src: uploadFolderImg,
    label: 'Document Archive',
  },
  'animated-video': {
    src: animatedVideoImg,
    label: 'Video Studio',
  },
  'web-reading': {
    src: webReadingImg,
    label: 'Article Reader',
  },
  'grammar-desk': {
    src: grammarDeskImg,
    label: 'Editorial Proofing',
  },
};

export const StudioVisual: React.FC<StudioVisualProps> = ({
  variant,
  alt,
  className = '',
}) => {
  const [hasError, setHasError] = useState(false);
  const asset = VISUAL_MAP[variant];

  if (hasError) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex items-center justify-center rounded-xl border border-emerald-200/80 dark:border-emerald-900/60 bg-gradient-to-br from-[#E6F7F0] via-[#F4FAF7] to-white dark:from-[#0C1D17] dark:to-[#07110E] text-xs font-medium text-emerald-800 dark:text-emerald-300 px-4 text-center ${className}`}
      >
        <span>{asset.label}</span>
      </div>
    );
  }

  return (
    <img
      src={asset.src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={`object-cover rounded-xl border border-emerald-900/10 dark:border-emerald-800/40 shadow-sm ${className}`}
    />
  );
};
