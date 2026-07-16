import { writeFileSync } from "node:fs";
import { join } from "node:path";
import type { VoiceoverData, WordTiming, VideoScript } from "./types.js";

// ============================================================
// Voiceover Generator - converts script to speech using TTS APIs
// ============================================================

export interface VoiceoverOptions {
  /** ElevenLabs API key */
  apiKey: string;
  /** Voice ID to use (default: "21m00Tcm4TlvDq8ikWAM" - Rachel) */
  voiceId?: string;
  /** Model to use */
  model?: string;
  /** Stability (0-1) */
  stability?: number;
  /** Similarity boost (0-1) */
  similarityBoost?: number;
}

/**
 * Default ElevenLabs voice IDs
 */
export const VOICES = {
  rachel: "21m00Tcm4TlvDq8ikWAM",
  clyde: "2EiwWnXFnvU5JabPnv8n",
  daniel: "ONwK4e9ZLuTAK3WWVPkQ",
  bella: "EXAVITQu4vrQxn6xNL1C",
  antoni: "ErXwobaYiN019PkySvjV",
  sam: "SOYHLrjBrKknQ9HnHj6Q",
} as const;

/**
 * Generate voiceover audio from a script
 */
export async function generateVoiceover(
  script: VideoScript,
  options: VoiceoverOptions,
  outputDir: string
): Promise<VoiceoverData> {
  const {
    apiKey,
    voiceId = VOICES.rachel,
    model = "eleven_turbo_v2",
    stability = 0.5,
    similarityBoost = 0.75,
  } = options;

  // Combine all scene text into one paragraph
  const fullText = script.scenes.map((s) => s.text).join(" ");

  try {
    return await generateWithElevenLabs(fullText, apiKey, voiceId, model, stability, similarityBoost, outputDir, script.id);
  } catch (error) {
    console.warn(`[Voiceover] ElevenLabs API failed, using fallback. Error: ${error}`);
    return generateFallbackVoiceover(fullText, outputDir, script.id);
  }
}

/**
 * Generate voiceover using ElevenLabs TTS API
 */
async function generateWithElevenLabs(
  text: string,
  apiKey: string,
  voiceId: string,
  model: string,
  stability: number,
  similarityBoost: number,
  outputDir: string,
  videoId: string
): Promise<VoiceoverData> {
  const audioPath = join(outputDir, `${videoId}-audio.mp3`);

  const response = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "xi-api-key": apiKey,
      },
      body: JSON.stringify({
        text,
        model_id: model,
        voice_settings: {
          stability,
          similarity_boost: similarityBoost,
        },
      }),
    }
  );

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`ElevenLabs API error (${response.status}): ${errorBody}`);
  }

  // Save audio file
  const audioBuffer = Buffer.from(await response.arrayBuffer());
  writeFileSync(audioPath, audioBuffer);

  // Estimate duration (rough: ~150 words per minute for English speech)
  const wordCount = text.split(/\s+/).length;
  const estimatedDuration = Math.ceil((wordCount / 150) * 60);

  // Generate simple word timings (estimated since ElevenLabs doesn't return word-level timestamps in basic mode)
  const wordTimings = generateEstimatedWordTimings(text, estimatedDuration);

  return {
    audioPath,
    duration: estimatedDuration,
    voiceId,
    wordTimings,
  };
}

/**
 * Generate estimated word timings when API doesn't provide them
 */
function generateEstimatedWordTimings(text: string, totalDuration: number): WordTiming[] {
  const words = text.split(/\s+/);
  const avgWordDuration = totalDuration / words.length;

  return words.map((word, i) => ({
    word,
    start: Math.round(i * avgWordDuration * 1000) / 1000,
    end: Math.round((i + 1) * avgWordDuration * 1000) / 1000,
  }));
}

/**
 * Fallback voiceover generation using system's built-in TTS
 * This creates a silent audio file with the correct duration
 * for testing without API keys
 */
async function generateFallbackVoiceover(
  text: string,
  outputDir: string,
  videoId: string
): Promise<VoiceoverData> {
  const audioPath = join(outputDir, `${videoId}-audio.mp3`);

  // Use ffmpeg to generate a silent audio file with the estimated duration
  const wordCount = text.split(/\s+/).length;
  const estimatedDuration = Math.ceil((wordCount / 150) * 60);

  const { execSync } = await import("node:child_process");

  try {
    // Generate a tone-based audio file as placeholder
    execSync(
      `ffmpeg -y -f lavfi -i "anullsrc=r=44100:cl=mono" -t ${estimatedDuration} -c:a libmp3lame -b:a 128k "${audioPath}" 2>/dev/null`,
      { stdio: "ignore" }
    );
  } catch {
    console.warn("[Voiceover] FFmpeg audio generation failed, using minimal duration");
  }

  const wordTimings = generateEstimatedWordTimings(text, estimatedDuration);

  return {
    audioPath,
    duration: estimatedDuration,
    voiceId: "fallback",
    wordTimings,
  };
}