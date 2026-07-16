import { writeFileSync } from "node:fs";
import { join } from "node:path";
import type { CaptionTrack, CaptionSegment, VoiceoverData, VideoScript } from "./types.js";

// ============================================================
// Caption/Subtitle Generator - creates SRT and WEBVTT captions
// ============================================================

export interface CaptionOptions {
  /** Maximum characters per caption segment */
  maxCharsPerSegment?: number;
  /** Whether to use word-level or phrase-level timing */
  timingGranularity?: "word" | "phrase";
}

/**
 * Generate captions from a script and voiceover data
 */
export function generateCaptions(
  script: VideoScript,
  voiceover: VoiceoverData,
  outputDir: string,
  videoId: string,
  options: CaptionOptions = {}
): CaptionTrack {
  const { maxCharsPerSegment = 42 } = options;

  // Generate caption segments from the word timings
  const segments = buildCaptionSegments(voiceover.wordTimings, maxCharsPerSegment);

  // Write SRT file
  const srtPath = join(outputDir, `${videoId}.srt`);
  const srtContent = buildSRT(segments);
  writeFileSync(srtPath, srtContent, "utf-8");

  // Write WEBVTT file
  const vttPath = join(outputDir, `${videoId}.vtt`);
  const vttContent = buildVTT(segments);
  writeFileSync(vttPath, vttContent, "utf-8");

  return {
    srtPath,
    vttPath,
    segments,
  };
}

/**
 * Build caption segments from word-level timing data
 * Groups words into readable segments (max N chars per segment)
 */
function buildCaptionSegments(
  wordTimings: VoiceoverData["wordTimings"],
  maxCharsPerSegment: number
): CaptionSegment[] {
  const segments: CaptionSegment[] = [];
  let currentSegment = "";
  let segmentStart = 0;
  let segmentIndex = 1;

  for (let i = 0; i < wordTimings.length; i++) {
    const { word, start, end } = wordTimings[i];

    // If adding this word would exceed the max chars, start a new segment
    if (currentSegment && (currentSegment + " " + word).length > maxCharsPerSegment) {
      segments.push({
        index: segmentIndex,
        start: segmentStart,
        end: wordTimings[i - 1]?.end ?? end,
        text: currentSegment.trim(),
      });
      segmentIndex++;
      currentSegment = word;
      segmentStart = start;
    } else {
      if (currentSegment === "") {
        segmentStart = start;
      }
      currentSegment += (currentSegment ? " " : "") + word;
    }
  }

  // Add the last segment
  if (currentSegment) {
    segments.push({
      index: segmentIndex,
      start: segmentStart,
      end: wordTimings[wordTimings.length - 1]?.end ?? segmentStart + 2,
      text: currentSegment.trim(),
    });
  }

  return segments;
}

/**
 * Build SRT subtitle content
 */
function buildSRT(segments: CaptionSegment[]): string {
  return segments
    .map((seg) => {
      const startTime = formatSRTTime(seg.start);
      const endTime = formatSRTTime(seg.end);
      return `${seg.index}\n${startTime} --> ${endTime}\n${seg.text}\n`;
    })
    .join("\n");
}

/**
 * Build WEBVTT subtitle content
 */
function buildVTT(segments: CaptionSegment[]): string {
  const header = "WEBVTT\n\n";
  const body = segments
    .map((seg) => {
      const startTime = formatVTTTime(seg.start);
      const endTime = formatVTTTime(seg.end);
      return `${startTime} --> ${endTime}\n${seg.text}\n`;
    })
    .join("\n");
  return header + body;
}

/**
 * Format time in SRT format: HH:MM:SS,mmm
 */
function formatSRTTime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  const ms = Math.floor((seconds % 1) * 1000);
  return `${pad(h)}:${pad(m)}:${pad(s)},${pad(ms, 3)}`;
}

/**
 * Format time in VTT format: HH:MM:SS.mmm
 */
function formatVTTTime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  const ms = Math.floor((seconds % 1) * 1000);
  return `${pad(h)}:${pad(m)}:${pad(s)}.${pad(ms, 3)}`;
}

function pad(num: number, length = 2): string {
  return String(num).padStart(length, "0");
}