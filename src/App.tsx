/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { HeroBanner } from './components/HeroBanner';
import { InputPane } from './components/InputPane';
import { OutputPane } from './components/OutputPane';
import { SAMPLE_PRESETS } from './data/samples';
import type {
  GrammarResult,
  InputMode,
  McqsResult,
  OutputTab,
  PdfUploadData,
  QuestionsResult,
  SummaryLength,
  SummaryResult,
  TargetLanguage,
  VideoStoryboardResult,
  VideoTone,
  VideoVisualTheme,
  VideoVoice,
} from './types/summarizer';
import {
  checkGrammarWithApi,
  computeReadingMetrics,
  countWords,
  extractTextFromPdfFile,
  formatDuration,
  generateMcqsWithApi,
  generateQuestionsWithApi,
  generateVideoStoryboardWithApi,
  resolveWebUrlContent,
  summarizeWithApi,
} from './utils/summarizer';

export default function App() {
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem('studio-theme') === 'dark';
  });

  useEffect(() => {
    const root = document.documentElement;
    if (isDarkMode) {
      root.classList.add('dark');
      localStorage.setItem('studio-theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('studio-theme', 'light');
    }
  }, [isDarkMode]);

  const workspaceRef = useRef<HTMLDivElement>(null);

  const [inputMode, setInputMode] = useState<InputMode>('text');
  const [rawText, setRawText] = useState<string>('');
  const [pdfData, setPdfData] = useState<PdfUploadData | null>(null);
  const [urlInput, setUrlInput] = useState<string>('');
  const [urlPreview, setUrlPreview] = useState<{
    title: string;
    text: string;
    presetId?: string;
  } | null>(null);
  const [isFetchingUrl, setIsFetchingUrl] = useState<boolean>(false);
  const [isExtractingPdf, setIsExtractingPdf] = useState<boolean>(false);

  const [summaryLength, setSummaryLength] = useState<SummaryLength>('medium');
  const [targetLanguage, setTargetLanguage] = useState<TargetLanguage>('English');

  const [activeTab, setActiveTab] = useState<OutputTab>('summary');
  const [activeToolLoading, setActiveToolLoading] = useState<
    'summary' | 'questions' | 'mcqs' | 'grammar' | 'video' | null
  >(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  const [summaryResult, setSummaryResult] = useState<SummaryResult | null>(null);
  const [questionsResult, setQuestionsResult] = useState<QuestionsResult | null>(null);
  const [mcqsResult, setMcqsResult] = useState<McqsResult | null>(null);
  const [grammarResult, setGrammarResult] = useState<GrammarResult | null>(null);
  const [videoResult, setVideoResult] = useState<VideoStoryboardResult | null>(null);
  const [videoDurationMinutes, setVideoDurationMinutes] = useState<number>(3);
  const [videoVoice, setVideoVoice] = useState<VideoVoice>('Kore');
  const [videoTone, setVideoTone] = useState<VideoTone>('Clear Educator');
  const [videoVisualTheme, setVideoVisualTheme] = useState<VideoVisualTheme>('mint-studio');
  const [appliedFixIds, setAppliedFixIds] = useState<string[]>([]);

  const activeSourceText = useMemo(() => {
    if (inputMode === 'text') return rawText;
    if (inputMode === 'pdf') return pdfData?.extractedText || '';
    return urlPreview?.text || '';
  }, [inputMode, rawText, pdfData, urlPreview]);

  const sourceMetrics = useMemo(
    () => computeReadingMetrics(activeSourceText),
    [activeSourceText],
  );

  const summaryMetrics = useMemo(() => {
    if (!summaryResult) return null;
    return computeReadingMetrics(
      [
        summaryResult.overview,
        ...summaryResult.takeaways,
        summaryResult.conclusion || '',
      ].join(' '),
    );
  }, [summaryResult]);

  const scrollToWorkspace = () => {
    workspaceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleStartAnalyzing = () => {
    scrollToWorkspace();
    setTimeout(() => {
      const textarea = document.getElementById('source-textarea') as HTMLTextAreaElement | null;
      const urlField = document.getElementById('source-url-input') as HTMLInputElement | null;
      if (inputMode === 'text') textarea?.focus();
      else if (inputMode === 'url') urlField?.focus();
    }, 300);
  };

  const handleInputModeChange = (mode: InputMode) => {
    setInputMode(mode);
    setValidationError(null);
  };

  const handleRawTextChange = (value: string) => {
    setRawText(value);
    if (validationError) setValidationError(null);
  };

  const handleUrlInputChange = (value: string) => {
    setUrlInput(value);
    setUrlPreview(null);
    if (validationError) setValidationError(null);
  };

  const handlePdfFileSelected = async (file: File) => {
    setValidationError(null);
    const isPdf =
      file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    const isTxt =
      file.type === 'text/plain' || file.name.toLowerCase().endsWith('.txt');

    if (!isPdf && !isTxt) {
      setValidationError('Please upload a valid .pdf or .txt document.');
      return;
    }

    if (file.size > 25 * 1024 * 1024) {
      setValidationError('File exceeds the 25 MB size limit.');
      return;
    }

    setIsExtractingPdf(true);
    try {
      const extracted = await extractTextFromPdfFile(file);
      setPdfData({
        fileName: file.name,
        fileSizeBytes: file.size,
        pageCount: extracted.pageCount,
        extractedText: extracted.text,
        extractionMode: extracted.extractionMode,
      });
    } catch (err) {
      setValidationError(
        err instanceof Error
          ? err.message
          : 'Could not read the uploaded file. Please try another document.',
      );
    } finally {
      setIsExtractingPdf(false);
    }
  };

  const handleFetchUrlPreview = async () => {
    setValidationError(null);
    setIsFetchingUrl(true);
    try {
      const resolved = await resolveWebUrlContent(urlInput);
      if (!resolved.valid) {
        setValidationError(
          resolved.error || 'Enter a valid web URL (for example, https://example.org/article).',
        );
        return;
      }
      setUrlInput(resolved.normalizedUrl);
      setUrlPreview({
        title: resolved.title,
        text: resolved.text,
        presetId: resolved.presetId,
      });
    } catch {
      setValidationError('Failed to fetch content from the URL.');
    } finally {
      setIsFetchingUrl(false);
    }
  };

  const handleLoadSample = (presetId: string) => {
    const preset = SAMPLE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setValidationError(null);

    if (inputMode === 'url') {
      setUrlInput(preset.url);
      setUrlPreview({
        title: preset.urlTitle,
        text: preset.text,
        presetId: preset.id,
      });
    } else {
      setInputMode('text');
      setRawText(preset.text);
    }
    scrollToWorkspace();
  };

  const handleResetAll = () => {
    setRawText('');
    setPdfData(null);
    setUrlInput('');
    setUrlPreview(null);
    setSummaryResult(null);
    setQuestionsResult(null);
    setMcqsResult(null);
    setGrammarResult(null);
    setVideoResult(null);
    setAppliedFixIds([]);
    setValidationError(null);
    setActiveTab('summary');
  };

  const resolveActiveSource = async (): Promise<{
    text: string;
    title: string;
  } | null> => {
    if (inputMode === 'text') {
      const trimmed = rawText.trim();
      if (!trimmed || countWords(trimmed) < 8) {
        setValidationError('Please enter at least 8 words of text before running analysis.');
        return null;
      }
      const firstLine = trimmed.split(/[.!?\n]/)[0]?.trim() || 'Pasted Text';
      return {
        text: trimmed,
        title: firstLine.length > 52 ? `${firstLine.slice(0, 52)}...` : firstLine,
      };
    }

    if (inputMode === 'pdf') {
      if (!pdfData) {
        setValidationError('Please upload or drop a PDF or TXT document first.');
        return null;
      }
      return {
        text: pdfData.extractedText,
        title: pdfData.fileName,
      };
    }

    if (urlPreview?.text) {
      return { text: urlPreview.text, title: urlPreview.title };
    }

    setIsFetchingUrl(true);
    try {
      const resolved = await resolveWebUrlContent(urlInput);
      if (!resolved.valid) {
        setValidationError(
          resolved.error || 'Please enter a valid article URL (e.g. https://example.org/article).',
        );
        return null;
      }
      setUrlInput(resolved.normalizedUrl);
      setUrlPreview({
        title: resolved.title,
        text: resolved.text,
        presetId: resolved.presetId,
      });
      return {
        text: resolved.text,
        title: resolved.title,
      };
    } finally {
      setIsFetchingUrl(false);
    }
  };

  const handleSummarize = async () => {
    if (activeToolLoading) return;
    setValidationError(null);
    const source = await resolveActiveSource();
    if (!source) return;

    setActiveTab('summary');
    setActiveToolLoading('summary');
    try {
      const result = await summarizeWithApi({
        inputMode,
        sourceText: source.text,
        sourceTitle: source.title,
        length: summaryLength,
        language: targetLanguage,
      });
      setSummaryResult(result);
    } catch (err) {
      setValidationError(err instanceof Error ? err.message : 'Failed to generate summary.');
    } finally {
      setActiveToolLoading(null);
    }
  };

  const handleGenerateQuestions = async () => {
    if (activeToolLoading) return;
    setValidationError(null);
    const source = await resolveActiveSource();
    if (!source) return;

    setActiveTab('questions');
    setActiveToolLoading('questions');
    try {
      const result = await generateQuestionsWithApi({
        text: source.text,
        language: targetLanguage,
        count: 6,
      });
      setQuestionsResult(result);
    } catch (err) {
      setValidationError(err instanceof Error ? err.message : 'Failed to generate study questions.');
    } finally {
      setActiveToolLoading(null);
    }
  };

  const handleGenerateMcqs = async () => {
    if (activeToolLoading) return;
    setValidationError(null);
    const source = await resolveActiveSource();
    if (!source) return;

    setActiveTab('mcqs');
    setActiveToolLoading('mcqs');
    try {
      const result = await generateMcqsWithApi({
        text: source.text,
        language: targetLanguage,
        count: 5,
      });
      setMcqsResult(result);
    } catch (err) {
      setValidationError(err instanceof Error ? err.message : 'Failed to create MCQ quiz.');
    } finally {
      setActiveToolLoading(null);
    }
  };

  const handleCheckGrammar = async () => {
    if (activeToolLoading) return;
    setValidationError(null);
    const source = await resolveActiveSource();
    if (!source) return;

    setActiveTab('grammar');
    setActiveToolLoading('grammar');
    setAppliedFixIds([]);
    try {
      const result = await checkGrammarWithApi({ text: source.text });
      setGrammarResult(result);
    } catch (err) {
      setValidationError(
        err instanceof Error ? err.message : 'Failed to check grammar and spelling.',
      );
    } finally {
      setActiveToolLoading(null);
    }
  };

  const handleGenerateVideo = async (overrideDurationMinutes?: number) => {
    if (activeToolLoading) return;
    setValidationError(null);
    const source = await resolveActiveSource();
    if (!source) return;

    const targetMinutes = overrideDurationMinutes ?? videoDurationMinutes;
    setActiveTab('video');
    setActiveToolLoading('video');
    try {
      const result = await generateVideoStoryboardWithApi({
        text: source.text,
        durationMinutes: targetMinutes,
        language: targetLanguage,
        tone: videoTone,
        visualTheme: videoVisualTheme,
        voice: videoVoice,
        sourceTitle: source.title,
      });
      setVideoResult(result);
    } catch (err) {
      setValidationError(
        err instanceof Error ? err.message : 'Failed to generate animated video.',
      );
    } finally {
      setActiveToolLoading(null);
    }
  };

  const handleApplyGrammarFix = (
    issueId: string,
    original: string,
    suggestion: string,
  ) => {
    if (inputMode !== 'text') return;
    setRawText((prev) => (prev.includes(original) ? prev.replace(original, suggestion) : prev));
    setAppliedFixIds((prev) => (prev.includes(issueId) ? prev : [...prev, issueId]));
  };

  const handleApplyAllGrammarFixes = () => {
    if (inputMode !== 'text' || !grammarResult) return;
    setRawText(grammarResult.correctedText);
    setAppliedFixIds(grammarResult.issues.map((i) => i.id));
  };

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-b from-[#F4FAF7] via-[#FAFDFB] to-white dark:from-[#060D0B] dark:via-[#091411] dark:to-[#060D0B] text-slate-900 dark:text-slate-100 transition-colors">
      {/* Top Bar (3-zone contract) */}
      <header className="sticky top-0 z-30 bg-white/90 dark:bg-[#08120F]/90 backdrop-blur-md border-b border-emerald-200/70 dark:border-emerald-900/50">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              handleResetAll();
            }}
            className="text-lg font-bold tracking-tight whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded"
          >
            <span className="text-[#047857] dark:text-emerald-400">Text</span>
            <span className="text-slate-950 dark:text-white">Mint</span>
          </a>

          <nav
            aria-label="Sample documents"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300"
          >
            {SAMPLE_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleLoadSample(preset.id)}
                className="hover:text-[#047857] dark:hover:text-emerald-400 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded"
              >
                {preset.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleResetAll}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#047857] hover:bg-[#065F46] rounded-xl shadow-sm shadow-emerald-700/20 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
            >
              New Document
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col gap-6">
        {/* Atmospheric Hero Section */}
        <HeroBanner onStartAnalyzing={handleStartAnalyzing} />

        {/* Workspace Telemetry & Theme Toolbar */}
        <div
          ref={workspaceRef}
          className="scroll-mt-20 flex flex-wrap items-center justify-between gap-4 pt-1"
        >
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
            {sourceMetrics.wordCount > 0 ? (
              <>
                <span className="font-semibold text-[#047857] dark:text-emerald-400 font-mono tabular-nums">
                  Text: {formatDuration(sourceMetrics.standardReadSeconds)} read
                </span>
                {summaryMetrics && summaryMetrics.wordCount > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-teal-700 dark:text-teal-400 font-mono tabular-nums">
                      Summary: {formatDuration(summaryMetrics.standardReadSeconds)} read
                    </span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {formatDuration(sourceMetrics.speakingSeconds)} speaking
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {sourceMetrics.wordCount.toLocaleString()} words
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Grade {sourceMetrics.gradeLevel} ({sourceMetrics.complexityLabel})
                </span>
              </>
            ) : (
              <span>
                Paste text, drop a PDF, or enter a web URL below to estimate reading time and run TextMint analysis
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => setIsDarkMode((prev) => !prev)}
            aria-label={isDarkMode ? 'Switch to light theme' : 'Switch to dark theme'}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-[#0B1613] border border-emerald-200/80 dark:border-emerald-900/50 hover:bg-[#ECF7F2] dark:hover:bg-[#11241E] rounded-xl transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          >
            {isDarkMode ? (
              <>
                <Sun className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Light</span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Dark</span>
              </>
            )}
          </button>
        </div>

        {/* Split-Pane Studio */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch pb-4">
          <InputPane
            inputMode={inputMode}
            onInputModeChange={handleInputModeChange}
            rawText={rawText}
            onRawTextChange={handleRawTextChange}
            pdfData={pdfData}
            isExtractingPdf={isExtractingPdf}
            onPdfFileSelected={handlePdfFileSelected}
            onClearPdf={() => setPdfData(null)}
            urlInput={urlInput}
            onUrlInputChange={handleUrlInputChange}
            urlPreview={urlPreview}
            isFetchingUrl={isFetchingUrl}
            onFetchUrlPreview={handleFetchUrlPreview}
            summaryLength={summaryLength}
            onSummaryLengthChange={setSummaryLength}
            targetLanguage={targetLanguage}
            onTargetLanguageChange={setTargetLanguage}
            metrics={sourceMetrics}
            activeToolLoading={activeToolLoading}
            validationError={validationError}
            onSummarize={handleSummarize}
            onGenerateQuestions={handleGenerateQuestions}
            onGenerateMcqs={handleGenerateMcqs}
            onCheckGrammar={handleCheckGrammar}
            onGenerateVideo={() => handleGenerateVideo()}
            onLoadSample={handleLoadSample}
          />

          <OutputPane
            activeTab={activeTab}
            onTabChange={setActiveTab}
            summaryResult={summaryResult}
            questionsResult={questionsResult}
            mcqsResult={mcqsResult}
            grammarResult={grammarResult}
            videoResult={videoResult}
            videoDurationMinutes={videoDurationMinutes}
            onVideoDurationChange={setVideoDurationMinutes}
            videoVoice={videoVoice}
            onVideoVoiceChange={setVideoVoice}
            videoTone={videoTone}
            onVideoToneChange={setVideoTone}
            videoVisualTheme={videoVisualTheme}
            onVideoVisualThemeChange={setVideoVisualTheme}
            sourceMetrics={sourceMetrics}
            activeToolLoading={activeToolLoading}
            onRunSummarize={handleSummarize}
            onRunQuestions={handleGenerateQuestions}
            onRunMcqs={handleGenerateMcqs}
            onRunGrammar={handleCheckGrammar}
            onRunVideo={handleGenerateVideo}
            onVideoError={(msg) => setValidationError(msg)}
            onApplyGrammarFix={handleApplyGrammarFix}
            onApplyAllGrammarFixes={handleApplyAllGrammarFixes}
            appliedFixIds={appliedFixIds}
            canApplyGrammarToSource={inputMode === 'text'}
          />
        </div>
      </main>

      <footer className="border-t border-emerald-200/70 dark:border-emerald-900/50 bg-white/80 dark:bg-[#08120F]/80">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <span className="font-semibold text-slate-800 dark:text-slate-200">
            TextMint
          </span>
          <span>
            Summaries · Study Questions · MCQ Quizzes · Grammar Check · Reading Time · Animated Video
          </span>
        </div>
      </footer>
    </div>
  );
}
