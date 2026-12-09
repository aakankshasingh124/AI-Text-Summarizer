import React from 'react';
import { ArrowRight } from 'lucide-react';
import { StudioVisual } from './StudioVisual';

interface HeroBannerProps {
  onStartAnalyzing: () => void;
}

export const HeroBanner: React.FC<HeroBannerProps> = ({
  onStartAnalyzing,
}) => {
  return (
    <section
      aria-label="TextMint workspace overview"
      className="relative overflow-hidden rounded-3xl border border-emerald-200/80 dark:border-emerald-900/50 bg-[radial-gradient(ellipse_at_top_left,_#DDF5EA_0%,_#EFFBF5_42%,_#FFFFFF_82%,_#E6F7F0_100%)] dark:bg-[radial-gradient(ellipse_at_top_left,_#0D241C_0%,_#091612_55%,_#060D0B_100%)] px-6 py-8 sm:px-10 sm:py-10 lg:px-12 lg:py-11 shadow-[0_18px_50px_-18px_rgba(4,120,87,0.14)]"
    >
      {/* Subtle botanical mint atmospheric accents */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -left-20 h-72 w-72 rounded-full bg-emerald-300/25 dark:bg-emerald-600/15 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 right-8 h-80 w-80 rounded-full bg-teal-300/20 dark:bg-teal-600/15 blur-3xl"
      />

      <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Left Editorial Copy & Single Primary Action */}
        <div className="lg:col-span-7 space-y-5">
          <p className="text-xs font-semibold tracking-wide text-[#047857] dark:text-emerald-400">
            TextMint Editorial Studio
          </p>

          <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight leading-[1.12] text-slate-950 dark:text-white max-w-xl">
            Read Faster. Mint Clarity. Master Every Document.
          </h1>

          <p className="text-[15px] sm:text-base leading-relaxed text-slate-600 dark:text-slate-300 max-w-lg">
            Paste notes, upload a PDF, or extract any public web article to create executive summaries, study questions, interactive MCQs, reading time reports, grammar fixes, and narrated animated videos.
          </p>

          <div className="pt-1">
            <button
              type="button"
              onClick={onStartAnalyzing}
              className="inline-flex items-center justify-center gap-2 px-6 py-2.5 min-h-[44px] rounded-xl bg-[#047857] hover:bg-[#065F46] active:bg-[#064E3B] text-white text-sm font-semibold shadow-sm shadow-emerald-700/20 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900"
            >
              <span>Start Analyzing</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Right Editorial Notebook Visual */}
        <div className="lg:col-span-5 flex items-center justify-center">
          <div className="w-full max-w-[390px] aspect-[4/3]">
            <StudioVisual
              variant="hero-notebook"
              alt="Open minimalist editorial notebook with printed typography and an emerald pen on pale mint stone"
              className="w-full h-full rounded-2xl shadow-[0_20px_44px_-16px_rgba(4,120,87,0.22)]"
            />
          </div>
        </div>
      </div>
    </section>
  );
};
