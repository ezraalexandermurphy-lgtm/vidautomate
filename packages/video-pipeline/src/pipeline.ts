import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { VideoScript, VisualAsset, VoiceoverData, CaptionTrack, VideoOutput, PipelineConfig } from "./types.js";
import { DEFAULT_PIPELINE_CONFIG, getNiche, getNicheList } from "./config.js";
import { generateScript, embedAffiliate } from "./script-writer.js";
import { generateVoiceover } from "./voiceover.js";
import { generateVisuals } from "./visuals.js";
import { generateCaptions } from "./captions.js";
import { assembleVideo } from "./assembler.js";

// ============================================================
// Pipeline Orchestrator - coordinates the full video generation
// ============================================================

export interface PipelineOptions {
  /** OpenAI API key for script generation */
  openaiApiKey?: string;
  /** ElevenLabs API key for voiceover */
  elevenlabsApiKey?: string;
  /** Replicate API token for image generation */
  replicateApiToken?: string;
  /** Pipeline configuration overrides */
  config?: Partial<PipelineConfig>;
  /** Whether to burn captions into the video */
  burnCaptions?: boolean;
  /** Whether to add branding */
  addBranding?: boolean;
  /** Affiliate text to embed (optional) */
  affiliateText?: string;
  /** Whether to use minimal mode (no API calls) */
  minimal?: boolean;
}

export interface PipelineResult {
  video: VideoOutput;
  script: VideoScript;
  voiceover: VoiceoverData;
  visuals: VisualAsset[];
  captions: CaptionTrack;
}

/**
 * Run the full video generation pipeline
 */
export async function runPipeline(
  nicheId: string,
  topic: string,
  options: PipelineOptions = {}
): Promise<PipelineResult> {
  const config = { ...DEFAULT_PIPELINE_CONFIG, ...options.config };

  // Resolve paths
  const outputDir = resolve(config.outputDir);
  const assetsDir = resolve(config.assetsDir);

  // Ensure directories exist
  for (const dir of [outputDir, assetsDir]) {
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }
  }

  console.log(`\n🎬 VidAutomate Pipeline`);
  console.log(`   Niche: ${nicheId}`);
  console.log(`   Topic: ${topic}`);
  console.log(`   Output: ${outputDir}\n`);

  // ============================================================
  // Step 1: Generate Script
  // ============================================================
  console.log(`📝 Step 1/5: Generating script...`);
  let script = await generateScript(nicheId, topic, {
    apiKey: options.openaiApiKey || "no-key",
    model: "gpt-4o-mini",
  });

  // Embed affiliate text if provided
  if (options.affiliateText) {
    script = embedAffiliate(script, options.affiliateText);
    console.log(`   🔗 Affiliate embedded: ${options.affiliateText}`);
  }

  console.log(`   ✅ Script generated: ${script.scenes.length} scenes, ~${script.estimatedDuration}s`);
  console.log(`   Hook: "${script.hook}"`);

  // Save script to JSON
  const scriptPath = join(outputDir, `${script.id}.json`);
  writeFileSync(scriptPath, JSON.stringify(script, null, 2), "utf-8");

  // ============================================================
  // Step 2: Generate Voiceover
  // ============================================================
  console.log(`\n🔊 Step 2/5: Generating voiceover...`);
  const voiceover = await generateVoiceover(
    script,
    {
      apiKey: options.elevenlabsApiKey || "no-key",
    },
    assetsDir
  );
  console.log(`   ✅ Voiceover generated: ${voiceover.duration}s, ${voiceover.audioPath}`);

  // ============================================================
  // Step 3: Generate Visuals
  // ============================================================
  console.log(`\n🎨 Step 3/5: Generating visual assets...`);
  const visuals = await generateVisuals(script, {
    openaiApiKey: options.openaiApiKey,
    replicateApiToken: options.replicateApiToken,
    minimal: options.minimal,
  }, assetsDir);
  console.log(`   ✅ ${visuals.length} visuals generated`);

  // ============================================================
  // Step 4: Generate Captions
  // ============================================================
  console.log(`\n📄 Step 4/5: Generating captions...`);
  const captions = generateCaptions(script, voiceover, outputDir, script.id);
  console.log(`   ✅ ${captions.segments.length} caption segments generated`);

  // ============================================================
  // Step 5: Assemble Video
  // ============================================================
  console.log(`\n🎥 Step 5/5: Assembling video...`);
  const video = await assembleVideo(script, visuals, voiceover, captions, outputDir, {
    config,
    burnCaptions: options.burnCaptions ?? true,
    addBranding: options.addBranding ?? true,
  });

  if (video.success) {
    console.log(`\n✅ Video generated successfully!`);
    console.log(`   📁 ${video.videoPath}`);
    console.log(`   ⏱  ${video.duration}s`);
    console.log(`   📐 ${video.width}x${video.height}`);
    console.log(`   📦 ${(video.fileSize / 1024 / 1024).toFixed(2)} MB`);
  } else {
    console.log(`\n❌ Video generation failed: ${video.error}`);
  }

  return {
    video,
    script,
    voiceover,
    visuals,
    captions,
  };
}