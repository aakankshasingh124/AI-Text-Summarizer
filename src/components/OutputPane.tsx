import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  RotateCcw,
  Video,
  XCircle,
} from 'lucide-react';
import { AnimatedVideoPlayer } from './AnimatedVideoPlayer';
import { StudioVisual } from './StudioVisual';
import {
  VIDEO_TONE_OPTIONS,
  VIDEO_VISUAL_THEME_OPTIONS,
  VIDEO_VOICE_OPTIONS,
} from '../data/samples';
import type {
  GrammarResult,
  McqsResult,
  OutputTab,
  QuestionsResult,
  ReadingMetrics,
  SummaryResult,
  VideoStoryboardResult,
  VideoTone,
  VideoVisualTheme,
  VideoVoice,
} from '../types/summarizer';
import {
  computeReadingMetrics,
  formatDuration,
  formatMcqsAsPlainText,
  formatQuestionsAsPlainText,
  formatSummaryAsPlainText,
  formatVideoScriptAsPlainText,
} from '../utils/summarizer';

interface OutputPaneProps {
  activeTab: OutputTab;
  onTabChange: (tab: OutputTab) => void;
  summaryResult: SummaryResult | null;
  questionsResult: QuestionsResult | null;
  mcqsResult: McqsResult | null;
  grammarResult: GrammarResult | null;
  videoResult: VideoStoryboardResult | null;
  videoDurationMinutes: number;
  onVideoDurationChange: (minutes: number) => void;
  videoVoice: VideoVoice;
  onVideoVoiceChange: (voice: VideoVoice) => void;
  videoTone: VideoTone;
  onVideoToneChange: (tone: VideoTone) => void;
  videoVisualTheme: VideoVisualTheme;
  onVideoVisualThemeChange: (theme: VideoVisualTheme) => void;
  sourceMetrics: ReadingMetrics;
  activeToolLoading: 'summary' | 'questions' | 'mcqs' | 'grammar' | 'video' | null;
  onRunSummarize: () => void;
  onRunQuestions: () => void;
  onRunMcqs: () => void;
  onRunGrammar: () => void;
  onRunVideo: (overrideDurationMinutes?: number) => void;
  onVideoError: (message: string) => void;
  onApplyGrammarFix: (issueId: string, original: string, suggestion: string) => void;
  onApplyAllGrammarFixes: () => void;
  appliedFixIds: string[];
  canApplyGrammarToSource: boolean;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

export const OutputPane: React.FC<OutputPaneProps> = ({
  activeTab,
  onTabChange,
  summaryResult,
  questionsResult,
  mcqsResult,
  grammarResult,
  videoResult,
  videoDurationMinutes,
  onVideoDurationChange,
  videoVoice,
  onVideoVoiceChange,
  videoTone,
  onVideoToneChange,
  videoVisualTheme,
  onVideoVisualThemeChange,
  sourceMetrics,
  activeToolLoading,
  onRunSummarize,
  onRunQuestions,
  onRunMcqs,
  onRunGrammar,
  onRunVideo,
  onVideoError,
  onApplyGrammarFix,
  onApplyAllGrammarFixes,
  appliedFixIds,
  canApplyGrammarToSource,
}) => {
  const [copied, setCopied] = useState(false);
  const [revealedQuestionIds, setRevealedQuestionIds] = useState<Record<string, boolean>>({});
  const [selectedMcqAnswers, setSelectedMcqAnswers] = useState<Record<string, number>>({});
  const [showMcqAnswerKey, setShowMcqAnswerKey] = useState(false);

  const toggleQuestionAnswer = (id: string) => {
    setRevealedQuestionIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleAllQuestionAnswers = () => {
    if (!questionsResult) return;
    const allShown = questionsResult.questions.every((q) => revealedQuestionIds[q.id]);
    if (allShown) {
      setRevealedQuestionIds({});
    } else {
      const next: Record<string, boolean> = {};
      questionsResult.questions.forEach((q) => {
        next[q.id] = true;
      });
      setRevealedQuestionIds(next);
    }
  };

  const handleSelectMcqOption = (mcqId: string, optionIndex: number) => {
    setSelectedMcqAnswers((prev) => ({ ...prev, [mcqId]: optionIndex }));
  };

  const handleResetQuiz = () => {
    setSelectedMcqAnswers({});
    setShowMcqAnswerKey(false);
  };

  const summaryMetrics = summaryResult
    ? computeReadingMetrics(
        [
          summaryResult.overview,
          ...summaryResult.takeaways,
          summaryResult.conclusion || '',
        ].join(' '),
      )
    : null;

  const getExportContent = (): { text: string; filename: string } | null => {
    if (activeTab === 'summary' && summaryResult) {
      return {
        text: formatSummaryAsPlainText(summaryResult),
        filename: `summary-${summaryResult.language.toLowerCase()}.txt`,
      };
    }
    if (activeTab === 'questions' && questionsResult) {
      return {
        text: formatQuestionsAsPlainText(questionsResult),
        filename: `study-questions-${questionsResult.language.toLowerCase()}.txt`,
      };
    }
    if (activeTab === 'mcqs' && mcqsResult) {
      return {
        text: formatMcqsAsPlainText(mcqsResult),
        filename: `mcq-quiz-${mcqsResult.language.toLowerCase()}.txt`,
      };
    }
    if (activeTab === 'grammar' && grammarResult) {
      const lines = [
        'GRAMMAR & SPELLING REPORT',
        '========================================',
        grammarResult.overallAssessment,
        '',
        ...grammarResult.issues.map(
          (iss, i) =>
            `${i + 1}. [${iss.type} · ${iss.severity}] "${iss.original}" -> "${iss.suggestion}"\n   ${iss.explanation}`,
        ),
        '',
        'CORRECTED TEXT:',
        grammarResult.correctedText,
      ];
      return {
        text: lines.join('\n'),
        filename: 'grammar-report.txt',
      };
    }
    if (activeTab === 'reading' && sourceMetrics.wordCount > 0) {
      const lines = [
        'READING TIME & READABILITY REPORT',
        '========================================',
        'ORIGINAL TEXT:',
        `  Standard Reading Time (225 WPM): ${formatDuration(sourceMetrics.standardReadSeconds)}`,
        `  Slow / Careful (175 WPM): ${formatDuration(sourceMetrics.slowReadSeconds)}`,
        `  Fast / Skim (280 WPM): ${formatDuration(sourceMetrics.fastReadSeconds)}`,
        `  Speaking Time (130 WPM): ${formatDuration(sourceMetrics.speakingSeconds)}`,
        `  Word Count: ${sourceMetrics.wordCount}`,
        `  Characters: ${sourceMetrics.charCount} (${sourceMetrics.charNoSpaces} without spaces)`,
        `  Sentences: ${sourceMetrics.sentenceCount} (avg ${sourceMetrics.avgWordsPerSentence} words/sentence)`,
        `  Paragraphs: ${sourceMetrics.paragraphCount}`,
        `  Reading Level: Grade ${sourceMetrics.gradeLevel} (${sourceMetrics.complexityLabel})`,
      ];
      if (summaryMetrics && summaryMetrics.wordCount > 0) {
        lines.push(
          '',
          'GENERATED SUMMARY:',
          `  Standard Reading Time (225 WPM): ${formatDuration(summaryMetrics.standardReadSeconds)}`,
          `  Slow / Careful (175 WPM): ${formatDuration(summaryMetrics.slowReadSeconds)}`,
          `  Fast / Skim (280 WPM): ${formatDuration(summaryMetrics.fastReadSeconds)}`,
          `  Speaking Time (130 WPM): ${formatDuration(summaryMetrics.speakingSeconds)}`,
          `  Word Count: ${summaryMetrics.wordCount}`,
          `  Reading Level: Grade ${summaryMetrics.gradeLevel} (${summaryMetrics.complexityLabel})`,
        );
      }
      return {
        text: lines.join('\n'),
        filename: 'reading-metrics.txt',
      };
    }
    if (activeTab === 'video' && videoResult) {
      return {
        text: formatVideoScriptAsPlainText(videoResult),
        filename: `video-script-${videoResult.language.toLowerCase()}.txt`,
      };
    }
    return null;
  };

  const exportPayload = getExportContent();
  const isCurrentTabLoading =
    (activeTab === 'summary' && activeToolLoading === 'summary') ||
    (activeTab === 'questions' && activeToolLoading === 'questions') ||
    (activeTab === 'mcqs' && activeToolLoading === 'mcqs') ||
    (activeTab === 'grammar' && activeToolLoading === 'grammar') ||
    (activeTab === 'video' && activeToolLoading === 'video');

  const handleCopy = async () => {
    if (!exportPayload) return;
    try {
      await navigator.clipboard.writeText(exportPayload.text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const helper = document.createElement('textarea');
      helper.value = exportPayload.text;
      helper.style.position = 'fixed';
      helper.style.opacity = '0';
      document.body.appendChild(helper);
      helper.select();
      document.execCommand('copy');
      document.body.removeChild(helper);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleDownloadTxt = () => {
    if (!exportPayload) return;
    const blob = new Blob([exportPayload.text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = exportPayload.filename;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  };

  const mcqAnsweredCount = mcqsResult
    ? mcqsResult.mcqs.filter((m) => selectedMcqAnswers[m.id] !== undefined).length
    : 0;
  const mcqCorrectCount = mcqsResult
    ? mcqsResult.mcqs.filter((m) => selectedMcqAnswers[m.id] === m.correctIndex).length
    : 0;

  return (
    <section
      aria-label="TextMint output studio"
      className="flex flex-col bg-white/95 dark:bg-[#0B1613]/95 border border-emerald-200/75 dark:border-emerald-900/50 rounded-2xl overflow-hidden min-h-[560px] lg:h-full shadow-[0_14px_38px_-14px_rgba(4,120,87,0.09)]"
    >
      {/* Pane Header with Workspace Tabs + Export */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-3.5 border-b border-emerald-100 dark:border-emerald-900/50">
        <div
          role="tablist"
          aria-label="Analysis output views"
          className="inline-flex items-center p-1 bg-[#ECF7F2] dark:bg-[#10221C] rounded-xl overflow-x-auto max-w-full"
        >
          {(
            [
              { id: 'summary', label: 'Summary' },
              { id: 'questions', label: 'Questions' },
              { id: 'mcqs', label: 'MCQs' },
              { id: 'grammar', label: 'Grammar' },
              { id: 'reading', label: 'Reading Time' },
              { id: 'video', label: 'Video' },
            ] as { id: OutputTab; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => onTabChange(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                activeTab === tab.id
                  ? 'bg-white dark:bg-[#07110E] text-[#047857] dark:text-emerald-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Export Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopy}
            disabled={!exportPayload || isCurrentTabLoading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl border border-emerald-200/80 dark:border-emerald-900/50 bg-white dark:bg-[#0B1613] text-slate-700 dark:text-slate-200 hover:bg-[#ECF7F2] dark:hover:bg-[#11241E] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                <span className="text-emerald-700 dark:text-emerald-400">Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Copy</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleDownloadTxt}
            disabled={!exportPayload || isCurrentTabLoading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl border border-emerald-200/80 dark:border-emerald-900/50 bg-white dark:bg-[#0B1613] text-slate-700 dark:text-slate-200 hover:bg-[#ECF7F2] dark:hover:bg-[#11241E] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Export TXT</span>
          </button>
        </div>
      </div>

      {/* Pane Body */}
      <div className="studio-scroll flex-1 flex flex-col p-6 overflow-y-auto">
        {isCurrentTabLoading ? (
          <div className="flex-1 flex flex-col justify-between py-2" aria-busy="true">
            <div className="space-y-6">
              <div className="space-y-2.5">
                <div className="h-3.5 w-36 bg-emerald-100 dark:bg-emerald-950 rounded animate-pulse" />
                <div className="h-4 w-full bg-emerald-50 dark:bg-emerald-950/60 rounded animate-pulse" />
                <div className="h-4 w-11/12 bg-emerald-50 dark:bg-emerald-950/60 rounded animate-pulse" />
                <div className="h-4 w-4/5 bg-emerald-50 dark:bg-emerald-950/60 rounded animate-pulse" />
              </div>
              <div className="border-t border-emerald-100 dark:border-emerald-900/50 pt-5 space-y-3">
                <div className="h-3.5 w-28 bg-emerald-100 dark:bg-emerald-950 rounded animate-pulse" />
                <div className="h-3.5 w-full bg-emerald-50 dark:bg-emerald-950/60 rounded animate-pulse" />
                <div className="h-3.5 w-10/12 bg-emerald-50 dark:bg-emerald-950/60 rounded animate-pulse" />
                <div className="h-3.5 w-9/12 bg-emerald-50 dark:bg-emerald-950/60 rounded animate-pulse" />
              </div>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 pt-6">
              Analyzing your document...
            </p>
          </div>
        ) : (
          <>
            {/* TAB 1: SUMMARY */}
            {activeTab === 'summary' && (
              <>
                {!summaryResult ? (
                  <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-10 rounded-xl bg-[radial-gradient(ellipse_at_top,_#EFFAF5_0%,_#FFFFFF_100%)] dark:bg-none">
                    <StudioVisual
                      variant="hero-notebook"
                      alt="Minimalist linen notebook with emerald pen"
                      className="w-48 h-36 mb-4"
                    />
                    <h3 className="text-sm font-semibold text-slate-950 dark:text-slate-100 mb-1.5">
                      Executive summary output
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm leading-relaxed mb-5">
                      Add your text, PDF, or article URL on the left, pick your summary length and language, then generate a structured digest.
                    </p>
                    <button
                      type="button"
                      onClick={onRunSummarize}
                      className="px-4 py-2 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white text-xs font-semibold shadow-sm shadow-emerald-700/20 transition-colors whitespace-nowrap"
                    >
                      Generate Summary
                    </button>
                  </div>
                ) : (
                  <article className="flex-1 flex flex-col gap-6">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400 pb-4 border-b border-emerald-100 dark:border-emerald-900/50">
                      <span className="font-medium text-slate-900 dark:text-slate-200 truncate max-w-[280px]">
                        {summaryResult.labels.sourceLabel}: {summaryResult.sourceTitle}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {summaryResult.summaryWordCount} words ({summaryResult.reductionPercent}% shorter)
                      </span>
                      {summaryMetrics && summaryMetrics.wordCount > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums font-semibold text-[#047857] dark:text-emerald-400">
                            {formatDuration(summaryMetrics.standardReadSeconds)} read
                          </span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="capitalize">{summaryResult.length}</span>
                      <span aria-hidden="true">·</span>
                      <span>{summaryResult.language}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {(summaryResult.processingMs / 1000).toFixed(1)}s
                      </span>
                    </div>

                    <div className="space-y-2.5">
                      <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 tracking-wide">
                        {summaryResult.labels.overviewHeading}
                      </h3>
                      <p className="text-[15.5px] leading-[1.7] text-slate-800 dark:text-slate-200">
                        {summaryResult.overview}
                      </p>
                    </div>

                    {summaryResult.takeaways.length > 0 && (
                      <div className="space-y-3 pt-5 border-t border-emerald-100 dark:border-emerald-900/50">
                        <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 tracking-wide">
                          {summaryResult.labels.takeawaysHeading}
                        </h3>
                        <ol className="space-y-3">
                          {summaryResult.takeaways.map((point, idx) => (
                            <li
                              key={`${summaryResult.id}-point-${idx}`}
                              className="flex items-start gap-3.5 text-[14.5px] leading-relaxed text-slate-700 dark:text-slate-300"
                            >
                              <span className="font-mono tabular-nums text-xs font-semibold text-[#047857] dark:text-emerald-400 mt-1 shrink-0">
                                {String(idx + 1).padStart(2, '0')}.
                              </span>
                              <span>{point}</span>
                            </li>
                          ))}
                        </ol>
                      </div>
                    )}

                    {summaryResult.conclusion && (
                      <div className="space-y-2.5 pt-5 border-t border-emerald-100 dark:border-emerald-900/50">
                        <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 tracking-wide">
                          {summaryResult.labels.conclusionHeading}
                        </h3>
                        <p className="text-[14.5px] leading-relaxed text-slate-700 dark:text-slate-300">
                          {summaryResult.conclusion}
                        </p>
                      </div>
                    )}
                  </article>
                )}
              </>
            )}

            {/* TAB 2: STUDY QUESTIONS */}
            {activeTab === 'questions' && (
              <>
                {!questionsResult ? (
                  <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-10 rounded-xl bg-[radial-gradient(ellipse_at_top,_#EFFAF5_0%,_#FFFFFF_100%)] dark:bg-none">
                    <StudioVisual
                      variant="upload-folder"
                      alt="Structured archival notebook sheets in a sage-mint folder"
                      className="w-48 h-36 mb-4"
                    />
                    <h3 className="text-sm font-semibold text-slate-950 dark:text-slate-100 mb-1.5">
                      Study &amp; comprehension questions
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm leading-relaxed mb-5">
                      Generate comprehension, analytical, and critical-thinking questions from your source content with expandable model answers.
                    </p>
                    <button
                      type="button"
                      onClick={onRunQuestions}
                      className="px-4 py-2 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white text-xs font-semibold shadow-sm shadow-emerald-700/20 transition-colors whitespace-nowrap"
                    >
                      Generate Questions
                    </button>
                  </div>
                ) : (
                  <div className="flex-1 flex flex-col gap-5">
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-emerald-100 dark:border-emerald-900/50">
                      <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        {questionsResult.questions.length} questions · {questionsResult.language} ·{' '}
                        {(questionsResult.processingMs / 1000).toFixed(1)}s
                      </div>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={toggleAllQuestionAnswers}
                          className="text-xs font-medium text-[#047857] dark:text-emerald-400 hover:underline underline-offset-4 whitespace-nowrap"
                        >
                          {questionsResult.questions.every((q) => revealedQuestionIds[q.id])
                            ? 'Hide all answers'
                            : 'Reveal all answers'}
                        </button>
                        <button
                          type="button"
                          onClick={onRunQuestions}
                          className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white whitespace-nowrap"
                        >
                          <RotateCcw className="w-3 h-3" aria-hidden="true" />
                          <span>Regenerate</span>
                        </button>
                      </div>
                    </div>

                    <div className="divide-y divide-emerald-100 dark:divide-emerald-900/40">
                      {questionsResult.questions.map((item, idx) => {
                        const isOpen = Boolean(revealedQuestionIds[item.id]);
                        return (
                          <div key={item.id || idx} className="py-4 first:pt-0 last:pb-0 space-y-2.5">
                            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                              <span className="font-mono tabular-nums font-semibold text-[#047857] dark:text-emerald-400">
                                {String(idx + 1).padStart(2, '0')}.
                              </span>
                              <span>{item.category}</span>
                              <span aria-hidden="true">·</span>
                              <span>{item.difficulty}</span>
                            </div>
                            <p className="text-[15px] font-medium leading-relaxed text-slate-900 dark:text-slate-100">
                              {item.question}
                            </p>
                            <div>
                              <button
                                type="button"
                                onClick={() => toggleQuestionAnswer(item.id)}
                                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#047857] dark:text-emerald-400 hover:text-[#065F46] dark:hover:text-emerald-300 transition-colors"
                              >
                                {isOpen ? (
                                  <>
                                    <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>Hide answer</span>
                                  </>
                                ) : (
                                  <>
                                    <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>Show suggested answer</span>
                                  </>
                                )}
                              </button>
                              {isOpen && (
                                <p className="mt-2.5 px-3.5 py-3 rounded-xl bg-[#F4FAF7] dark:bg-[#07110E]/70 border border-emerald-200/70 dark:border-emerald-900/50 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                                  {item.suggestedAnswer}
                                </p>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            )}

            {/* TAB 3: INTERACTIVE MCQs */}
            {activeTab === 'mcqs' && (
              <>
                {!mcqsResult ? (
                  <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-10 rounded-xl bg-[radial-gradient(ellipse_at_top,_#EFFAF5_0%,_#FFFFFF_100%)] dark:bg-none">
                    <StudioVisual
                      variant="grammar-desk"
                      alt="Editorial study desk with printed pages and emerald pen"
                      className="w-48 h-36 mb-4"
                    />
                    <h3 className="text-sm font-semibold text-slate-950 dark:text-slate-100 mb-1.5">
                      Multiple-choice quiz generator
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm leading-relaxed mb-5">
                      Turn your content into an interactive 4-option MCQ quiz with instant grading and answer explanations.
                    </p>
                    <button
                      type="button"
                      onClick={onRunMcqs}
                      className="px-4 py-2 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white text-xs font-semibold shadow-sm shadow-emerald-700/20 transition-colors whitespace-nowrap"
                    >
                      Create MCQ Quiz
                    </button>
                  </div>
                ) : (
                  <div className="flex-1 flex flex-col gap-5">
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-emerald-100 dark:border-emerald-900/50">
                      <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                        <span className="font-semibold text-[#047857] dark:text-emerald-400">
                          Score: {mcqCorrectCount}/{mcqsResult.mcqs.length}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {mcqAnsweredCount} of {mcqsResult.mcqs.length} answered
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setShowMcqAnswerKey((prev) => !prev)}
                          className="text-xs font-medium text-[#047857] dark:text-emerald-400 hover:underline underline-offset-4 whitespace-nowrap"
                        >
                          {showMcqAnswerKey ? 'Hide Answer Key' : 'Show Answer Key'}
                        </button>
                        <button
                          type="button"
                          onClick={handleResetQuiz}
                          className="text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white whitespace-nowrap"
                        >
                          Reset Quiz
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            handleResetQuiz();
                            onRunMcqs();
                          }}
                          className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white whitespace-nowrap"
                        >
                          <RotateCcw className="w-3 h-3" aria-hidden="true" />
                          <span>Regenerate</span>
                        </button>
                      </div>
                    </div>

                    <div className="divide-y divide-emerald-100 dark:divide-emerald-900/40">
                      {mcqsResult.mcqs.map((mcq, idx) => {
                        const selectedIdx = selectedMcqAnswers[mcq.id];
                        const hasAnswered = selectedIdx !== undefined;
                        const reveal = hasAnswered || showMcqAnswerKey;

                        return (
                          <div key={mcq.id || idx} className="py-5 first:pt-0 last:pb-0 space-y-3">
                            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                              <span className="font-mono tabular-nums font-semibold text-[#047857] dark:text-emerald-400">
                                Q{idx + 1}.
                              </span>
                              <span>{mcq.difficulty}</span>
                            </div>
                            <p className="text-[15px] font-medium leading-relaxed text-slate-900 dark:text-slate-100">
                              {mcq.question}
                            </p>

                            <div className="space-y-2">
                              {mcq.options.map((opt, optIdx) => {
                                const isSelected = selectedIdx === optIdx;
                                const isCorrect = mcq.correctIndex === optIdx;

                                let rowClasses =
                                  'border-emerald-200/80 dark:border-emerald-900/50 bg-[#F7FCF9] dark:bg-[#07110E]/40 hover:border-[#047857]/60 dark:hover:border-emerald-700 text-slate-800 dark:text-slate-200';
                                if (reveal && isCorrect) {
                                  rowClasses =
                                    'border-emerald-600 dark:border-emerald-500 bg-emerald-50/80 dark:bg-emerald-950/35 text-emerald-950 dark:text-emerald-200';
                                } else if (reveal && isSelected && !isCorrect) {
                                  rowClasses =
                                    'border-red-600 dark:border-red-500 bg-red-50/70 dark:bg-red-950/30 text-red-950 dark:text-red-200';
                                }

                                return (
                                  <button
                                    key={optIdx}
                                    type="button"
                                    onClick={() => handleSelectMcqOption(mcq.id, optIdx)}
                                    className={`w-full flex items-center justify-between gap-3 text-left px-3.5 py-2.5 rounded-xl border text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${rowClasses}`}
                                  >
                                    <div className="flex items-start gap-2.5">
                                      <span className="font-mono text-xs font-semibold mt-0.5 shrink-0">
                                        {OPTION_LETTERS[optIdx] || optIdx + 1}.
                                      </span>
                                      <span className="leading-snug">{opt}</span>
                                    </div>
                                    {reveal && isCorrect && (
                                      <CheckCircle2
                                        className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0"
                                        aria-label="Correct option"
                                      />
                                    )}
                                    {reveal && isSelected && !isCorrect && (
                                      <XCircle
                                        className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0"
                                        aria-label="Incorrect option"
                                      />
                                    )}
                                  </button>
                                );
                              })}
                            </div>

                            {reveal && (
                              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400 pt-1">
                                <span className="font-semibold text-slate-800 dark:text-slate-200">
                                  Explanation:
                                </span>{' '}
                                {mcq.explanation}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            )}

            {/* TAB 4: GRAMMAR & SPELLING */}
            {activeTab === 'grammar' && (
              <>
                {!grammarResult ? (
                  <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-10 rounded-xl bg-[radial-gradient(ellipse_at_top,_#EFFAF5_0%,_#FFFFFF_100%)] dark:bg-none">
                    <StudioVisual
                      variant="grammar-desk"
                      alt="Manuscript proofreading sheets with emerald pen and steel ruler"
                      className="w-48 h-36 mb-4"
                    />
                    <h3 className="text-sm font-semibold text-slate-950 dark:text-slate-100 mb-1.5">
                      Grammar &amp; spelling diagnostics
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm leading-relaxed mb-5">
                      Scan your text for spelling errors, grammar mistakes, punctuation issues, and clarity improvements with one-click fixes.
                    </p>
                    <button
                      type="button"
                      onClick={onRunGrammar}
                      className="px-4 py-2 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white text-xs font-semibold shadow-sm shadow-emerald-700/20 transition-colors whitespace-nowrap"
                    >
                      Check Grammar &amp; Spelling
                    </button>
                  </div>
                ) : (
                  <div className="flex-1 flex flex-col gap-5">
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-emerald-100 dark:border-emerald-900/50">
                      <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                        <span>
                          {grammarResult.issues.length === 0
                            ? '0 issues detected'
                            : `${grammarResult.issues.length} ${
                                grammarResult.issues.length === 1 ? 'issue' : 'issues'
                              } found`}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{(grammarResult.processingMs / 1000).toFixed(1)}s</span>
                      </div>

                      <div className="flex items-center gap-3">
                        {grammarResult.issues.length > 0 && canApplyGrammarToSource && (
                          <button
                            type="button"
                            onClick={onApplyAllGrammarFixes}
                            className="px-3 py-1.5 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white text-xs font-semibold shadow-sm shadow-emerald-700/20 transition-colors whitespace-nowrap"
                          >
                            Apply All Fixes
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={onRunGrammar}
                          className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white whitespace-nowrap"
                        >
                          <RotateCcw className="w-3 h-3" aria-hidden="true" />
                          <span>Re-check</span>
                        </button>
                      </div>
                    </div>

                    <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                      {grammarResult.overallAssessment}
                    </p>

                    {grammarResult.issues.length === 0 ? (
                      <div className="flex items-center gap-3 px-4 py-3.5 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/20 text-emerald-900 dark:text-emerald-200 text-sm">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                        <span>Your text looks clean with no spelling or grammar errors detected.</span>
                      </div>
                    ) : (
                      <div className="divide-y divide-emerald-100 dark:divide-emerald-900/40">
                        {grammarResult.issues.map((issue, idx) => {
                          const isApplied = appliedFixIds.includes(issue.id);
                          const severityColor =
                            issue.severity === 'high'
                              ? 'text-red-600 dark:text-red-400'
                              : issue.severity === 'medium'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-slate-500 dark:text-slate-400';

                          return (
                            <div
                              key={issue.id || idx}
                              className="py-4 first:pt-0 last:pb-0 space-y-2"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2 text-xs">
                                  <span className="font-mono tabular-nums text-[#047857] dark:text-emerald-400 font-semibold">
                                    {String(idx + 1).padStart(2, '0')}.
                                  </span>
                                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                                    {issue.type}
                                  </span>
                                  <span aria-hidden="true" className="text-slate-400">
                                    ·
                                  </span>
                                  <span className={`font-medium capitalize ${severityColor}`}>
                                    {issue.severity} priority
                                  </span>
                                </div>

                                {canApplyGrammarToSource && (
                                  <button
                                    type="button"
                                    disabled={isApplied}
                                    onClick={() =>
                                      onApplyGrammarFix(issue.id, issue.original, issue.suggestion)
                                    }
                                    className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                                      isApplied
                                        ? 'text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/30 cursor-default'
                                        : 'text-[#047857] dark:text-emerald-400 hover:bg-[#ECF7F2] dark:hover:bg-emerald-950/40'
                                    }`}
                                  >
                                    {isApplied ? 'Applied' : 'Apply Fix'}
                                  </button>
                                )}
                              </div>

                              <div className="flex flex-wrap items-baseline gap-2 text-sm">
                                <span className="line-through text-red-600 dark:text-red-400 bg-red-50/80 dark:bg-red-950/30 px-1.5 py-0.5 rounded">
                                  {issue.original}
                                </span>
                                <span className="text-slate-400" aria-hidden="true">
                                  →
                                </span>
                                <span className="font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50/80 dark:bg-emerald-950/30 px-1.5 py-0.5 rounded">
                                  {issue.suggestion}
                                </span>
                              </div>

                              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                                {issue.explanation}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}

            {/* TAB 5: READING TIME & READABILITY METRICS */}
            {activeTab === 'reading' && (
              <>
                {sourceMetrics.wordCount === 0 ? (
                  <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-10 rounded-xl bg-[radial-gradient(ellipse_at_top,_#EFFAF5_0%,_#FFFFFF_100%)] dark:bg-none">
                    <StudioVisual
                      variant="web-reading"
                      alt="E-reader with sage pocket notebook and reading glasses"
                      className="w-48 h-36 mb-4"
                    />
                    <h3 className="text-sm font-semibold text-slate-950 dark:text-slate-100 mb-1.5">
                      Reading time &amp; text telemetry
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm leading-relaxed">
                      Start typing, paste text, upload a PDF, or load a sample URL on the left to calculate reading speeds, speaking time, and readability grade in real time.
                    </p>
                  </div>
                ) : (
                  <div className="flex-1 flex flex-col gap-6">
                    {/* Original Text vs Summary Comparison Header */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pb-5 border-b border-emerald-100 dark:border-emerald-900/50">
                      <div>
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          Original Text (225 WPM)
                        </span>
                        <div className="mt-1.5 flex flex-wrap items-baseline gap-2.5">
                          <span className="text-2xl sm:text-3xl font-bold tracking-tight text-[#047857] dark:text-emerald-400 font-mono tabular-nums">
                            {formatDuration(sourceMetrics.standardReadSeconds)}
                          </span>
                          <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                            {sourceMetrics.wordCount.toLocaleString()} words · Grade {sourceMetrics.gradeLevel}
                          </span>
                        </div>
                      </div>

                      <div>
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          Generated Summary (225 WPM)
                        </span>
                        {summaryMetrics && summaryMetrics.wordCount > 0 ? (
                          <div className="mt-1.5 flex flex-wrap items-baseline gap-2.5">
                            <span className="text-2xl sm:text-3xl font-bold tracking-tight text-teal-700 dark:text-teal-400 font-mono tabular-nums">
                              {formatDuration(summaryMetrics.standardReadSeconds)}
                            </span>
                            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                              {summaryMetrics.wordCount.toLocaleString()} words ·{' '}
                              {Math.max(
                                0,
                                Math.round(
                                  (1 -
                                    summaryMetrics.standardReadSeconds /
                                      Math.max(1, sourceMetrics.standardReadSeconds)) *
                                    100,
                                ),
                              )}
                              % faster
                            </span>
                          </div>
                        ) : (
                          <div className="mt-2 flex items-center gap-3">
                            <span className="text-xs text-slate-500 dark:text-slate-400">
                              Not generated yet
                            </span>
                            <button
                              type="button"
                              onClick={onRunSummarize}
                              className="text-xs font-semibold text-[#047857] dark:text-emerald-400 hover:underline underline-offset-4"
                            >
                              Summarize now
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Pace Breakdown Grid */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-5 border-b border-emerald-100 dark:border-emerald-900/50">
                      {[
                        {
                          label: 'Careful (175 WPM)',
                          orig: formatDuration(sourceMetrics.slowReadSeconds),
                          sum: summaryMetrics ? formatDuration(summaryMetrics.slowReadSeconds) : null,
                        },
                        {
                          label: 'Standard (225 WPM)',
                          orig: formatDuration(sourceMetrics.standardReadSeconds),
                          sum: summaryMetrics ? formatDuration(summaryMetrics.standardReadSeconds) : null,
                        },
                        {
                          label: 'Skimming (280 WPM)',
                          orig: formatDuration(sourceMetrics.fastReadSeconds),
                          sum: summaryMetrics ? formatDuration(summaryMetrics.fastReadSeconds) : null,
                        },
                        {
                          label: 'Speaking (130 WPM)',
                          orig: formatDuration(sourceMetrics.speakingSeconds),
                          sum: summaryMetrics ? formatDuration(summaryMetrics.speakingSeconds) : null,
                        },
                      ].map((pace) => (
                        <div key={pace.label}>
                          <p className="text-xs text-slate-500 dark:text-slate-400">{pace.label}</p>
                          <p className="mt-1 text-base font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                            {pace.orig}
                          </p>
                          {pace.sum && (
                            <p className="mt-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
                              Summary: {pace.sum}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>

                    {/* Structural Metrics Table */}
                    <div>
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                        <span>Document Structure &amp; Complexity</span>
                        {summaryMetrics && (
                          <div className="flex items-center gap-6 font-mono">
                            <span>Original</span>
                            <span className="text-emerald-700 dark:text-emerald-400 w-16 text-right">
                              Summary
                            </span>
                          </div>
                        )}
                      </div>
                      <div className="divide-y divide-emerald-100 dark:divide-emerald-900/40 text-sm">
                        {[
                          {
                            label: 'Total Words',
                            orig: sourceMetrics.wordCount.toLocaleString(),
                            sum: summaryMetrics?.wordCount.toLocaleString(),
                          },
                          {
                            label: 'Characters (with spaces)',
                            orig: sourceMetrics.charCount.toLocaleString(),
                            sum: summaryMetrics?.charCount.toLocaleString(),
                          },
                          {
                            label: 'Sentences',
                            orig: sourceMetrics.sentenceCount.toLocaleString(),
                            sum: summaryMetrics?.sentenceCount.toLocaleString(),
                          },
                          {
                            label: 'Paragraphs',
                            orig: sourceMetrics.paragraphCount.toLocaleString(),
                            sum: summaryMetrics?.paragraphCount.toLocaleString(),
                          },
                          {
                            label: 'Avg. Sentence Length',
                            orig: `${sourceMetrics.avgWordsPerSentence} words`,
                            sum: summaryMetrics ? `${summaryMetrics.avgWordsPerSentence} words` : undefined,
                          },
                          {
                            label: 'Vocabulary Diversity',
                            orig: `${sourceMetrics.uniqueWordRatio}%`,
                            sum: summaryMetrics ? `${summaryMetrics.uniqueWordRatio}%` : undefined,
                          },
                          {
                            label: 'Reading Level',
                            orig: `Grade ${sourceMetrics.gradeLevel}`,
                            sum: summaryMetrics ? `Grade ${summaryMetrics.gradeLevel}` : undefined,
                          },
                        ].map((row) => (
                          <div
                            key={row.label}
                            className="flex items-center justify-between py-2.5 gap-4"
                          >
                            <span className="text-slate-600 dark:text-slate-400">{row.label}</span>
                            <div className="flex items-center gap-6 font-mono tabular-nums font-medium">
                              <span className="text-slate-900 dark:text-slate-100">{row.orig}</span>
                              {summaryMetrics && (
                                <span className="text-emerald-700 dark:text-emerald-400 w-16 text-right">
                                  {row.sum}
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}

            {/* TAB 6: ANIMATED VIDEO EXPLAINER */}
            {activeTab === 'video' && (
              <div className="flex-1 flex flex-col gap-5">
                {/* Video Duration & Audio Preferences Studio Bar */}
                <div className="p-4 rounded-xl border border-emerald-200/80 dark:border-emerald-900/50 bg-[#F4FAF7] dark:bg-[#07110E]/60 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <label
                        htmlFor="video-duration-slider"
                        className="text-xs font-semibold text-slate-800 dark:text-slate-200"
                      >
                        Explainer Length:{' '}
                        <span className="font-mono text-[#047857] dark:text-emerald-400">
                          {videoDurationMinutes} min
                        </span>
                      </label>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Choose a target length between 2 and 10 minutes
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {[2, 3, 5, 7, 10].map((mins) => (
                        <button
                          key={mins}
                          type="button"
                          onClick={() => {
                            onVideoDurationChange(mins);
                            if (
                              videoResult &&
                              mins !== videoResult.durationMinutes &&
                              !activeToolLoading
                            ) {
                              onRunVideo(mins);
                            }
                          }}
                          className={`px-2.5 py-1 text-xs font-mono font-medium rounded-lg border transition-colors ${
                            videoDurationMinutes === mins
                              ? 'border-[#047857] bg-[#047857] text-white'
                              : 'border-emerald-200/80 dark:border-emerald-900/50 bg-white dark:bg-[#0B1613] text-slate-700 dark:text-slate-300 hover:bg-[#ECF7F2] dark:hover:bg-[#11241E]'
                          }`}
                        >
                          {mins}m
                        </button>
                      ))}
                    </div>
                  </div>

                  <input
                    id="video-duration-slider"
                    type="range"
                    min={2}
                    max={10}
                    step={1}
                    value={videoDurationMinutes}
                    onChange={(e) => onVideoDurationChange(Number(e.target.value))}
                    onPointerUp={(e) => {
                      const val = Number((e.target as HTMLInputElement).value);
                      if (
                        videoResult &&
                        val !== videoResult.durationMinutes &&
                        !activeToolLoading
                      ) {
                        onRunVideo(val);
                      }
                    }}
                    onKeyUp={(e) => {
                      const val = Number((e.target as HTMLInputElement).value);
                      if (
                        videoResult &&
                        val !== videoResult.durationMinutes &&
                        !activeToolLoading
                      ) {
                        onRunVideo(val);
                      }
                    }}
                    className="w-full accent-[#047857] cursor-pointer"
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="flex flex-col gap-1">
                      <label
                        htmlFor="video-voice-select"
                        className="text-[11px] font-medium text-slate-600 dark:text-slate-400"
                      >
                        Narration Voice
                      </label>
                      <select
                        id="video-voice-select"
                        value={videoVoice}
                        onChange={(e) => onVideoVoiceChange(e.target.value as VideoVoice)}
                        className="w-full min-h-[38px] rounded-xl border border-emerald-200/80 dark:border-emerald-900/50 bg-white dark:bg-[#0B1613] px-2.5 py-1.5 text-xs font-medium text-slate-900 dark:text-slate-100 focus:border-[#047857] focus:outline-none"
                      >
                        {VIDEO_VOICE_OPTIONS.map((v) => (
                          <option key={v.value} value={v.value}>
                            {v.label} — {v.description}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex flex-col gap-1">
                      <label
                        htmlFor="video-tone-select"
                        className="text-[11px] font-medium text-slate-600 dark:text-slate-400"
                      >
                        Audio Style
                      </label>
                      <select
                        id="video-tone-select"
                        value={videoTone}
                        onChange={(e) => onVideoToneChange(e.target.value as VideoTone)}
                        className="w-full min-h-[38px] rounded-xl border border-emerald-200/80 dark:border-emerald-900/50 bg-white dark:bg-[#0B1613] px-2.5 py-1.5 text-xs font-medium text-slate-900 dark:text-slate-100 focus:border-[#047857] focus:outline-none"
                      >
                        {VIDEO_TONE_OPTIONS.map((t) => (
                          <option key={t.value} value={t.value}>
                            {t.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex flex-col gap-1">
                      <label
                        htmlFor="video-theme-select"
                        className="text-[11px] font-medium text-slate-600 dark:text-slate-400"
                      >
                        Visual Style
                      </label>
                      <select
                        id="video-theme-select"
                        value={videoVisualTheme}
                        onChange={(e) =>
                          onVideoVisualThemeChange(e.target.value as VideoVisualTheme)
                        }
                        className="w-full min-h-[38px] rounded-xl border border-emerald-200/80 dark:border-emerald-900/50 bg-white dark:bg-[#0B1613] px-2.5 py-1.5 text-xs font-medium text-slate-900 dark:text-slate-100 focus:border-[#047857] focus:outline-none"
                      >
                        {VIDEO_VISUAL_THEME_OPTIONS.map((th) => (
                          <option key={th.value} value={th.value}>
                            {th.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {videoResult && videoDurationMinutes !== videoResult.durationMinutes
                        ? `Current video is ${videoResult.durationMinutes} min. Click to update to ${videoDurationMinutes} min.`
                        : 'Uses Output Language from the left pane and generates synced audio narration.'}
                    </span>
                    <button
                      type="button"
                      onClick={() => onRunVideo(videoDurationMinutes)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white text-xs font-semibold shadow-sm shadow-emerald-700/20 transition-colors whitespace-nowrap shrink-0"
                    >
                      <Video className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {!videoResult
                          ? 'Generate Animated Video'
                          : videoDurationMinutes !== videoResult.durationMinutes
                            ? `Update to ${videoDurationMinutes} min Video`
                            : 'Regenerate Animated Video'}
                      </span>
                    </button>
                  </div>
                </div>

                {!videoResult ? (
                  <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-8 rounded-xl bg-[radial-gradient(ellipse_at_top,_#EFFAF5_0%,_#FFFFFF_100%)] dark:bg-none">
                    <StudioVisual
                      variant="animated-video"
                      alt="Desktop monitor displaying presentation slides and emerald audio waveform beside a studio microphone"
                      className="w-52 h-36 mb-4"
                    />
                    <h3 className="text-sm font-semibold text-slate-950 dark:text-slate-100 mb-1.5">
                      Animated narrated explainer video
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm leading-relaxed">
                      Pick your target length (2–10 minutes), preferred voice persona, and audio style above, then generate a multi-scene animated explainer with downloadable video and audio.
                    </p>
                  </div>
                ) : (
                  <AnimatedVideoPlayer
                    storyboard={videoResult}
                    voice={videoVoice}
                    tone={videoTone}
                    visualTheme={videoVisualTheme}
                    onError={onVideoError}
                  />
                )}
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
};
