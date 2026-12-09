import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Captions,
  Download,
  FileAudio,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { VIDEO_TONE_OPTIONS } from '../data/samples';
import type {
  VideoScene,
  VideoStoryboardResult,
  VideoTone,
  VideoVisualTheme,
  VideoVoice,
} from '../types/summarizer';
import { formatDuration, synthesizeSceneAudioWithApi } from '../utils/summarizer';

interface AnimatedVideoPlayerProps {
  storyboard: VideoStoryboardResult;
  voice: VideoVoice;
  tone: VideoTone;
  visualTheme: VideoVisualTheme;
  onError: (message: string) => void;
}

interface ThemePalette {
  bgTop: string;
  bgBottom: string;
  accent: string;
  accentSoft: string;
  accentGlow: string;
  cardBg: string;
  cardBorder: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  captionBg: string;
  captionText: string;
  progressTrack: string;
}

const THEME_PALETTES: Record<VideoVisualTheme, ThemePalette> = {
  'mint-studio': {
    bgTop: '#E9F8F1',
    bgBottom: '#FFFFFF',
    accent: '#047857',
    accentSoft: 'rgba(4, 120, 87, 0.12)',
    accentGlow: 'rgba(16, 185, 129, 0.24)',
    cardBg: 'rgba(255, 255, 255, 0.9)',
    cardBorder: 'rgba(167, 243, 208, 0.75)',
    textPrimary: '#0B1612',
    textSecondary: '#334155',
    textMuted: '#64748B',
    captionBg: 'rgba(6, 20, 15, 0.84)',
    captionText: '#F8FAFC',
    progressTrack: 'rgba(148, 163, 184, 0.28)',
  },
  'editorial-light': {
    bgTop: '#FAF9F6',
    bgBottom: '#F1EFEA',
    accent: '#065F46',
    accentSoft: 'rgba(6, 95, 70, 0.1)',
    accentGlow: 'rgba(16, 185, 129, 0.14)',
    cardBg: 'rgba(255, 255, 255, 0.94)',
    cardBorder: 'rgba(203, 213, 225, 0.75)',
    textPrimary: '#111827',
    textSecondary: '#374151',
    textMuted: '#6B7280',
    captionBg: 'rgba(17, 24, 39, 0.84)',
    captionText: '#F9FAFB',
    progressTrack: 'rgba(156, 163, 175, 0.3)',
  },
  'midnight-slate': {
    bgTop: '#070B14',
    bgBottom: '#0F172A',
    accent: '#38BDF8',
    accentSoft: 'rgba(56, 189, 248, 0.16)',
    accentGlow: 'rgba(37, 99, 235, 0.28)',
    cardBg: 'rgba(15, 23, 42, 0.82)',
    cardBorder: 'rgba(56, 189, 248, 0.26)',
    textPrimary: '#F8FAFC',
    textSecondary: '#CBD5E1',
    textMuted: '#94A3B8',
    captionBg: 'rgba(2, 6, 23, 0.86)',
    captionText: '#F1F5F9',
    progressTrack: 'rgba(148, 163, 184, 0.24)',
  },
};

function easeOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - clamped, 3);
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 4,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length >= maxLines - 1) {
        const remainder = words.slice(i).join(' ');
        let clipped = remainder;
        while (ctx.measureText(`${clipped}...`).width > maxWidth && clipped.length > 4) {
          clipped = clipped.slice(0, -1).trimEnd();
        }
        lines.push(remainder === clipped ? clipped : `${clipped}...`);
        return lines;
      }
    }
  }
  lines.push(current);
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function getActiveCaptionSegment(narration: string, progress: number): string {
  const sentences = narration
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (sentences.length === 0) return '';
  const idx = Math.min(
    sentences.length - 1,
    Math.max(0, Math.floor(progress * sentences.length)),
  );
  return sentences[idx];
}

function drawSceneFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  scene: VideoScene,
  sceneIndex: number,
  totalScenes: number,
  storyboard: VideoStoryboardResult,
  themeKey: VideoVisualTheme,
  sceneProgress: number,
  clockSec: number,
  showCaptions: boolean,
) {
  const palette = THEME_PALETTES[themeKey];
  ctx.save();

  // 1. Background gradient
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, palette.bgTop);
  bgGrad.addColorStop(1, palette.bgBottom);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // 2. Subtle atmospheric floating orbs & vector rings
  const driftX = Math.sin(clockSec * 0.45) * 28;
  const driftY = Math.cos(clockSec * 0.35) * 18;

  const orb1 = ctx.createRadialGradient(
    width * 0.82 + driftX,
    height * 0.28 + driftY,
    20,
    width * 0.82 + driftX,
    height * 0.28 + driftY,
    340,
  );
  orb1.addColorStop(0, palette.accentGlow);
  orb1.addColorStop(1, 'rgba(37, 99, 235, 0)');
  ctx.fillStyle = orb1;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = palette.accentSoft;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(
    width * 0.85 - driftX * 0.4,
    height * 0.35 + driftY * 0.5,
    185,
    115,
    clockSec * 0.12,
    0,
    Math.PI * 2,
  );
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(
    width * 0.85 - driftX * 0.4,
    height * 0.35 + driftY * 0.5,
    130,
    78,
    -clockSec * 0.15,
    0,
    Math.PI * 2,
  );
  ctx.stroke();

  // 3. Top Header Bar
  const padX = 76;
  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.fillStyle = palette.accent;
  ctx.textBaseline = 'middle';
  ctx.fillText(
    `SCENE ${String(sceneIndex + 1).padStart(2, '0')} / ${String(totalScenes).padStart(2, '0')}`,
    padX,
    56,
  );

  ctx.font = '500 18px "Public Sans", sans-serif';
  ctx.fillStyle = palette.textMuted;
  const headerTitle =
    storyboard.videoTitle.length > 52
      ? `${storyboard.videoTitle.slice(0, 52)}...`
      : storyboard.videoTitle;
  const headerTitleW = ctx.measureText(headerTitle).width;
  ctx.fillText(headerTitle, width - padX - headerTitleW, 56);

  // Top progress line across whole video
  const overallProgress =
    (sceneIndex + Math.max(0, Math.min(1, sceneProgress))) / Math.max(1, totalScenes);
  ctx.fillStyle = palette.progressTrack;
  drawRoundedRect(ctx, padX, 82, width - padX * 2, 4, 2);
  ctx.fill();
  ctx.fillStyle = palette.accent;
  drawRoundedRect(ctx, padX, 82, (width - padX * 2) * overallProgress, 4, 2);
  ctx.fill();

  const enter = easeOutCubic(Math.min(1, sceneProgress * 3.4));
  const slideOffset = (1 - enter) * 26;
  const contentTop = 132;

  // 4. Layout Dispatch by visualType
  const vType = scene.visualType || 'bullet-reveal';

  if (vType === 'title-card') {
    ctx.globalAlpha = enter;
    ctx.font = '700 54px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = palette.textPrimary;
    ctx.textBaseline = 'top';
    const titleLines = wrapTextLines(ctx, scene.title, width - padX * 2 - 140, 3);
    let yCursor = 195 + slideOffset;
    titleLines.forEach((line) => {
      ctx.fillText(line, padX, yCursor);
      yCursor += 66;
    });

    const subText = storyboard.subtitle || scene.keyPoints[0] || '';
    if (subText) {
      ctx.font = '400 25px "Public Sans", sans-serif';
      ctx.fillStyle = palette.textSecondary;
      const subLines = wrapTextLines(ctx, subText, width - padX * 2 - 180, 3);
      yCursor += 18;
      subLines.forEach((line) => {
        ctx.fillText(line, padX, yCursor);
        yCursor += 36;
      });
    }

    if (scene.highlightMetric || scene.keyPoints.length > 0) {
      const chipText = scene.highlightMetric || scene.keyPoints[0];
      ctx.font = '600 20px "JetBrains Mono", monospace';
      const chipW = Math.min(540, ctx.measureText(chipText).width + 44);
      ctx.fillStyle = palette.cardBg;
      ctx.strokeStyle = palette.cardBorder;
      ctx.lineWidth = 1.5;
      drawRoundedRect(ctx, padX, yCursor + 24, chipW, 48, 14);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = palette.accent;
      ctx.textBaseline = 'middle';
      ctx.fillText(chipText, padX + 22, yCursor + 48);
    }
  } else if (vType === 'key-stat') {
    ctx.globalAlpha = enter;
    ctx.font = '700 38px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = palette.textPrimary;
    ctx.textBaseline = 'top';
    const headLines = wrapTextLines(ctx, scene.title, width - padX * 2, 2);
    let yHead = contentTop + slideOffset;
    headLines.forEach((line) => {
      ctx.fillText(line, padX, yHead);
      yHead += 48;
    });

    const bodyY = yHead + 28;
    const leftCardW = 410;
    const cardH = 300;
    ctx.fillStyle = palette.cardBg;
    ctx.strokeStyle = palette.cardBorder;
    ctx.lineWidth = 1.5;
    drawRoundedRect(ctx, padX, bodyY, leftCardW, cardH, 22);
    ctx.fill();
    ctx.stroke();

    const focal = scene.highlightMetric || scene.keyPoints[0] || 'Key Insight';
    ctx.font = focal.length > 12 ? '700 42px "Plus Jakarta Sans", sans-serif' : '700 66px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = palette.accent;
    const statLines = wrapTextLines(ctx, focal, leftCardW - 56, 3);
    let statY = bodyY + 70;
    statLines.forEach((line) => {
      ctx.fillText(line, padX + 28, statY);
      statY += focal.length > 12 ? 52 : 76;
    });

    ctx.font = '500 18px "Public Sans", sans-serif';
    ctx.fillStyle = palette.textMuted;
    ctx.fillText('Key takeaway from document', padX + 28, bodyY + cardH - 48);

    const rightX = padX + leftCardW + 36;
    const rightW = width - rightX - padX;
    const bullets = scene.keyPoints.slice(0, 4);
    bullets.forEach((pt, idx) => {
      const itemDelay = 0.1 + idx * 0.14;
      const itemAlpha = easeOutCubic((sceneProgress - itemDelay) * 4);
      if (itemAlpha <= 0.02) return;

      ctx.save();
      ctx.globalAlpha = itemAlpha;
      const cardY = bodyY + idx * 76 + (1 - itemAlpha) * 16;
      ctx.fillStyle = palette.cardBg;
      ctx.strokeStyle = palette.cardBorder;
      ctx.lineWidth = 1.25;
      drawRoundedRect(ctx, rightX, cardY, rightW, 64, 14);
      ctx.fill();
      ctx.stroke();

      ctx.font = '600 17px "JetBrains Mono", monospace';
      ctx.fillStyle = palette.accent;
      ctx.textBaseline = 'middle';
      ctx.fillText(`0${idx + 1}`, rightX + 20, cardY + 32);

      ctx.font = '500 20px "Public Sans", sans-serif';
      ctx.fillStyle = palette.textPrimary;
      const line = wrapTextLines(ctx, pt, rightW - 76, 1)[0] || pt;
      ctx.fillText(line, rightX + 60, cardY + 32);
      ctx.restore();
    });
  } else if (vType === 'process-flow') {
    ctx.globalAlpha = enter;
    ctx.font = '700 38px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = palette.textPrimary;
    ctx.textBaseline = 'top';
    const headLines = wrapTextLines(ctx, scene.title, width - padX * 2, 2);
    let yHead = contentTop + slideOffset;
    headLines.forEach((line) => {
      ctx.fillText(line, padX, yHead);
      yHead += 48;
    });

    const nodes =
      scene.diagramNodes.length >= 2
        ? scene.diagramNodes.slice(0, 4)
        : scene.keyPoints.slice(0, 4);
    const count = Math.max(2, nodes.length);
    const gap = 36;
    const availW = width - padX * 2;
    const nodeW = (availW - gap * (count - 1)) / count;
    const nodeY = yHead + 46;
    const nodeH = 180;

    // Connecting lines + moving pulse dot
    for (let i = 0; i < count - 1; i += 1) {
      const startX = padX + nodeW * (i + 1) + gap * i;
      const endX = startX + gap;
      const midY = nodeY + nodeH / 2;
      ctx.strokeStyle = palette.cardBorder;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(startX, midY);
      ctx.lineTo(endX, midY);
      ctx.stroke();

      const pulseX = startX + ((clockSec * 1.1 + i * 0.3) % 1) * gap;
      ctx.fillStyle = palette.accent;
      ctx.beginPath();
      ctx.arc(pulseX, midY, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    nodes.forEach((label, idx) => {
      const itemAlpha = easeOutCubic((sceneProgress - idx * 0.12) * 4);
      ctx.save();
      ctx.globalAlpha = Math.max(0.15, itemAlpha);
      const x = padX + idx * (nodeW + gap);
      const y = nodeY + (1 - itemAlpha) * 18;

      ctx.fillStyle = palette.cardBg;
      ctx.strokeStyle = palette.cardBorder;
      ctx.lineWidth = 1.5;
      drawRoundedRect(ctx, x, y, nodeW, nodeH, 18);
      ctx.fill();
      ctx.stroke();

      ctx.font = '600 18px "JetBrains Mono", monospace';
      ctx.fillStyle = palette.accent;
      ctx.textBaseline = 'top';
      ctx.fillText(`STEP ${idx + 1}`, x + 22, y + 24);

      ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = palette.textPrimary;
      const wrapped = wrapTextLines(ctx, label, nodeW - 44, 3);
      wrapped.forEach((ln, li) => {
        ctx.fillText(ln, x + 22, y + 66 + li * 30);
      });
      ctx.restore();
    });

    if (scene.keyPoints[0]) {
      ctx.font = '400 21px "Public Sans", sans-serif';
      ctx.fillStyle = palette.textSecondary;
      ctx.textBaseline = 'top';
      const subLines = wrapTextLines(ctx, scene.keyPoints[0], width - padX * 2, 2);
      subLines.forEach((ln, li) => {
        ctx.fillText(ln, padX, nodeY + nodeH + 42 + li * 30);
      });
    }
  } else {
    // bullet-reveal, quote-callout, summary-takeaway
    ctx.globalAlpha = enter;
    ctx.font = '700 40px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = palette.textPrimary;
    ctx.textBaseline = 'top';
    const headLines = wrapTextLines(ctx, scene.title, width - padX * 2 - 240, 2);
    let yHead = contentTop + slideOffset;
    headLines.forEach((line) => {
      ctx.fillText(line, padX, yHead);
      yHead += 50;
    });

    if (scene.highlightMetric) {
      ctx.font = '600 18px "JetBrains Mono", monospace';
      const metricW = Math.min(300, ctx.measureText(scene.highlightMetric).width + 36);
      const metricX = width - padX - metricW;
      ctx.fillStyle = palette.accentSoft;
      drawRoundedRect(ctx, metricX, contentTop + 4, metricW, 42, 12);
      ctx.fill();
      ctx.fillStyle = palette.accent;
      ctx.textBaseline = 'middle';
      ctx.fillText(scene.highlightMetric, metricX + 18, contentTop + 25);
    }

    const listStartY = yHead + 28;
    const points = scene.keyPoints.slice(0, 4);
    const cols = points.length >= 4 ? 2 : 1;
    const gap = 22;
    const cardW = cols === 2 ? (width - padX * 2 - gap) / 2 : width - padX * 2;
    const cardH = cols === 2 ? 142 : 84;

    points.forEach((pt, idx) => {
      const delay = 0.08 + idx * 0.14;
      const alpha = easeOutCubic((sceneProgress - delay) * 4);
      if (alpha <= 0.02) return;

      ctx.save();
      ctx.globalAlpha = alpha;
      const colIdx = cols === 2 ? idx % 2 : 0;
      const rowIdx = cols === 2 ? Math.floor(idx / 2) : idx;
      const x = padX + colIdx * (cardW + gap);
      const y = listStartY + rowIdx * (cardH + 18) + (1 - alpha) * 18;

      ctx.fillStyle = palette.cardBg;
      ctx.strokeStyle = palette.cardBorder;
      ctx.lineWidth = 1.5;
      drawRoundedRect(ctx, x, y, cardW, cardH, 16);
      ctx.fill();
      ctx.stroke();

      ctx.font = '600 18px "JetBrains Mono", monospace';
      ctx.fillStyle = palette.accent;
      ctx.textBaseline = 'top';
      ctx.fillText(String(idx + 1).padStart(2, '0'), x + 24, y + (cols === 2 ? 24 : 28));

      ctx.font = '500 21px "Public Sans", sans-serif';
      ctx.fillStyle = palette.textPrimary;
      const lines = wrapTextLines(ctx, pt, cardW - 92, cols === 2 ? 3 : 2);
      lines.forEach((ln, li) => {
        ctx.fillText(ln, x + 70, y + (cols === 2 ? 22 : 24) + li * 28);
      });
      ctx.restore();
    });
  }

  // 5. Optional Live Caption Bar
  if (showCaptions && scene.narration) {
    const activeCaption = getActiveCaptionSegment(scene.narration, sceneProgress);
    if (activeCaption) {
      ctx.globalAlpha = 1;
      ctx.font = '500 20px "Public Sans", sans-serif';
      const capLines = wrapTextLines(ctx, activeCaption, width - 220, 2);
      const boxH = capLines.length === 2 ? 78 : 50;
      const boxY = height - boxH - 26;

      ctx.fillStyle = palette.captionBg;
      drawRoundedRect(ctx, 88, boxY, width - 176, boxH, 14);
      ctx.fill();

      ctx.fillStyle = palette.captionText;
      ctx.textBaseline = 'middle';
      capLines.forEach((line, idx) => {
        const lineW = ctx.measureText(line).width;
        const lineY =
          capLines.length === 2
            ? boxY + 25 + idx * 28
            : boxY + boxH / 2;
        ctx.fillText(line, (width - lineW) / 2, lineY);
      });
    }
  }

  ctx.restore();
}

function concatenateWavBlobs(blobs: Blob[]): Promise<Blob> {
  return Promise.all(blobs.map((b) => b.arrayBuffer())).then((buffers) => {
    const pcmChunks: ArrayBuffer[] = [];
    let sampleRate = 24000;
    let numChannels = 1;
    let bitsPerSample = 16;

    buffers.forEach((buf, idx) => {
      if (buf.byteLength <= 44) return;
      const view = new DataView(buf);
      if (idx === 0) {
        numChannels = view.getUint16(22, true) || 1;
        sampleRate = view.getUint32(24, true) || 24000;
        bitsPerSample = view.getUint16(34, true) || 16;
      }
      pcmChunks.push(buf.slice(44));
    });

    const totalPcmBytes = pcmChunks.reduce((sum, chunk) => sum + chunk.byteLength, 0);
    const header = new ArrayBuffer(44);
    const view = new DataView(header);
    const writeStr = (offset: number, str: string) => {
      for (let i = 0; i < str.length; i += 1) {
        view.setUint8(offset + i, str.charCodeAt(i));
      }
    };

    const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
    const blockAlign = (numChannels * bitsPerSample) / 8;

    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + totalPcmBytes, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, numChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, byteRate, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, bitsPerSample, true);
    writeStr(36, 'data');
    view.setUint32(40, totalPcmBytes, true);

    return new Blob([header, ...pcmChunks], { type: 'audio/wav' });
  });
}

export const AnimatedVideoPlayer: React.FC<AnimatedVideoPlayerProps> = ({
  storyboard,
  voice,
  tone,
  visualTheme,
  onError,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCacheRef = useRef<Map<string, { blob: Blob; url: string }>>(new Map());
  const inFlightAudioRef = useRef<
    Map<string, Promise<{ blob: Blob; url: string }>>
  >(new Map());
  const exportCancelledRef = useRef(false);
  const sceneAdvanceTimerRef = useRef<number | null>(null);

  const [currentSceneIdx, setCurrentSceneIdx] = useState(0);
  const [sceneProgress, setSceneProgress] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isSynthesizingAudio, setIsSynthesizingAudio] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState<1 | 1.25 | 1.5>(1);
  const [showCaptions, setShowCaptions] = useState(true);
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  const toneConfig = useMemo(
    () => VIDEO_TONE_OPTIONS.find((t) => t.value === tone) || VIDEO_TONE_OPTIONS[0],
    [tone],
  );

  const getCacheKey = useCallback(
    (scene: VideoScene) => `${voice}::${tone}::${scene.id}::${scene.narration.slice(0, 32)}`,
    [voice, tone],
  );

  const getOrFetchSceneAudio = useCallback(
    async (scene: VideoScene): Promise<{ blob: Blob; url: string }> => {
      const key = getCacheKey(scene);
      const cached = audioCacheRef.current.get(key);
      if (cached) return cached;

      const existingFlight = inFlightAudioRef.current.get(key);
      if (existingFlight) return existingFlight;

      const promise = synthesizeSceneAudioWithApi({
        text: scene.narration || scene.title,
        voiceName: voice,
        style: toneConfig.ttsStyle,
      })
        .then((res) => {
          audioCacheRef.current.set(key, res);
          inFlightAudioRef.current.delete(key);
          return res;
        })
        .catch((err) => {
          inFlightAudioRef.current.delete(key);
          throw err;
        });

      inFlightAudioRef.current.set(key, promise);
      return promise;
    },
    [getCacheKey, voice, toneConfig.ttsStyle],
  );

  // Clean up object URLs on unmount or storyboard reset
  useEffect(() => {
    const cache = audioCacheRef.current;
    return () => {
      exportCancelledRef.current = true;
      if (sceneAdvanceTimerRef.current !== null) {
        window.clearTimeout(sceneAdvanceTimerRef.current);
        sceneAdvanceTimerRef.current = null;
      }
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = '';
      }
      cache.forEach((entry) => URL.revokeObjectURL(entry.url));
      cache.clear();
    };
  }, [storyboard.id]);

  // Reset player state when storyboard changes
  useEffect(() => {
    if (sceneAdvanceTimerRef.current !== null) {
      window.clearTimeout(sceneAdvanceTimerRef.current);
      sceneAdvanceTimerRef.current = null;
    }
    setCurrentSceneIdx(0);
    setSceneProgress(0);
    setIsPlaying(false);
    setIsSynthesizingAudio(false);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
  }, [storyboard.id]);

  // Pause & reset current audio when voice or tone changes mid-playback
  useEffect(() => {
    if (sceneAdvanceTimerRef.current !== null) {
      window.clearTimeout(sceneAdvanceTimerRef.current);
      sceneAdvanceTimerRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setIsPlaying(false);
  }, [voice, tone]);

  // Sync volume & playback rate
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.muted = isMuted;
      audioRef.current.playbackRate = playbackRate;
    }
  }, [isMuted, playbackRate]);

  // Play specific scene
  const startScenePlayback = useCallback(
    async (targetIdx: number) => {
      const scene = storyboard.scenes[targetIdx];
      if (!scene) return;

      setCurrentSceneIdx(targetIdx);
      setSceneProgress(0);
      setIsSynthesizingAudio(true);

      try {
        const audioAsset = await getOrFetchSceneAudio(scene);
        // Preload next 1 scene cleanly in background
        const nextScene = storyboard.scenes[targetIdx + 1];
        if (nextScene) {
          getOrFetchSceneAudio(nextScene).catch(() => {});
        }

        const audioEl = audioRef.current || new Audio();
        audioRef.current = audioEl;
        audioEl.src = audioAsset.url;
        audioEl.muted = isMuted;
        audioEl.playbackRate = playbackRate;

        audioEl.onended = () => {
          if (targetIdx < storyboard.scenes.length - 1) {
            sceneAdvanceTimerRef.current = window.setTimeout(() => {
              sceneAdvanceTimerRef.current = null;
              startScenePlayback(targetIdx + 1);
            }, 550);
          } else {
            setIsPlaying(false);
            setSceneProgress(1);
          }
        };

        await audioEl.play();
        setIsPlaying(true);
      } catch (err) {
        setIsPlaying(false);
        onError(
          err instanceof Error
            ? err.message
            : 'Unable to synthesize or play narration audio.',
        );
      } finally {
        setIsSynthesizingAudio(false);
      }
    },
    [storyboard.scenes, getOrFetchSceneAudio, isMuted, playbackRate, onError],
  );

  const handleTogglePlay = async () => {
    if (isSynthesizingAudio) return;
    if (sceneAdvanceTimerRef.current !== null) {
      window.clearTimeout(sceneAdvanceTimerRef.current);
      sceneAdvanceTimerRef.current = null;
    }

    if (isPlaying && audioRef.current) {
      audioRef.current.pause();
      setIsPlaying(false);
      return;
    }

    const currentScene = storyboard.scenes[currentSceneIdx];
    if (!currentScene) return;

    const currentKey = getCacheKey(currentScene);
    const cached = audioCacheRef.current.get(currentKey);
    if (
      audioRef.current &&
      cached &&
      audioRef.current.src === cached.url &&
      audioRef.current.currentTime > 0 &&
      !audioRef.current.ended
    ) {
      try {
        await audioRef.current.play();
        setIsPlaying(true);
      } catch {
        await startScenePlayback(currentSceneIdx);
      }
    } else {
      await startScenePlayback(currentSceneIdx);
    }
  };

  const handleJumpToScene = async (idx: number) => {
    if (sceneAdvanceTimerRef.current !== null) {
      window.clearTimeout(sceneAdvanceTimerRef.current);
      sceneAdvanceTimerRef.current = null;
    }
    const safeIdx = Math.max(0, Math.min(storyboard.scenes.length - 1, idx));
    if (audioRef.current) {
      audioRef.current.pause();
    }
    if (isPlaying) {
      await startScenePlayback(safeIdx);
    } else {
      setCurrentSceneIdx(safeIdx);
      setSceneProgress(0.35);
    }
  };

  const handleRestart = async () => {
    if (sceneAdvanceTimerRef.current !== null) {
      window.clearTimeout(sceneAdvanceTimerRef.current);
      sceneAdvanceTimerRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
    }
    await startScenePlayback(0);
  };

  // 60fps Canvas Render Loop (throttles React progress UI updates to ~10fps)
  useEffect(() => {
    let rafId = 0;
    const startClock = performance.now();
    let lastProgressSync = 0;

    const render = (now: number) => {
      const canvas = canvasRef.current;
      const scene = storyboard.scenes[currentSceneIdx];
      if (canvas && scene) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          let activeProgress = sceneProgress;
          if (isPlaying && audioRef.current && audioRef.current.duration > 0) {
            activeProgress = Math.min(
              1,
              audioRef.current.currentTime / audioRef.current.duration,
            );
            if (now - lastProgressSync > 120) {
              lastProgressSync = now;
              setSceneProgress(activeProgress);
            }
          } else if (!isPlaying && sceneProgress === 0) {
            activeProgress = 0.85;
          }

          drawSceneFrame(
            ctx,
            canvas.width,
            canvas.height,
            scene,
            currentSceneIdx,
            storyboard.scenes.length,
            storyboard,
            visualTheme,
            activeProgress,
            (now - startClock) / 1000,
            showCaptions,
          );
        }
      }
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [
    storyboard,
    currentSceneIdx,
    sceneProgress,
    isPlaying,
    visualTheme,
    showCaptions,
  ]);

  // Download Combined Narration WAV Audio
  const handleDownloadAudio = async () => {
    if (exportStatus) return;
    exportCancelledRef.current = false;

    try {
      const blobs: Blob[] = [];
      for (let i = 0; i < storyboard.scenes.length; i += 1) {
        if (exportCancelledRef.current) return;
        setExportStatus(`Preparing audio ${i + 1}/${storyboard.scenes.length}...`);
        const asset = await getOrFetchSceneAudio(storyboard.scenes[i]);
        blobs.push(asset.blob);
      }

      const mergedWav = await concatenateWavBlobs(blobs);
      const url = URL.createObjectURL(mergedWav);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `${storyboard.videoTitle
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .slice(0, 40)}-narration.wav`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(url);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to export narration audio.');
    } finally {
      setExportStatus(null);
    }
  };

  // Record Animated Canvas + Real Audio into Downloadable WebM Video
  const handleDownloadVideo = async () => {
    if (exportStatus) return;
    if (typeof MediaRecorder === 'undefined') {
      onError('Video recording is not supported in this browser. Try Download Audio (.wav).');
      return;
    }

    exportCancelledRef.current = false;
    if (audioRef.current) {
      audioRef.current.pause();
      setIsPlaying(false);
    }

    let audioCtx: AudioContext | null = null;
    try {
      const sceneAssets: { scene: VideoScene; audioBuffer: AudioBuffer }[] = [];
      audioCtx = new AudioContext();

      for (let i = 0; i < storyboard.scenes.length; i += 1) {
        if (exportCancelledRef.current) return;
        setExportStatus(`Synthesizing scene ${i + 1}/${storyboard.scenes.length}...`);
        const asset = await getOrFetchSceneAudio(storyboard.scenes[i]);
        const decoded = await audioCtx.decodeAudioData(await asset.blob.arrayBuffer());
        sceneAssets.push({ scene: storyboard.scenes[i], audioBuffer: decoded });
      }

      if (exportCancelledRef.current) return;

      const offscreen = document.createElement('canvas');
      offscreen.width = 1280;
      offscreen.height = 720;
      const offCtx = offscreen.getContext('2d');
      if (!offCtx) {
        throw new Error('Could not initialize offscreen video canvas.');
      }

      const videoStream = offscreen.captureStream(30);
      const audioDest = audioCtx.createMediaStreamDestination();
      const combinedStream = new MediaStream([
        ...videoStream.getVideoTracks(),
        ...audioDest.stream.getAudioTracks(),
      ]);

      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
        ? 'video/webm;codecs=vp9,opus'
        : 'video/webm';
      const recorder = new MediaRecorder(combinedStream, { mimeType });
      const recordedChunks: Blob[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) recordedChunks.push(e.data);
      };

      const recordingDone = new Promise<Blob>((resolve) => {
        recorder.onstop = () => {
          resolve(new Blob(recordedChunks, { type: mimeType }));
        };
      });

      recorder.start(250);

      for (let i = 0; i < sceneAssets.length; i += 1) {
        if (exportCancelledRef.current) {
          recorder.stop();
          return;
        }

        const { scene, audioBuffer } = sceneAssets[i];
        setExportStatus(`Recording video scene ${i + 1}/${sceneAssets.length}...`);

        const source = audioCtx.createBufferSource();
        source.buffer = audioBuffer;
        source.connect(audioDest);
        source.start();

        const durationMs = audioBuffer.duration * 1000;
        const startMs = performance.now();

        await new Promise<void>((resolve) => {
          const tick = () => {
            if (exportCancelledRef.current) {
              try {
                source.stop();
              } catch {
                // ignore
              }
              resolve();
              return;
            }
            const elapsed = performance.now() - startMs;
            const prog = Math.min(1, elapsed / Math.max(1, durationMs));
            drawSceneFrame(
              offCtx,
              offscreen.width,
              offscreen.height,
              scene,
              i,
              sceneAssets.length,
              storyboard,
              visualTheme,
              prog,
              elapsed / 1000,
              showCaptions,
            );
            if (elapsed >= durationMs) {
              resolve();
            } else {
              requestAnimationFrame(tick);
            }
          };
          requestAnimationFrame(tick);
        });
      }

      recorder.stop();
      const videoBlob = await recordingDone;
      if (exportCancelledRef.current) return;

      const url = URL.createObjectURL(videoBlob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `${storyboard.videoTitle
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .slice(0, 40)}-explainer.webm`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(url);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to export animated video.');
    } finally {
      if (audioCtx) {
        audioCtx.close().catch(() => {});
      }
      setExportStatus(null);
    }
  };

  const totalEstimatedSec = useMemo(
    () => storyboard.scenes.reduce((sum, s) => sum + s.estimatedSeconds, 0),
    [storyboard.scenes],
  );

  const currentScene = storyboard.scenes[currentSceneIdx];

  return (
    <div className="flex flex-col gap-5">
      {/* Header Metadata Line */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-emerald-200/70 dark:border-emerald-900/50">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-slate-950 dark:text-white truncate">
            {storyboard.videoTitle}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
            Target {storyboard.durationMinutes} min · {storyboard.scenes.length} scenes · ~
            {formatDuration(totalEstimatedSec)} · {voice} ({tone}) · {storyboard.language}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {exportStatus ? (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#ECF7F2] dark:bg-emerald-950/50 text-xs font-medium text-[#047857] dark:text-emerald-300">
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              <span>{exportStatus}</span>
              <button
                type="button"
                onClick={() => {
                  exportCancelledRef.current = true;
                  setExportStatus(null);
                }}
                aria-label="Cancel export"
                className="p-0.5 hover:text-red-600 dark:hover:text-red-400"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={handleDownloadAudio}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl border border-emerald-200/80 dark:border-emerald-900/50 bg-white dark:bg-[#0B1613] text-slate-700 dark:text-slate-200 hover:bg-[#ECF7F2] dark:hover:bg-[#11241E] transition-colors whitespace-nowrap"
              >
                <FileAudio className="w-3.5 h-3.5 text-[#047857] dark:text-emerald-400" aria-hidden="true" />
                <span>Audio WAV</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadVideo}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-[#047857] hover:bg-[#065F46] text-white shadow-xs transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Download Video</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* 16:9 Animated Canvas Stage */}
      <div className="rounded-2xl overflow-hidden border border-emerald-200/80 dark:border-emerald-900/50 bg-slate-950 shadow-sm">
        <div className="relative aspect-video w-full">
          <canvas
            ref={canvasRef}
            width={1280}
            height={720}
            className="w-full h-full block"
          />
          {isSynthesizingAudio && (
            <div className="absolute inset-0 bg-slate-950/35 backdrop-blur-[2px] flex items-center justify-center">
              <div className="inline-flex items-center gap-2.5 px-4 py-2 rounded-xl bg-white/95 dark:bg-[#0B1613]/95 text-xs font-semibold text-slate-900 dark:text-slate-100 shadow-md">
                <Loader2 className="w-4 h-4 animate-spin text-[#047857]" aria-hidden="true" />
                <span>Synthesizing {voice} narration audio...</span>
              </div>
            </div>
          )}
        </div>

        {/* Video Transport Controls */}
        <div className="bg-white dark:bg-[#0B1613] border-t border-emerald-100 dark:border-emerald-900/50 px-4 py-3 space-y-2.5">
          {/* Interactive Scene Progress Bar */}
          <div
            className="grid gap-1"
            style={{
              gridTemplateColumns: `repeat(${storyboard.scenes.length}, minmax(0, 1fr))`,
            }}
          >
            {storyboard.scenes.map((scene, idx) => {
              const fillPercent =
                idx < currentSceneIdx
                  ? 100
                  : idx === currentSceneIdx
                    ? Math.round((isPlaying ? sceneProgress : Math.max(0.15, sceneProgress)) * 100)
                    : 0;
              return (
                <button
                  key={scene.id}
                  type="button"
                  onClick={() => handleJumpToScene(idx)}
                  title={`Scene ${idx + 1}: ${scene.title}`}
                  aria-label={`Jump to Scene ${idx + 1}: ${scene.title}`}
                  className="h-2 rounded-full bg-emerald-100 dark:bg-emerald-950 overflow-hidden cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                >
                  <div
                    className="h-full bg-[#047857] dark:bg-emerald-400 transition-[width] duration-150"
                    style={{ width: `${fillPercent}%` }}
                  />
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleTogglePlay}
                disabled={isSynthesizingAudio}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white text-xs font-semibold transition-colors disabled:opacity-60 whitespace-nowrap"
              >
                {isPlaying ? (
                  <>
                    <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Play</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => handleJumpToScene(currentSceneIdx - 1)}
                disabled={currentSceneIdx === 0 || isSynthesizingAudio}
                aria-label="Previous scene"
                className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-emerald-50 dark:hover:bg-[#11241E] disabled:opacity-40"
              >
                <SkipBack className="w-4 h-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => handleJumpToScene(currentSceneIdx + 1)}
                disabled={
                  currentSceneIdx >= storyboard.scenes.length - 1 || isSynthesizingAudio
                }
                aria-label="Next scene"
                className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-emerald-50 dark:hover:bg-[#11241E] disabled:opacity-40"
              >
                <SkipForward className="w-4 h-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={handleRestart}
                disabled={isSynthesizingAudio}
                aria-label="Restart video"
                className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-emerald-50 dark:hover:bg-[#11241E] disabled:opacity-40"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              </button>

              <span className="ml-1.5 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
                {currentSceneIdx + 1}/{storyboard.scenes.length}
                {currentScene ? ` · ${currentScene.title}` : ''}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  setPlaybackRate((prev) =>
                    prev === 1 ? 1.25 : prev === 1.25 ? 1.5 : 1,
                  )
                }
                className="px-2 py-1 text-xs font-mono font-medium rounded-lg border border-emerald-200/80 dark:border-emerald-900/50 text-slate-700 dark:text-slate-200 hover:bg-emerald-50 dark:hover:bg-[#11241E]"
              >
                {playbackRate}x
              </button>

              <button
                type="button"
                onClick={() => setShowCaptions((prev) => !prev)}
                aria-pressed={showCaptions}
                aria-label="Toggle captions"
                className={`p-1.5 rounded-lg border transition-colors ${
                  showCaptions
                    ? 'border-[#047857]/40 bg-[#ECF7F2] dark:bg-emerald-950/50 text-[#047857] dark:text-emerald-400'
                    : 'border-emerald-200/80 dark:border-emerald-900/50 text-slate-500 dark:text-slate-400'
                }`}
              >
                <Captions className="w-4 h-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => setIsMuted((prev) => !prev)}
                aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
                className="p-1.5 rounded-lg border border-emerald-200/80 dark:border-emerald-900/50 text-slate-600 dark:text-slate-300 hover:bg-emerald-50 dark:hover:bg-[#11241E]"
              >
                {isMuted ? (
                  <VolumeX className="w-4 h-4 text-red-500" aria-hidden="true" />
                ) : (
                  <Volume2 className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Scene Timeline & Narration Script */}
      <div className="space-y-2">
        <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400 tracking-wide">
          Scene Timeline &amp; Narration Script
        </h4>
        <div className="divide-y divide-emerald-100 dark:divide-emerald-900/40 rounded-xl border border-emerald-200/75 dark:border-emerald-900/50 bg-[#F4FAF7]/60 dark:bg-[#08120F]/50">
          {storyboard.scenes.map((scene, idx) => {
            const isActive = idx === currentSceneIdx;
            return (
              <button
                key={scene.id}
                type="button"
                onClick={() => handleJumpToScene(idx)}
                className={`w-full text-left px-4 py-3 transition-colors flex items-start gap-3 ${
                  isActive
                    ? 'bg-[#ECF7F2] dark:bg-emerald-950/35'
                    : 'hover:bg-white/80 dark:hover:bg-[#0E1E19]/70'
                }`}
              >
                <span
                  className={`font-mono text-xs font-semibold tabular-nums mt-0.5 shrink-0 ${
                    isActive
                      ? 'text-[#047857] dark:text-emerald-400'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {scene.title}
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                      ~{scene.estimatedSeconds}s
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400 line-clamp-2">
                    {scene.narration}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
