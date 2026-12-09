import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { extractText } from 'unpdf';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = process.env.PORT ? Number(process.env.PORT) : 3000;
const MODEL_NAME = 'gemini-4-hydrogen';
const TTS_MODEL_NAME = 'gemini-3.8-flash-lite-tts';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is missing. Please add your Gemini API key in the Settings > Secrets panel.',
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

let cachedTtsClient: GoogleGenAI | null = null;
let cachedTtsKey: string | undefined;

function getTtsClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is missing. Please add your Gemini API key in the Settings > Secrets panel.',
    );
  }
  if (!cachedTtsClient || cachedTtsKey !== apiKey) {
    cachedTtsKey = apiKey;
    cachedTtsClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedTtsClient;
}

function handleApiError(res: express.Response, err: unknown, fallbackMessage: string) {
  const message = err instanceof Error ? err.message : fallbackMessage;
  const lower = message.toLowerCase();

  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('gemini_api_key')) {
    return res.status(401).json({
      error: 'Gemini API key is invalid or not configured. Check your key in Settings > Secrets.',
    });
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return res.status(429).json({
      error: 'Rate limit or quota exceeded. Please wait a moment or check your quota in Settings > Secrets.',
    });
  }
  if (lower.includes('503') || lower.includes('unavailable') || lower.includes('high demand')) {
    return res.status(503).json({
      error: 'The AI model is temporarily busy. Please try again in a moment.',
    });
  }
  return res.status(500).json({ error: message || fallbackMessage });
}

async function callGeminiWithRetry<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
      const isTransient =
        msg.includes('503') ||
        msg.includes('unavailable') ||
        msg.includes('high demand') ||
        msg.includes('econnreset') ||
        msg.includes('timeout');
      if (!isTransient || attempt === maxAttempts) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 900 * attempt));
    }
  }
  throw lastError;
}

function isSafeExternalUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      host.endsWith('.local')
    ) {
      return false;
    }
    return host.includes('.');
  } catch {
    return false;
  }
}

function extractReadableTextFromHtml(html: string): { title: string; text: string } {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const rawTitle = titleMatch ? titleMatch[1] : '';
  const cleanTitle = rawTitle
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();

  const stripped = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<footer[\s\S]*?<\/footer>/gi, ' ')
    .replace(/<header[\s\S]*?<\/header>/gi, ' ');

  const paragraphMatches = stripped.match(/<(p|h1|h2|h3|li|article)[^>]*>([\s\S]*?)<\/\1>/gi) || [];
  const extractedBlocks = paragraphMatches
    .map((block) =>
      block
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/\s+/g, ' ')
        .trim(),
    )
    .filter((block) => block.length > 30);

  const uniqueBlocks = Array.from(new Set(extractedBlocks));
  const combined = uniqueBlocks.join('\n\n').slice(0, 18000);

  return {
    title: cleanTitle || 'Web Article',
    text: combined,
  };
}

async function startServer() {
  const app = express();

  app.post(
    '/api/extract-pdf',
    express.raw({ type: ['application/pdf', 'application/octet-stream'], limit: '26mb' }),
    async (req, res) => {
      const pdfBuffer = req.body;
      if (!Buffer.isBuffer(pdfBuffer) || pdfBuffer.length === 0) {
        return res.status(400).json({ error: 'Please upload a valid non-empty PDF file.' });
      }

      try {
        let extractedText = '';
        let totalPages = 1;
        let extractionMode: 'stream' | 'ocr' = 'stream';

        try {
          const parsed = await extractText(new Uint8Array(pdfBuffer), { mergePages: true });
          totalPages = Math.max(1, parsed.totalPages || 1);
          extractedText = (parsed.text || '')
            .replace(/\r\n/g, '\n')
            .replace(/[ \t]+/g, ' ')
            .replace(/\n{3,}/g, '\n\n')
            .trim();
        } catch {
          extractedText = '';
        }

        const wordCount = extractedText.split(/\s+/).filter(Boolean).length;
        if (wordCount < 8 && pdfBuffer.length <= 18 * 1024 * 1024) {
          try {
            const ai = getGeminiClient();
            const ocrResponse = await ai.models.generateContent({
              model: MODEL_NAME,
              contents: {
                parts: [
                  {
                    inlineData: {
                      mimeType: 'application/pdf',
                      data: pdfBuffer.toString('base64'),
                    },
                  },
                  {
                    text: 'Extract all readable text accurately from this PDF document, preserving natural paragraphs and headings. Output plain text only without commentary.',
                  },
                ],
              },
              config: {
                thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              },
            });
            const ocrText = (ocrResponse.text || '').trim();
            if (ocrText.split(/\s+/).filter(Boolean).length >= 8) {
              extractedText = ocrText;
              extractionMode = 'ocr';
            }
          } catch {
            // Preserve whatever text unpdf extracted if OCR fallback fails
          }
        }

        if (!extractedText || extractedText.split(/\s+/).filter(Boolean).length < 5) {
          return res.status(422).json({
            error:
              'Could not extract readable text from this PDF (it may be encrypted or contain only unreadable images). Try a text-based PDF or paste the text directly.',
          });
        }

        return res.json({
          text: extractedText,
          pageCount: totalPages,
          extractionMode,
        });
      } catch (err) {
        return handleApiError(res, err, 'Failed to process the uploaded PDF.');
      }
    },
  );

  app.use(express.json({ limit: '5mb' }));

  app.post('/api/extract-url', async (req, res) => {
    const { url } = req.body as { url?: string };
    if (!url || !isSafeExternalUrl(url)) {
      return res.status(400).json({ error: 'Please provide a valid public http(s) URL.' });
    }

    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(8000),
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; TextStudioBot/1.0)',
          Accept: 'text/html,application/xhtml+xml,text/plain',
        },
      });

      if (!response.ok) {
        return res.status(422).json({
          error: `Unable to fetch page (status ${response.status}). You can paste the article text directly instead.`,
        });
      }

      const contentType = response.headers.get('content-type') || '';
      const rawBody = await response.text();

      if (contentType.includes('text/plain')) {
        const trimmed = rawBody.trim().slice(0, 18000);
        return res.json({
          title: new URL(url).hostname,
          text: trimmed,
          url,
        });
      }

      const extracted = extractReadableTextFromHtml(rawBody);
      if (extracted.text.split(/\s+/).filter(Boolean).length < 25) {
        return res.status(422).json({
          error: 'Could not extract readable article text from this URL (it may require JavaScript or login). Try pasting the text directly.',
        });
      }

      return res.json({
        title: extracted.title,
        text: extracted.text,
        url,
      });
    } catch {
      return res.status(422).json({
        error: 'Could not reach this URL within the timeout window. Paste the text directly or try another link.',
      });
    }
  });

  app.post('/api/analyze/summarize', async (req, res) => {
    const { text, length = 'medium', language = 'English' } = req.body as {
      text?: string;
      length?: 'short' | 'medium' | 'long';
      language?: string;
    };

    if (!text || text.trim().length < 20) {
      return res.status(400).json({ error: 'Please provide at least a few sentences of text to summarize.' });
    }

    const lengthInstructions: Record<string, string> = {
      short: 'Provide a tight 2-sentence executive summary, 2-3 crisp key takeaways, and omit the conclusion.',
      medium: 'Provide a well-balanced 3-4 sentence executive summary, 3-5 clear key takeaways, and omit the conclusion unless essential.',
      long: 'Provide a comprehensive 4-6 sentence executive summary, 5-7 detailed key takeaways, and a thoughtful 2-sentence strategic conclusion.',
    };

    try {
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: `Analyze and summarize the following text in ${language}.\n\nLength guidance: ${lengthInstructions[length] || lengthInstructions.medium}\n\nSource text:\n${text.slice(0, 24000)}`,
        config: {
          systemInstruction:
            'You are a precision editorial analyst. Produce accurate, faithful, non-hallucinated summaries strictly grounded in the source text. Write all headings, labels, overview, takeaways, and conclusion naturally in the requested target language.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              overview: {
                type: Type.STRING,
                description: 'Main executive summary paragraph in the target language.',
              },
              takeaways: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Key bullet points extracted from the text in the target language.',
              },
              conclusion: {
                type: Type.STRING,
                description: 'Closing conclusion or outlook (provide empty string if short length).',
              },
              labels: {
                type: Type.OBJECT,
                properties: {
                  overviewHeading: { type: Type.STRING },
                  takeawaysHeading: { type: Type.STRING },
                  conclusionHeading: { type: Type.STRING },
                  sourceLabel: { type: Type.STRING },
                },
                required: ['overviewHeading', 'takeawaysHeading', 'conclusionHeading', 'sourceLabel'],
              },
            },
            required: ['overview', 'takeaways', 'labels'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      return res.json(parsed);
    } catch (err) {
      return handleApiError(res, err, 'Failed to generate summary.');
    }
  });

  app.post('/api/analyze/questions', async (req, res) => {
    const { text, language = 'English', count = 6 } = req.body as {
      text?: string;
      language?: string;
      count?: number;
    };

    if (!text || text.trim().length < 20) {
      return res.status(400).json({ error: 'Please provide text before generating questions.' });
    }

    const safeCount = Math.min(10, Math.max(3, Number(count) || 6));

    try {
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: `Create ${safeCount} insightful study and comprehension questions based strictly on the provided text. Write all questions, categories, and suggested answers in ${language}.\n\nSource text:\n${text.slice(0, 24000)}`,
        config: {
          systemInstruction:
            'You are an academic educator and assessment designer. Generate diverse questions (Comprehension, Analysis, Application, Critical Thinking) with concise, accurate model answers derived directly from the text.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              questions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    question: { type: Type.STRING },
                    category: { type: Type.STRING },
                    difficulty: { type: Type.STRING },
                    suggestedAnswer: { type: Type.STRING },
                  },
                  required: ['id', 'question', 'category', 'difficulty', 'suggestedAnswer'],
                },
              },
            },
            required: ['questions'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{"questions":[]}').trim());
      return res.json(parsed);
    } catch (err) {
      return handleApiError(res, err, 'Failed to generate questions.');
    }
  });

  app.post('/api/analyze/mcqs', async (req, res) => {
    const { text, language = 'English', count = 5 } = req.body as {
      text?: string;
      language?: string;
      count?: number;
    };

    if (!text || text.trim().length < 20) {
      return res.status(400).json({ error: 'Please provide text before creating MCQs.' });
    }

    const safeCount = Math.min(10, Math.max(3, Number(count) || 5));

    try {
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: `Create ${safeCount} high-quality multiple-choice questions (MCQs) strictly from the following content. Each question must have exactly 4 plausible options, one unambiguous correctIndex (0 to 3), a difficulty level (Easy, Medium, or Hard), and a brief explanation citing the text. Write everything in ${language}.\n\nSource text:\n${text.slice(0, 24000)}`,
        config: {
          systemInstruction:
            'You are an expert exam writer. Craft clear, fair MCQs with plausible distractors and exact zero-based correctIndex (0, 1, 2, or 3).',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              mcqs: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    question: { type: Type.STRING },
                    options: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    correctIndex: { type: Type.INTEGER },
                    explanation: { type: Type.STRING },
                    difficulty: { type: Type.STRING },
                  },
                  required: ['id', 'question', 'options', 'correctIndex', 'explanation', 'difficulty'],
                },
              },
            },
            required: ['mcqs'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{"mcqs":[]}').trim());
      return res.json(parsed);
    } catch (err) {
      return handleApiError(res, err, 'Failed to generate MCQs.');
    }
  });

  app.post('/api/analyze/grammar', async (req, res) => {
    const { text } = req.body as { text?: string };

    if (!text || text.trim().length < 8) {
      return res.status(400).json({ error: 'Please provide text to check for grammar and spelling.' });
    }

    try {
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: `Proofread the following text carefully for spelling mistakes, grammar errors, punctuation issues, and awkward phrasing. For each issue found, provide the exact substring from the original text ("original") so it can be replaced in-place, the corrected replacement ("suggestion"), the issue type ("Spelling", "Grammar", "Punctuation", "Clarity", or "Style"), severity ("high", "medium", or "low"), and a brief explanation. Also provide a full "correctedText" and a short "overallAssessment". If the text has zero errors, return an empty issues array and praise the writing cleanly.\n\nText to check:\n${text.slice(0, 24000)}`,
        config: {
          systemInstruction:
            'You are a meticulous copy editor. Report genuine grammar, spelling, punctuation, and clarity issues accurately. Ensure "original" matches an exact substring in the user text whenever possible.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              overallAssessment: { type: Type.STRING },
              correctedText: { type: Type.STRING },
              issues: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    original: { type: Type.STRING },
                    suggestion: { type: Type.STRING },
                    type: { type: Type.STRING },
                    severity: { type: Type.STRING },
                    explanation: { type: Type.STRING },
                  },
                  required: ['id', 'original', 'suggestion', 'type', 'severity', 'explanation'],
                },
              },
            },
            required: ['overallAssessment', 'correctedText', 'issues'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{"overallAssessment":"","correctedText":"","issues":[]}').trim());
      return res.json(parsed);
    } catch (err) {
      return handleApiError(res, err, 'Failed to check grammar and spelling.');
    }
  });

  app.post('/api/analyze/video-script', async (req, res) => {
    const {
      text,
      durationMinutes = 3,
      language = 'English',
      tone = 'Clear Educator',
      sourceTitle = 'Document Explainer',
    } = req.body as {
      text?: string;
      durationMinutes?: number;
      language?: string;
      tone?: string;
      sourceTitle?: string;
    };

    if (!text || text.trim().length < 20) {
      return res.status(400).json({ error: 'Please provide text before generating an animated video.' });
    }

    const clampedMinutes = Math.min(10, Math.max(2, Math.round(Number(durationMinutes) || 3)));
    const wordsPerMinute = 145;
    const wordsPerSecond = wordsPerMinute / 60;
    const sceneCount = Math.min(16, Math.max(6, Math.round(clampedMinutes * 1.25 + 3.5)));
    const targetWords = clampedMinutes * wordsPerMinute;
    const wordsPerScene = Math.round(targetWords / sceneCount);
    const minWordsPerScene = Math.max(38, Math.round(wordsPerScene * 0.85));

    const depthGuidance =
      clampedMinutes <= 3
        ? 'Focus on tight, crisp core concepts, key evidence, and clear takeaways.'
        : clampedMinutes <= 6
          ? 'Provide structured mid-depth explanations: unpack mechanisms, supporting metrics, real-world context, and practical implications across middle scenes.'
          : 'Provide a comprehensive deep-dive explainer: break down each major concept into dedicated scenes, explain terminology clearly, walk through cause-and-effect chains, illustrate points with concrete scenarios grounded in the text, and include thorough synthesis.';

    const sceneSchema = {
      type: Type.OBJECT,
      properties: {
        videoTitle: { type: Type.STRING },
        subtitle: { type: Type.STRING },
        scenes: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING },
              title: { type: Type.STRING },
              visualType: { type: Type.STRING },
              highlightMetric: { type: Type.STRING },
              keyPoints: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              diagramNodes: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              narration: { type: Type.STRING },
              estimatedSeconds: { type: Type.INTEGER },
            },
            required: [
              'id',
              'title',
              'visualType',
              'highlightMetric',
              'keyPoints',
              'diagramNodes',
              'narration',
              'estimatedSeconds',
            ],
          },
        },
      },
      required: ['videoTitle', 'subtitle', 'scenes'],
    };

    const countScriptWords = (scenes: Array<{ narration?: string }>) =>
      scenes.reduce(
        (sum, sc) =>
          sum + String(sc.narration || '').trim().split(/\s+/).filter(Boolean).length,
        0,
      );

    try {
      const ai = getGeminiClient();
      const initialResponse = await callGeminiWithRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: `Create a structured animated explainer video storyboard based strictly on the provided source text.
STRICT DURATION REQUIREMENT:
- Target video duration: ${clampedMinutes} minutes (${clampedMinutes * 60} seconds at ~145 spoken words per minute).
- Required scene count: EXACTLY ${sceneCount} sequential scenes.
- Required total spoken words across all narrations: ~${targetWords} words (minimum ${Math.round(targetWords * 0.9)} words).
- Required spoken words per scene: ~${wordsPerScene} words per scene (minimum ${minWordsPerScene} words in every scene's narration).
- Depth style: ${depthGuidance}
- Output language: ${language}.
- Narration tone: ${tone}.
- Document reference title: ${sourceTitle}.

For each scene:
- "id": "scene-1", "scene-2", etc.
- "title": short punchy visual headline (3-7 words)
- "visualType": choose from "title-card", "key-stat", "process-flow", "bullet-reveal", "quote-callout", or "summary-takeaway" (start with "title-card" and end with "summary-takeaway", varying middle scenes)
- "highlightMetric": a short focal stat, year, percentage, or key term (1-4 words, or empty string if none)
- "keyPoints": 2 to 4 concise on-screen visual bullet phrases (max 10 words each)
- "diagramNodes": for "process-flow" scenes provide 3-4 short step labels (2-4 words each), otherwise empty array
- "narration": fluent, rich, natural spoken voiceover script in ${language} matching the ${tone} style. MUST be at least ${minWordsPerScene} words (aim for ${wordsPerScene} words). Zero markdown, asterisks, or stage directions.
- "estimatedSeconds": Math.round(words / 2.4) for that scene.

Source text:
${text.slice(0, 24000)}`,
          config: {
            systemInstruction:
              'You are an award-winning motion-graphics scriptwriter and instructional designer. Strictly honor the requested scene count and narration word count targets so the spoken video matches the requested duration in minutes. Stay grounded in the source text and never invent contradictory facts.',
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: sceneSchema,
          },
        }),
      );

      let parsed = JSON.parse(
        (initialResponse.text ?? '{"videoTitle":"Explainer","subtitle":"","scenes":[]}').trim(),
      ) as {
        videoTitle?: string;
        subtitle?: string;
        scenes?: Array<{
          id?: string;
          title?: string;
          visualType?: string;
          highlightMetric?: string;
          keyPoints?: string[];
          diagramNodes?: string[];
          narration?: string;
          estimatedSeconds?: number;
        }>;
      };

      let scenes = Array.isArray(parsed.scenes) ? parsed.scenes : [];
      let actualTotalWords = countScriptWords(scenes);

      // If the generated script fell noticeably short of the requested duration, run one targeted expansion pass
      if (scenes.length > 0 && (actualTotalWords < targetWords * 0.82 || scenes.length < sceneCount - 1)) {
        const expandResponse = await callGeminiWithRetry(() =>
          ai.models.generateContent({
            model: MODEL_NAME,
            contents: `The draft storyboard below only has ${actualTotalWords} spoken words across ${scenes.length} scenes, which is too short for the requested ${clampedMinutes}-minute explainer video (${targetWords} spoken words across ${sceneCount} scenes).

Expand and enrich the storyboard so it reaches the FULL ${clampedMinutes}-minute duration:
1. Output EXACTLY ${sceneCount} scenes (split or add explanatory scenes if fewer than ${sceneCount}).
2. Write ~${wordsPerScene} spoken words (minimum ${minWordsPerScene} words) in EVERY scene's "narration" field so the total spoken word count across all ${sceneCount} scenes is between ${Math.round(targetWords * 0.92)} and ${Math.round(targetWords * 1.1)} words.
3. Expand explanations with deeper step-by-step reasoning, clear definitions, context, and implications strictly grounded in the source text. Keep output language "${language}" and tone "${tone}".

Source text:
${text.slice(0, 16000)}

Draft storyboard to expand:
${JSON.stringify({ videoTitle: parsed.videoTitle, subtitle: parsed.subtitle, scenes })}`,
            config: {
              systemInstruction:
                'You are an expert explainer script editor. Your primary objective is hitting the exact scene count and spoken word count targets so the narrated video runs for the full requested minute duration.',
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              responseMimeType: 'application/json',
              responseSchema: sceneSchema,
            },
          }),
        );

        const expanded = JSON.parse((expandResponse.text ?? '{}').trim()) as typeof parsed;
        if (Array.isArray(expanded.scenes) && countScriptWords(expanded.scenes) > actualTotalWords) {
          parsed = expanded;
          scenes = expanded.scenes;
          actualTotalWords = countScriptWords(scenes);
        }
      }

      // Compute deterministic per-scene estimatedSeconds directly from real spoken word count (~145 WPM)
      const normalizedScenes = scenes.map((sc, idx) => {
        const narrationText = String(sc.narration || '').trim();
        const scWords = narrationText.split(/\s+/).filter(Boolean).length;
        const computedSeconds = Math.max(8, Math.round(scWords / wordsPerSecond));
        return {
          id: String(sc.id || `scene-${idx + 1}`),
          title: String(sc.title || `Scene ${idx + 1}`),
          visualType: String(sc.visualType || 'bullet-reveal'),
          highlightMetric: String(sc.highlightMetric || ''),
          keyPoints: Array.isArray(sc.keyPoints) ? sc.keyPoints.map(String) : [],
          diagramNodes: Array.isArray(sc.diagramNodes) ? sc.diagramNodes.map(String) : [],
          narration: narrationText,
          estimatedSeconds: computedSeconds,
        };
      });

      return res.json({
        videoTitle: parsed.videoTitle || sourceTitle,
        subtitle: parsed.subtitle || '',
        durationMinutes: clampedMinutes,
        language,
        tone,
        scenes: normalizedScenes,
      });
    } catch (err) {
      return handleApiError(res, err, 'Failed to generate animated video storyboard.');
    }
  });

  app.post('/api/analyze/tts', async (req, res) => {
    const {
      text,
      voiceName = 'Kore',
      style = 'Clear, engaging educational narrator',
    } = req.body as {
      text?: string;
      voiceName?: string;
      style?: string;
    };

    if (!text || text.trim().length < 2) {
      return res.status(400).json({ error: 'Narration text is required for audio synthesis.' });
    }

    const allowedVoices = new Set(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']);
    const safeVoice = allowedVoices.has(voiceName) ? voiceName : 'Kore';

    try {
      const ttsAi = getTtsClient();
      const response = await ttsAi.models.generateContent({
        model: TTS_MODEL_NAME,
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: text.slice(0, 4000),
                speechMetadata: {
                  style: style || 'Clear, natural narrator',
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: safeVoice },
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        return res.status(502).json({ error: 'Audio synthesis returned an empty response.' });
      }

      return res.json({
        audioBase64: base64Audio,
        mimeType: 'audio/wav',
      });
    } catch (err) {
      return handleApiError(res, err, 'Failed to synthesize narration audio.');
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
