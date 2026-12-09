export type InputMode = 'text' | 'pdf' | 'url';

export type SummaryLength = 'short' | 'medium' | 'long';

export type OutputTab = 'summary' | 'questions' | 'mcqs' | 'grammar' | 'reading' | 'video';

export type VideoVoice = 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';

export type VideoTone =
  | 'Clear Educator'
  | 'Executive Briefing'
  | 'Warm Storyteller'
  | 'Conversational';

export type VideoVisualTheme = 'mint-studio' | 'editorial-light' | 'midnight-slate';

export interface VideoScene {
  id: string;
  title: string;
  visualType:
    | 'title-card'
    | 'key-stat'
    | 'process-flow'
    | 'bullet-reveal'
    | 'quote-callout'
    | 'summary-takeaway'
    | string;
  highlightMetric: string;
  keyPoints: string[];
  diagramNodes: string[];
  narration: string;
  estimatedSeconds: number;
}

export interface VideoStoryboardResult {
  id: string;
  videoTitle: string;
  subtitle: string;
  durationMinutes: number;
  language: TargetLanguage;
  voice: VideoVoice;
  tone: VideoTone;
  visualTheme: VideoVisualTheme;
  scenes: VideoScene[];
  processingMs: number;
}

export type TargetLanguage =
  | 'English'
  | 'Spanish'
  | 'French'
  | 'German'
  | 'Hindi'
  | 'Portuguese'
  | 'Japanese'
  | 'Italian';

export interface PdfUploadData {
  fileName: string;
  fileSizeBytes: number;
  pageCount: number;
  extractedText: string;
  extractionMode: 'stream' | 'ocr';
}

export interface SummaryLabels {
  overviewHeading: string;
  takeawaysHeading: string;
  conclusionHeading: string;
  sourceLabel: string;
}

export interface SummaryResult {
  id: string;
  overview: string;
  takeaways: string[];
  conclusion?: string;
  labels: SummaryLabels;
  language: TargetLanguage;
  length: SummaryLength;
  inputMode: InputMode;
  sourceTitle: string;
  originalText: string;
  originalWordCount: number;
  summaryWordCount: number;
  reductionPercent: number;
  processingMs: number;
  createdAt: string;
}

export interface StudyQuestion {
  id: string;
  question: string;
  category: string;
  difficulty: string;
  suggestedAnswer: string;
}

export interface QuestionsResult {
  questions: StudyQuestion[];
  language: TargetLanguage;
  processingMs: number;
}

export interface McqItem {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  difficulty: string;
}

export interface McqsResult {
  mcqs: McqItem[];
  language: TargetLanguage;
  processingMs: number;
}

export interface GrammarIssue {
  id: string;
  original: string;
  suggestion: string;
  type: 'Spelling' | 'Grammar' | 'Punctuation' | 'Clarity' | 'Style' | string;
  severity: 'high' | 'medium' | 'low' | string;
  explanation: string;
}

export interface GrammarResult {
  overallAssessment: string;
  correctedText: string;
  issues: GrammarIssue[];
  processingMs: number;
}

export interface ReadingMetrics {
  wordCount: number;
  charCount: number;
  charNoSpaces: number;
  sentenceCount: number;
  paragraphCount: number;
  avgWordsPerSentence: number;
  avgWordLength: number;
  slowReadSeconds: number;
  standardReadSeconds: number;
  fastReadSeconds: number;
  speakingSeconds: number;
  gradeLevel: number;
  complexityLabel: string;
  uniqueWordRatio: number;
}

export interface SamplePreset {
  id: string;
  label: string;
  category: string;
  text: string;
  url: string;
  urlTitle: string;
}
