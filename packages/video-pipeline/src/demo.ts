#!/usr/bin/env node

/**
 * Demo script for the VidAutomate video pipeline.
 * 
 * This generates a test video using built-in templates (no API keys required).
 * Run with: bun run src/demo.ts
 */

import { runPipeline } from "./pipeline.js";

async function main() {
  console.log("=".repeat(60));
  console.log("  VidAutomate Video Pipeline — Demo Mode");
  console.log("=".repeat(60));
  console.log("\n  This demo uses built-in templates and does NOT require API keys.");
  console.log("  For full functionality, set these environment variables:");
  console.log("    - OPENAI_API_KEY (script generation)");
  console.log("    - ELEVENLABS_API_KEY (voiceover TTS)");
  console.log("    - REPLICATE_API_TOKEN (image generation)");
  console.log("=".repeat(60));

  // Run demo with multiple niches to show configurability
  const demos = [
    { niche: "tech-facts", topic: "How AI is changing healthcare" },
  ];

  for (const demo of demos) {
    console.log(`\n\n🎬 Generating video for: ${demo.niche} — "${demo.topic}"`);
    console.log("-".repeat(60));

    const result = await runPipeline(demo.niche, demo.topic, {
      burnCaptions: true,
      addBranding: true,
      // No API keys — uses built-in templates
    });

    if (result.video.success) {
      console.log("\n" + "=".repeat(60));
      console.log("  ✅ DEMO COMPLETE");
      console.log("=".repeat(60));
      console.log(`  📁 Video: ${result.video.videoPath}`);
      console.log(`  📄 Script: ${result.video.scriptPath}`);
      console.log(`  📝 Captions: ${result.video.captionPath}`);
      console.log(`  ⏱  Duration: ${result.video.duration}s`);
      console.log(`  📐 Resolution: ${result.video.width}x${result.video.height}`);
      console.log(`  📦 Size: ${(result.video.fileSize / 1024 / 1024).toFixed(2)} MB`);
      console.log(`  🎬 Scenes: ${result.script.scenes.length}`);
      console.log("=".repeat(60));
    } else {
      console.error(`\n❌ Demo failed: ${result.video.error}`);
      process.exit(1);
    }
  }
}

main().catch((error) => {
  console.error("❌ Demo failed:", error);
  process.exit(1);
});