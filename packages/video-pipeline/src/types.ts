import { z } from "zod";

// ============================================================
// Content Niches
// ============================================================
export interface NicheConfig {
  id: string;
  name: string;
  description: string;
  /** Tone of voice for scripts */
  tone: "educational" | "entertaining" | "inspiring" | "controversial" | "humorous";
  /** Target audience description */
  targetAudience: string;
  /** Typical hook styles */
  hookStyles: string[];
  /** Typical call-to-action phrases */
  ctas: string[];
  /** Visual style keywords for image generation */
  visualStyle: string[];
  /** Average video length in seconds (15-60) */
  targetDuration: number;
  /** Affiliate/product keywords to embed naturally */
  affiliateKeywords: string[];
}

// ============================================================
// Pipeline Input/Output Types
// ============================================================
export interface VideoScript {
  /** Unique identifier for this video */
  id: string;
  /** Niche this script belongs to */
  niche: string;
  /** The topic of the video */
  topic: string;
  /** Hook text (first 3-5 seconds) */
  hook: string;
  /** Full script body with timing annotations */
  scenes: Scene[];
  /** Call to action text */
  cta: string;
  /** Suggested hashtags */
  hashtags: string[];
  /** Total estimated duration in seconds */
  estimatedDuration: number;
  /** Whether to embed affiliate content */
  affiliateEmbedded: boolean;
  /** Affiliate link/mention if applicable */
  affiliateText?: string;
}

export interface Scene {
  /** Scene number */
  index: number;
  /** Spoken text in this scene */
  text: string;
  /** Duration in seconds */
  duration: number;
  /** Visual description for image generation */
  visualDescription: string;
  /** Visual style hint */
  visualStyle?: string;
  /** Transition type between scenes */
  transition?: "fade" | "cut" | "slide" | "zoom";
  /** Overlay text to display */
  overlayText?: string;
}

export interface VoiceoverData {
  /** Path to the generated audio file */
  audioPath: string;
  /** Duration of the audio in seconds */
  duration: number;
  /** Text-to-speech voice used */
  voiceId: string;
  /** Word-level timing data for captions */
  wordTimings: WordTiming[];
}

export interface WordTiming {
  word: string;
  start: number;
  end: number;
}

export interface VisualAsset {
  /** Path to the image file */
  imagePath: string;
  /** Scene this asset belongs to */
  sceneIndex: number;
  /** Duration to display this image in seconds */
  duration: number;
  /** Description of what's in the image */
  description: string;
}

export interface CaptionTrack {
  /** Path to the SRT subtitle file */
  srtPath: string;
  /** Path to the WEBVTT file */
  vttPath: string;
  /** Individual caption segments */
  segments: CaptionSegment[];
}

export interface CaptionSegment {
  index: number;
  start: number;
  end: number;
  text: string;
}

export interface VideoOutput {
  /** Path to the final rendered video */
  videoPath: string;
  /** Path to the caption file */
  captionPath: string;
  /** Path to the script JSON */
  scriptPath: string;
  /** Video dimensions */
  width: number;
  height: number;
  /** Duration in seconds */
  duration: number;
  /** File size in bytes */
  fileSize: number;
  /** Whether the video was generated successfully */
  success: boolean;
  /** Error message if failed */
  error?: string;
}

export interface PipelineConfig {
  /** Output directory */
  outputDir: string;
  /** Assets directory for temporary files */
  assetsDir: string;
  /** Video resolution (width x height) */
  resolution: { width: number; height: number };
  /** Frames per second */
  fps: number;
  /** Default transition duration in seconds */
  transitionDuration: number;
  /** Brand watermark settings */
  branding?: {
    text: string;
    fontFamily?: string;
    fontSize?: number;
    position?: "top-left" | "top-right" | "bottom-left" | "bottom-right";
  };
  /** Caption style */
  captionStyle: {
    fontSize: number;
    fontFamily: string;
    fontColor: string;
    backgroundColor: string;
    position: "top" | "middle" | "bottom";
  };
}

// ============================================================
// Zod Schemas for Validation
// ============================================================
export const SceneSchema = z.object({
  index: z.number(),
  text: z.string().min(1),
  duration: z.number().min(1).max(60),
  visualDescription: z.string().min(1),
  visualStyle: z.string().optional(),
  transition: z.enum(["fade", "cut", "slide", "zoom"]).optional(),
  overlayText: z.string().optional(),
});

export const VideoScriptSchema = z.object({
  id: z.string(),
  niche: z.string(),
  topic: z.string(),
  hook: z.string(),
  scenes: z.array(SceneSchema).min(1).max(20),
  cta: z.string(),
  hashtags: z.array(z.string()),
  estimatedDuration: z.number(),
  affiliateEmbedded: z.boolean(),
  affiliateText: z.string().optional(),
});

export const PipelineConfigSchema = z.object({
  outputDir: z.string().default("./output"),
  assetsDir: z.string().default("./assets"),
  resolution: z.object({
    width: z.number().default(1080),
    height: z.number().default(1920),
  }),
  fps: z.number().default(30),
  transitionDuration: z.number().default(0.5),
  branding: z.object({
    text: z.string().default("VidAutomate"),
    fontFamily: z.string().default("Arial"),
    fontSize: z.number().default(24),
    position: z.enum(["top-left", "top-right", "bottom-left", "bottom-right"]).default("bottom-right"),
  }).optional(),
  captionStyle: z.object({
    fontSize: z.number().default(48),
    fontFamily: z.string().default("Arial"),
    fontColor: z.string().default("white"),
    backgroundColor: z.string().default("black@0.5"),
    position: z.enum(["top", "middle", "bottom"]).default("bottom"),
  }),
});