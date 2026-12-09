import { SAMPLE_PRESETS } from '../data/samples';
import type {
  GrammarResult,
  InputMode,
  McqsResult,
  QuestionsResult,
  ReadingMetrics,
  SummaryLength,
  SummaryResult,
  TargetLanguage,
  VideoStoryboardResult,
  VideoTone,
  VideoVisualTheme,
  VideoVoice,
} from '../types/summarizer';

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function estimateSyllables(word: string): number {
  const clean = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!clean) return 0;
  if (clean.length <= 3) return 1;
  const trimmed = clean.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '');
  const matches = trimmed.match(/[aeiouy]{1,2}/g);
  return matches ? Math.max(1, matches.length) : 1;
}

export function splitSentences(text: string): string[] {
  const cleaned = text
    .replace(/\r\n/g, '\n')
    .replace(/\n{2,}/g, '. ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return [];

  const protectedText = cleaned
    .replace(/\b(Dr|Mr|Mrs|Ms|Prof|Sr|Jr|St|vs|etc|e\.g|i\.e|U\.S|U\.K)\./gi, '$1<DOT>')
    .replace(/(\d)\.(\d)/g, '$1<DOT>$2');

  const rawSegments = protectedText.match(/[^.!?]+[.!?]*/g) || [protectedText];

  return rawSegments
    .map((segment) => segment.replace(/<DOT>/g, '.').trim())
    .filter((segment) => segment.length > 3 && countWords(segment) >= 1);
}

export function computeReadingMetrics(text: string): ReadingMetrics {
  const trimmed = text.trim();
  if (!trimmed) {
    return {
      wordCount: 0,
      charCount: 0,
      charNoSpaces: 0,
      sentenceCount: 0,
      paragraphCount: 0,
      avgWordsPerSentence: 0,
      avgWordLength: 0,
      slowReadSeconds: 0,
      standardReadSeconds: 0,
      fastReadSeconds: 0,
      speakingSeconds: 0,
      gradeLevel: 0,
      complexityLabel: 'No content',
      uniqueWordRatio: 0,
    };
  }

  const words = trimmed.split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const charCount = trimmed.length;
  const charNoSpaces = trimmed.replace(/\s+/g, '').length;
  const sentences = splitSentences(trimmed);
  const sentenceCount = Math.max(1, sentences.length);
  const paragraphCount = trimmed
    .split(/\n\s*\n/)
    .filter((p) => p.trim().length > 0).length;

  const avgWordsPerSentence = Number((wordCount / sentenceCount).toFixed(1));
  const avgWordLength = Number((charNoSpaces / Math.max(1, wordCount)).toFixed(1));

  const totalSyllables = words.reduce((acc, w) => acc + estimateSyllables(w), 0);
  const rawGrade =
    0.39 * (wordCount / sentenceCount) + 11.8 * (totalSyllables / Math.max(1, wordCount)) - 15.59;
  const gradeLevel = Math.max(1, Math.min(18, Math.round(rawGrade)));

  let complexityLabel = 'Accessible';
  if (gradeLevel >= 14) complexityLabel = 'Academic / Technical';
  else if (gradeLevel >= 10) complexityLabel = 'Professional';
  else if (gradeLevel >= 7) complexityLabel = 'Standard';

  const normalizedWords = words
    .map((w) => w.toLowerCase().replace(/[^a-z0-9]/g, ''))
    .filter(Boolean);
  const uniqueWords = new Set(normalizedWords);
  const uniqueWordRatio = normalizedWords.length
    ? Math.round((uniqueWords.size / normalizedWords.length) * 100)
    : 0;

  return {
    wordCount,
    charCount,
    charNoSpaces,
    sentenceCount,
    paragraphCount,
    avgWordsPerSentence,
    avgWordLength,
    slowReadSeconds: Math.max(1, Math.round((wordCount / 175) * 60)),
    standardReadSeconds: Math.max(1, Math.round((wordCount / 225) * 60)),
    fastReadSeconds: Math.max(1, Math.round((wordCount / 280) * 60)),
    speakingSeconds: Math.max(1, Math.round((wordCount / 130) * 60)),
    gradeLevel,
    complexityLabel,
    uniqueWordRatio,
  };
}

export function formatDuration(seconds: number): string {
  if (seconds <= 0) return '0 sec';
  if (seconds < 60) return `${seconds} sec`;
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (secs === 0) return `${mins} min`;
  return `${mins}m ${secs}s`;
}

export async function extractTextFromPdfFile(file: File): Promise<{
  text: string;
  pageCount: number;
  extractionMode: 'stream' | 'ocr';
}> {
  if (file.type === 'text/plain' || file.name.toLowerCase().endsWith('.txt')) {
    const plain = (await file.text()).trim();
    if (!plain) {
      throw new Error('The uploaded text file is empty.');
    }
    return {
      text: plain,
      pageCount: Math.max(1, Math.ceil(countWords(plain) / 350)),
      extractionMode: 'stream',
    };
  }

  const response = await fetch('/api/extract-pdf', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/pdf',
    },
    body: file,
  });

  const data = (await response.json()) as {
    text?: string;
    pageCount?: number;
    extractionMode?: 'stream' | 'ocr';
    error?: string;
  };

  if (!response.ok || !data.text) {
    throw new Error(data.error || 'Could not extract readable text from this PDF.');
  }

  return {
    text: data.text,
    pageCount: Math.max(1, data.pageCount || 1),
    extractionMode: data.extractionMode === 'ocr' ? 'ocr' : 'stream',
  };
}

export async function resolveWebUrlContent(rawUrl: string): Promise<{
  valid: boolean;
  normalizedUrl: string;
  title: string;
  text: string;
  presetId?: string;
  error?: string;
}> {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, normalizedUrl: '', title: '', text: '', error: 'Enter a URL first.' };
  }

  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(candidate);
    if (!parsed.hostname.includes('.')) {
      return {
        valid: false,
        normalizedUrl: candidate,
        title: '',
        text: '',
        error: 'Enter a valid web URL (for example, https://example.org/article).',
      };
    }
  } catch {
    return {
      valid: false,
      normalizedUrl: candidate,
      title: '',
      text: '',
      error: 'Enter a valid web URL (for example, https://example.org/article).',
    };
  }

  const matchedPreset = SAMPLE_PRESETS.find(
    (p) => p.url.toLowerCase() === candidate.toLowerCase(),
  );
  if (matchedPreset) {
    return {
      valid: true,
      normalizedUrl: matchedPreset.url,
      title: matchedPreset.urlTitle,
      text: matchedPreset.text,
      presetId: matchedPreset.id,
    };
  }

  const response = await fetch('/api/extract-url', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: parsed.toString() }),
  });

  const data = (await response.json()) as { title?: string; text?: string; url?: string; error?: string };

  if (!response.ok || !data.text) {
    return {
      valid: false,
      normalizedUrl: parsed.toString(),
      title: '',
      text: '',
      error: data.error || 'Could not extract readable content from this URL.',
    };
  }

  return {
    valid: true,
    normalizedUrl: data.url || parsed.toString(),
    title: data.title || parsed.hostname,
    text: data.text,
  };
}

export async function summarizeWithApi(params: {
  inputMode: InputMode;
  sourceText: string;
  sourceTitle: string;
  length: SummaryLength;
  language: TargetLanguage;
}): Promise<SummaryResult> {
  const startedAt = performance.now();
  const response = await fetch('/api/analyze/summarize', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text: params.sourceText,
      length: params.length,
      language: params.language,
    }),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Failed to generate summary.');
  }

  const elapsedMs = Math.round(performance.now() - startedAt);
  const originalWordCount = countWords(params.sourceText);
  const takeaways: string[] = Array.isArray(data.takeaways) ? data.takeaways : [];
  const conclusion = data.conclusion && String(data.conclusion).trim() ? String(data.conclusion).trim() : undefined;
  const overview = String(data.overview || '').trim();

  const combinedSummaryWords =
    countWords(overview) +
    takeaways.reduce((acc, item) => acc + countWords(item), 0) +
    (conclusion ? countWords(conclusion) : 0);

  const reductionPercent =
    originalWordCount > 0
      ? Math.max(5, Math.min(95, Math.round((1 - combinedSummaryWords / originalWordCount) * 100)))
      : 0;

  return {
    id: `${Date.now()}`,
    overview,
    takeaways,
    conclusion,
    labels: data.labels || {
      overviewHeading: 'Executive Summary',
      takeawaysHeading: 'Key Takeaways',
      conclusionHeading: 'Strategic Outlook',
      sourceLabel: 'Source',
    },
    language: params.language,
    length: params.length,
    inputMode: params.inputMode,
    sourceTitle: params.sourceTitle,
    originalText: params.sourceText,
    originalWordCount,
    summaryWordCount: combinedSummaryWords,
    reductionPercent,
    processingMs: elapsedMs,
    createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  };
}

export async function generateQuestionsWithApi(params: {
  text: string;
  language: TargetLanguage;
  count?: number;
}): Promise<QuestionsResult> {
  const startedAt = performance.now();
  const response = await fetch('/api/analyze/questions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Failed to generate study questions.');
  }

  return {
    questions: Array.isArray(data.questions) ? data.questions : [],
    language: params.language,
    processingMs: Math.round(performance.now() - startedAt),
  };
}

export async function generateMcqsWithApi(params: {
  text: string;
  language: TargetLanguage;
  count?: number;
}): Promise<McqsResult> {
  const startedAt = performance.now();
  const response = await fetch('/api/analyze/mcqs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Failed to generate MCQs.');
  }

  return {
    mcqs: Array.isArray(data.mcqs) ? data.mcqs : [],
    language: params.language,
    processingMs: Math.round(performance.now() - startedAt),
  };
}

export async function checkGrammarWithApi(params: {
  text: string;
}): Promise<GrammarResult> {
  const startedAt = performance.now();
  const response = await fetch('/api/analyze/grammar', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Failed to check grammar and spelling.');
  }

  return {
    overallAssessment: String(data.overallAssessment || ''),
    correctedText: String(data.correctedText || params.text),
    issues: Array.isArray(data.issues) ? data.issues : [],
    processingMs: Math.round(performance.now() - startedAt),
  };
}

export function formatSummaryAsPlainText(result: SummaryResult): string {
  const lines: string[] = [
    `SUMMARY EXPORT`,
    `========================================`,
    `${result.labels.sourceLabel}: ${result.sourceTitle}`,
    `Language: ${result.language} | Length: ${result.length.toUpperCase()}`,
    `Stats: ${result.originalWordCount} original words -> ${result.summaryWordCount} summary words (${result.reductionPercent}% shorter)`,
    ``,
    `${result.labels.overviewHeading.toUpperCase()}`,
    `${result.overview}`,
    ``,
    `${result.labels.takeawaysHeading.toUpperCase()}`,
    ...result.takeaways.map((item) => `• ${item}`),
  ];

  if (result.conclusion) {
    lines.push('', `${result.labels.conclusionHeading.toUpperCase()}`, result.conclusion);
  }

  return lines.join('\n');
}

export function formatQuestionsAsPlainText(result: QuestionsResult): string {
  const lines: string[] = [
    `STUDY QUESTIONS EXPORT (${result.language})`,
    `========================================`,
    ``,
  ];
  result.questions.forEach((q, idx) => {
    lines.push(`${idx + 1}. [${q.category} · ${q.difficulty}] ${q.question}`);
    lines.push(`   Answer: ${q.suggestedAnswer}`);
    lines.push('');
  });
  return lines.join('\n');
}

export function formatMcqsAsPlainText(result: McqsResult): string {
  const letters = ['A', 'B', 'C', 'D'];
  const lines: string[] = [
    `MULTIPLE-CHOICE QUIZ EXPORT (${result.language})`,
    `========================================`,
    ``,
  ];
  result.mcqs.forEach((m, idx) => {
    lines.push(`${idx + 1}. ${m.question}`);
    m.options.forEach((opt, optIdx) => {
      lines.push(`   ${letters[optIdx] || optIdx + 1}) ${opt}`);
    });
    lines.push(`   Correct Answer: ${letters[m.correctIndex] || ''} — ${m.explanation}`);
    lines.push('');
  });
  return lines.join('\n');
}

export async function generateVideoStoryboardWithApi(params: {
  text: string;
  durationMinutes: number;
  language: TargetLanguage;
  tone: VideoTone;
  visualTheme: VideoVisualTheme;
  voice: VideoVoice;
  sourceTitle: string;
}): Promise<VideoStoryboardResult> {
  const startedAt = performance.now();
  const response = await fetch('/api/analyze/video-script', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text: params.text,
      durationMinutes: params.durationMinutes,
      language: params.language,
      tone: params.tone,
      sourceTitle: params.sourceTitle,
    }),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Failed to generate animated video storyboard.');
  }

  const rawScenes = Array.isArray(data.scenes) ? data.scenes : [];
  if (rawScenes.length === 0) {
    throw new Error('Video storyboard returned no scenes. Please try again.');
  }

  return {
    id: `video-${Date.now()}`,
    videoTitle: String(data.videoTitle || params.sourceTitle || 'Explainer Video'),
    subtitle: String(data.subtitle || ''),
    durationMinutes: Number(data.durationMinutes || params.durationMinutes),
    language: params.language,
    voice: params.voice,
    tone: params.tone,
    visualTheme: params.visualTheme,
    scenes: rawScenes.map((scene: Record<string, unknown>, idx: number) => ({
      id: String(scene.id || `scene-${idx + 1}`),
      title: String(scene.title || `Scene ${idx + 1}`),
      visualType: String(scene.visualType || 'bullet-reveal'),
      highlightMetric: String(scene.highlightMetric || ''),
      keyPoints: Array.isArray(scene.keyPoints)
        ? scene.keyPoints.map((pt) => String(pt))
        : [],
      diagramNodes: Array.isArray(scene.diagramNodes)
        ? scene.diagramNodes.map((n) => String(n))
        : [],
      narration: String(scene.narration || ''),
      estimatedSeconds: Math.max(8, Number(scene.estimatedSeconds) || 20),
    })),
    processingMs: Math.round(performance.now() - startedAt),
  };
}

export async function synthesizeSceneAudioWithApi(params: {
  text: string;
  voiceName: VideoVoice;
  style: string;
}): Promise<{ blob: Blob; url: string }> {
  const response = await fetch('/api/analyze/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text: params.text,
      voiceName: params.voiceName,
      style: params.style,
    }),
  });

  const data = (await response.json()) as {
    audioBase64?: string;
    mimeType?: string;
    error?: string;
  };

  if (!response.ok || !data.audioBase64) {
    throw new Error(data.error || 'Failed to synthesize narration audio.');
  }

  const binary = atob(data.audioBase64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }

  const blob = new Blob([bytes], { type: data.mimeType || 'audio/wav' });
  const url = URL.createObjectURL(blob);
  return { blob, url };
}

export function formatVideoScriptAsPlainText(result: VideoStoryboardResult): string {
  const lines: string[] = [
    `ANIMATED VIDEO STORYBOARD & SCRIPT`,
    `========================================`,
    `Title: ${result.videoTitle}`,
    result.subtitle ? `Subtitle: ${result.subtitle}` : '',
    `Duration Target: ${result.durationMinutes} min | Language: ${result.language} | Voice: ${result.voice} (${result.tone})`,
    ``,
  ].filter(Boolean);

  result.scenes.forEach((scene, idx) => {
    lines.push(
      `SCENE ${idx + 1}: ${scene.title} (${scene.estimatedSeconds}s · ${scene.visualType})`,
    );
    if (scene.highlightMetric) {
      lines.push(`  Focal Highlight: ${scene.highlightMetric}`);
    }
    if (scene.diagramNodes.length > 0) {
      lines.push(`  Flow Steps: ${scene.diagramNodes.join(' -> ')}`);
    }
    scene.keyPoints.forEach((pt) => {
      lines.push(`  • ${pt}`);
    });
    lines.push(`  Narration: ${scene.narration}`);
    lines.push('');
  });

  return lines.join('\n');
}
