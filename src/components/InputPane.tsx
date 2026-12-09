import React, { useRef, useState } from 'react';
import {
  FileText,
  Globe,
  Loader2,
  Trash2,
  Upload,
  AlertCircle,
  ArrowRight,
  ChevronDown,
  HelpCircle,
  CheckSquare,
  SpellCheck,
  Video,
} from 'lucide-react';
import { StudioVisual } from './StudioVisual';
import {
  SAMPLE_PRESETS,
  SUMMARY_LENGTH_OPTIONS,
  TARGET_LANGUAGES,
} from '../data/samples';
import type {
  InputMode,
  PdfUploadData,
  ReadingMetrics,
  SummaryLength,
  TargetLanguage,
} from '../types/summarizer';
import { formatDuration } from '../utils/summarizer';

interface InputPaneProps {
  inputMode: InputMode;
  onInputModeChange: (mode: InputMode) => void;
  rawText: string;
  onRawTextChange: (value: string) => void;
  pdfData: PdfUploadData | null;
  isExtractingPdf: boolean;
  onPdfFileSelected: (file: File) => Promise<void>;
  onClearPdf: () => void;
  urlInput: string;
  onUrlInputChange: (value: string) => void;
  urlPreview: { title: string; text: string } | null;
  isFetchingUrl: boolean;
  onFetchUrlPreview: () => Promise<void>;
  summaryLength: SummaryLength;
  onSummaryLengthChange: (length: SummaryLength) => void;
  targetLanguage: TargetLanguage;
  onTargetLanguageChange: (language: TargetLanguage) => void;
  metrics: ReadingMetrics;
  activeToolLoading: 'summary' | 'questions' | 'mcqs' | 'grammar' | 'video' | null;
  validationError: string | null;
  onSummarize: () => void;
  onGenerateQuestions: () => void;
  onGenerateMcqs: () => void;
  onCheckGrammar: () => void;
  onGenerateVideo: () => void;
  onLoadSample: (presetId: string) => void;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const InputPane: React.FC<InputPaneProps> = ({
  inputMode,
  onInputModeChange,
  rawText,
  onRawTextChange,
  pdfData,
  isExtractingPdf,
  onPdfFileSelected,
  onClearPdf,
  urlInput,
  onUrlInputChange,
  urlPreview,
  isFetchingUrl,
  onFetchUrlPreview,
  summaryLength,
  onSummaryLengthChange,
  targetLanguage,
  onTargetLanguageChange,
  metrics,
  activeToolLoading,
  validationError,
  onSummarize,
  onGenerateQuestions,
  onGenerateMcqs,
  onCheckGrammar,
  onGenerateVideo,
  onLoadSample,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const isBusy = activeToolLoading !== null || isExtractingPdf;

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      await onPdfFileSelected(file);
    }
  };

  const handleFileInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      await onPdfFileSelected(file);
    }
    e.target.value = '';
  };

  return (
    <section
      aria-label="Source document input"
      className="flex flex-col bg-white/95 dark:bg-[#0B1613]/95 border border-emerald-200/75 dark:border-emerald-900/50 rounded-2xl overflow-hidden min-h-[560px] lg:h-full shadow-[0_14px_38px_-14px_rgba(4,120,87,0.09)]"
    >
      {/* Pane Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-emerald-100 dark:border-emerald-900/50">
        <div className="flex items-baseline gap-3 min-w-0">
          <h2 className="text-[15px] font-semibold text-slate-950 dark:text-white tracking-tight whitespace-nowrap">
            Source Document
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
            {metrics.wordCount} words · {formatDuration(metrics.standardReadSeconds)} read
          </span>
        </div>

        {/* Input Mode Tabs */}
        <div
          role="tablist"
          aria-label="Input source type"
          className="inline-flex items-center p-1 bg-[#ECF7F2] dark:bg-[#10221C] rounded-xl"
        >
          <button
            type="button"
            role="tab"
            aria-selected={inputMode === 'text'}
            onClick={() => onInputModeChange('text')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
              inputMode === 'text'
                ? 'bg-white dark:bg-[#07110E] text-[#047857] dark:text-emerald-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-100'
            }`}
          >
            <FileText className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Paste Text</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={inputMode === 'pdf'}
            onClick={() => onInputModeChange('pdf')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
              inputMode === 'pdf'
                ? 'bg-white dark:bg-[#07110E] text-[#047857] dark:text-emerald-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-100'
            }`}
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Upload PDF</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={inputMode === 'url'}
            onClick={() => onInputModeChange('url')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
              inputMode === 'url'
                ? 'bg-white dark:bg-[#07110E] text-[#047857] dark:text-emerald-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-100'
            }`}
          >
            <Globe className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Web URL</span>
          </button>
        </div>
      </div>

      {/* Input Area */}
      <div className="flex-1 flex flex-col p-6 gap-4 min-h-0">
        {inputMode === 'text' && (
          <div className="flex-1 flex flex-col gap-3 min-h-0">
            <label htmlFor="source-textarea" className="sr-only">
              Paste or type text to analyze
            </label>
            <textarea
              id="source-textarea"
              value={rawText}
              onChange={(e) => onRawTextChange(e.target.value)}
              placeholder="Paste an article, essay, lecture notes, meeting transcript, or draft here to summarize, generate questions & MCQs, estimate reading time, check grammar, or create an animated video..."
              className="studio-scroll flex-1 w-full min-h-[250px] resize-none rounded-xl border border-emerald-200/80 dark:border-emerald-900/50 bg-[#F7FCF9] dark:bg-[#07110E]/70 px-4 py-3.5 text-[15px] leading-[1.65] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-[#07110E] focus:border-[#047857] dark:focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-600/15 transition-colors"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="text-slate-400 dark:text-slate-500">Samples:</span>
                {SAMPLE_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onLoadSample(preset.id)}
                    className="text-slate-600 dark:text-slate-300 hover:text-[#047857] dark:hover:text-emerald-400 underline underline-offset-4 decoration-emerald-200 dark:decoration-emerald-800 hover:decoration-[#047857] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              {rawText.trim().length > 0 && (
                <button
                  type="button"
                  onClick={() => onRawTextChange('')}
                  className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Clear</span>
                </button>
              )}
            </div>
          </div>
        )}

        {inputMode === 'pdf' && (
          <div className="flex-1 flex flex-col gap-4 min-h-0">
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,application/pdf,.txt,text/plain"
              onChange={handleFileInputChange}
              className="hidden"
              aria-label="Upload PDF file"
            />

            {isExtractingPdf ? (
              <div className="flex-1 min-h-[270px] flex flex-col items-center justify-center text-center p-8 rounded-xl border border-dashed border-emerald-300 dark:border-emerald-800 bg-[radial-gradient(ellipse_at_top,_#ECF7F2_0%,_#FFFFFF_100%)] dark:bg-none dark:bg-[#07110E]/50">
                <div className="w-11 h-11 rounded-xl bg-white dark:bg-[#0B1613] border border-emerald-200/80 dark:border-emerald-900/50 shadow-xs flex items-center justify-center mb-4 text-[#047857] dark:text-emerald-400">
                  <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                </div>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100 mb-1">
                  Extracting text from your document...
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm leading-relaxed">
                  Reading document pages and formatting text for analysis.
                </p>
              </div>
            ) : !pdfData ? (
              <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                className={`flex-1 min-h-[270px] flex flex-col items-center justify-center text-center p-6 rounded-xl border border-dashed transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                  isDragging
                    ? 'border-[#047857] bg-[#ECF7F2] dark:bg-emerald-950/30'
                    : 'border-emerald-200 dark:border-emerald-900/50 bg-[radial-gradient(ellipse_at_top,_#EFFAF5_0%,_#FFFFFF_100%)] dark:bg-none dark:bg-[#07110E]/40 hover:border-emerald-500 dark:hover:border-emerald-700'
                }`}
              >
                <StudioVisual
                  variant="upload-folder"
                  alt="Neatly stacked document pages in a sage-mint folder"
                  className="w-44 h-32 mb-4"
                />
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100 mb-1">
                  Drop your PDF or TXT document here, or click to browse
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm leading-relaxed">
                  Supports files up to 25 MB. Extracted text appears for inspection before running any analysis tool.
                </p>
              </div>
            ) : (
              <div className="flex-1 flex flex-col gap-3 min-h-0">
                <div className="flex items-center justify-between gap-4 px-4 py-3 rounded-xl border border-emerald-200/80 dark:border-emerald-900/50 bg-[#F4FAF7] dark:bg-[#07110E]/60">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {pdfData.fileName}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                      {formatFileSize(pdfData.fileSizeBytes)} · {pdfData.pageCount}{' '}
                      {pdfData.pageCount === 1 ? 'page' : 'pages'} ·{' '}
                      {pdfData.extractionMode === 'stream'
                        ? 'PDF text extracted'
                        : 'OCR text extracted'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#0B1613] border border-emerald-200 dark:border-emerald-800 rounded-lg hover:bg-emerald-50 dark:hover:bg-[#11241E] transition-colors whitespace-nowrap"
                    >
                      Replace
                    </button>
                    <button
                      type="button"
                      onClick={onClearPdf}
                      className="p-1.5 text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400 rounded-lg transition-colors"
                      aria-label="Remove uploaded PDF"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className="flex-1 flex flex-col min-h-0">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                    Extracted Document Preview
                  </span>
                  <div className="studio-scroll flex-1 min-h-[190px] max-h-[290px] overflow-y-auto rounded-xl border border-emerald-200/80 dark:border-emerald-900/50 bg-[#F7FCF9] dark:bg-[#07110E]/50 px-4 py-3 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                    {pdfData.extractedText}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {inputMode === 'url' && (
          <div className="flex-1 flex flex-col gap-4 min-h-0">
            <div className="flex flex-col gap-2">
              <label
                htmlFor="source-url-input"
                className="text-xs font-medium text-slate-600 dark:text-slate-400"
              >
                Article or Web Page URL
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="source-url-input"
                  type="url"
                  value={urlInput}
                  onChange={(e) => onUrlInputChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      onFetchUrlPreview();
                    }
                  }}
                  placeholder="https://en.wikipedia.org/wiki/Artificial_intelligence"
                  className="flex-1 min-h-[42px] rounded-xl border border-emerald-200/80 dark:border-emerald-900/50 bg-[#F7FCF9] dark:bg-[#07110E]/60 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-[#07110E] focus:border-[#047857] dark:focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-600/15 transition-colors"
                />
                <button
                  type="button"
                  onClick={onFetchUrlPreview}
                  disabled={isFetchingUrl}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[42px] text-xs font-semibold text-[#047857] dark:text-emerald-300 bg-[#ECF7F2] dark:bg-[#10221C] hover:bg-[#D9F1E6] dark:hover:bg-[#163027] border border-emerald-200/80 dark:border-emerald-800 rounded-xl transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                >
                  {isFetchingUrl ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      <span>Fetching...</span>
                    </>
                  ) : (
                    <span>Fetch Article</span>
                  )}
                </button>
              </div>
            </div>

            {urlPreview ? (
              <div className="flex-1 flex flex-col min-h-0">
                <div className="pb-2 mb-2 border-b border-emerald-100 dark:border-emerald-900/50">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {urlPreview.title}
                  </p>
                </div>
                <div className="studio-scroll flex-1 min-h-[170px] max-h-[260px] overflow-y-auto rounded-xl border border-emerald-200/80 dark:border-emerald-900/50 bg-[#F7FCF9] dark:bg-[#07110E]/40 px-4 py-3 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                  {urlPreview.text}
                </div>
              </div>
            ) : (
              <div className="flex-1 min-h-[190px] flex flex-col items-center justify-center text-center px-6 py-6 rounded-xl border border-emerald-200/70 dark:border-emerald-900/50 bg-[radial-gradient(ellipse_at_top,_#EFFAF5_0%,_#FFFFFF_100%)] dark:bg-none dark:bg-[#07110E]/30">
                <StudioVisual
                  variant="web-reading"
                  alt="Digital article reader beside a sage-green pocket notebook"
                  className="w-44 h-32 mb-3.5"
                />
                <p className="text-sm font-medium text-slate-900 dark:text-slate-200 mb-1">
                  Enter any public article URL above
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm leading-relaxed">
                  Click &ldquo;Fetch Article&rdquo; to extract readable content, or click any analysis action below directly.
                </p>
              </div>
            )}
          </div>
        )}

        {validationError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-300 text-xs leading-relaxed"
          >
            <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{validationError}</span>
          </div>
        )}
      </div>

      {/* Controls & Action Suite Footer */}
      <div className="px-6 py-4 border-t border-emerald-100 dark:border-emerald-900/50 bg-[#F4FAF7]/90 dark:bg-[#08120F]/70 space-y-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* Summary Length Dropdown */}
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="summary-length-select"
              className="text-xs font-medium text-slate-600 dark:text-slate-400"
            >
              Summary Length
            </label>
            <div className="relative">
              <select
                id="summary-length-select"
                value={summaryLength}
                onChange={(e) =>
                  onSummaryLengthChange(e.target.value as SummaryLength)
                }
                disabled={isBusy}
                className="w-full appearance-none min-h-[40px] rounded-xl border border-emerald-200/80 dark:border-emerald-900/50 bg-white dark:bg-[#0B1613] pl-3 pr-8 py-2 text-xs sm:text-sm font-medium text-slate-900 dark:text-slate-100 focus:border-[#047857] focus:outline-none focus:ring-2 focus:ring-emerald-600/15 disabled:opacity-60 cursor-pointer"
              >
                {SUMMARY_LENGTH_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label} — {opt.description}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="w-4 h-4 text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
            </div>
          </div>

          {/* Target Language Dropdown */}
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="target-language-select"
              className="text-xs font-medium text-slate-600 dark:text-slate-400"
            >
              Output Language
            </label>
            <div className="relative">
              <select
                id="target-language-select"
                value={targetLanguage}
                onChange={(e) =>
                  onTargetLanguageChange(e.target.value as TargetLanguage)
                }
                disabled={isBusy}
                className="w-full appearance-none min-h-[40px] rounded-xl border border-emerald-200/80 dark:border-emerald-900/50 bg-white dark:bg-[#0B1613] pl-3 pr-8 py-2 text-xs sm:text-sm font-medium text-slate-900 dark:text-slate-100 focus:border-[#047857] focus:outline-none focus:ring-2 focus:ring-emerald-600/15 disabled:opacity-60 cursor-pointer"
              >
                {TARGET_LANGUAGES.map((lang) => (
                  <option key={lang.value} value={lang.value}>
                    {lang.value} ({lang.nativeName})
                  </option>
                ))}
              </select>
              <ChevronDown
                className="w-4 h-4 text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <button
            type="button"
            onClick={onSummarize}
            disabled={isBusy}
            className="inline-flex items-center justify-center gap-2 min-h-[42px] px-5 py-2 rounded-xl bg-[#047857] hover:bg-[#065F46] active:bg-[#064E3B] text-white text-xs sm:text-sm font-semibold shadow-sm shadow-emerald-700/20 transition-colors disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900"
          >
            {activeToolLoading === 'summary' ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Summarizing...</span>
              </>
            ) : (
              <>
                <span>Summarize</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onGenerateQuestions}
            disabled={isBusy}
            className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3.5 py-2 rounded-xl border border-emerald-200/80 dark:border-emerald-900/50 bg-white dark:bg-[#0B1613] hover:bg-[#ECF7F2] dark:hover:bg-[#11241E] text-slate-800 dark:text-slate-100 text-xs font-medium transition-colors disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          >
            {activeToolLoading === 'questions' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <HelpCircle className="w-3.5 h-3.5 text-[#047857] dark:text-emerald-400" aria-hidden="true" />
            )}
            <span>Questions</span>
          </button>

          <button
            type="button"
            onClick={onGenerateMcqs}
            disabled={isBusy}
            className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3.5 py-2 rounded-xl border border-emerald-200/80 dark:border-emerald-900/50 bg-white dark:bg-[#0B1613] hover:bg-[#ECF7F2] dark:hover:bg-[#11241E] text-slate-800 dark:text-slate-100 text-xs font-medium transition-colors disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          >
            {activeToolLoading === 'mcqs' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <CheckSquare className="w-3.5 h-3.5 text-[#047857] dark:text-emerald-400" aria-hidden="true" />
            )}
            <span>Create MCQs</span>
          </button>

          <button
            type="button"
            onClick={onCheckGrammar}
            disabled={isBusy}
            className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3.5 py-2 rounded-xl border border-emerald-200/80 dark:border-emerald-900/50 bg-white dark:bg-[#0B1613] hover:bg-[#ECF7F2] dark:hover:bg-[#11241E] text-slate-800 dark:text-slate-100 text-xs font-medium transition-colors disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          >
            {activeToolLoading === 'grammar' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <SpellCheck className="w-3.5 h-3.5 text-[#047857] dark:text-emerald-400" aria-hidden="true" />
            )}
            <span>Grammar Check</span>
          </button>

          <button
            type="button"
            onClick={onGenerateVideo}
            disabled={isBusy}
            className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3.5 py-2 rounded-xl border border-emerald-200/80 dark:border-emerald-900/50 bg-white dark:bg-[#0B1613] hover:bg-[#ECF7F2] dark:hover:bg-[#11241E] text-slate-800 dark:text-slate-100 text-xs font-medium transition-colors disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          >
            {activeToolLoading === 'video' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Video className="w-3.5 h-3.5 text-[#047857] dark:text-emerald-400" aria-hidden="true" />
            )}
            <span>Animated Video</span>
          </button>
        </div>
      </div>
    </section>
  );
};
