#!/usr/bin/env node

import { runPipeline, type PipelineOptions } from "./pipeline.js";
import { getNicheList } from "./config.js";

// ============================================================
// VidAutomate Video Pipeline - Main Entry Point
// ============================================================

export { runPipeline } from "./pipeline.js";
export { generateScript, embedAffiliate } from "./script-writer.js";
export { generateVoiceover, VOICES } from "./voiceover.js";
export { generateVisuals } from "./visuals.js";
export { generateCaptions } from "./captions.js";
export { assembleVideo } from "./assembler.js";
export { NICHE_REGISTRY, getNiche, getNicheList, DEFAULT_PIPELINE_CONFIG } from "./config.js";
export type * from "./types.js";

// ============================================================
// CLI entry point
// ============================================================
async function main() {
  const args = process.argv.slice(2);
  const help = args.includes("--help") || args.includes("-h");

  if (help) {
    console.log(`
VidAutomate Video Pipeline — AI-powered short-form video generation

USAGE:
  bun run src/index.ts [options]

OPTIONS:
  --topic, -t <topic>       Video topic (required)
  --niche, -n <niche>       Content niche (default: "tech-facts")
  --affiliate, -a <text>    Affiliate text to embed
  --no-captions             Don't burn captions into video
  --no-branding             Don't add branding watermark
  --minimal                 Minimal mode (no API calls)
  --help, -h                Show this help

AVAILABLE NICHES:
  ${getNicheList().join(", ")}

EXAMPLES:
  bun run src/index.ts --topic "Quantum computing" --niche tech-facts
  bun run src/index.ts --topic "Save money fast" --niche money-tips --affiliate "check out this budgeting app"
  bun run src/index.ts --topic "Home organization" --niche life-hacks --minimal
`);
    process.exit(0);
  }

  const topicIndex = args.indexOf("--topic") !== -1 ? args.indexOf("--topic") : args.indexOf("-t");
  const nicheIndex = args.indexOf("--niche") !== -1 ? args.indexOf("--niche") : args.indexOf("-n");
  const affiliateIndex = args.indexOf("--affiliate") !== -1 ? args.indexOf("--affiliate") : args.indexOf("-a");

  const topic = topicIndex !== -1 ? args[topicIndex + 1] : undefined;
  const niche = nicheIndex !== -1 ? args[nicheIndex + 1] : "tech-facts";
  const affiliateText = affiliateIndex !== -1 ? args[affiliateIndex + 1] : undefined;
  const noCaptions = args.includes("--no-captions");
  const noBranding = args.includes("--no-branding");
  const minimal = args.includes("--minimal");

  if (!topic) {
    console.error("❌ Error: --topic is required. Use --help for usage.");
    process.exit(1);
  }

  const options: PipelineOptions = {
    openaiApiKey: process.env.OPENAI_API_KEY,
    elevenlabsApiKey: process.env.ELEVENLABS_API_KEY,
    replicateApiToken: process.env.REPLICATE_API_TOKEN,
    burnCaptions: !noCaptions,
    addBranding: !noBranding,
    affiliateText,
    minimal,
  };

  const result = await runPipeline(niche, topic, options);

  if (result.video.success) {
    console.log(`\n📤 Output: ${result.video.videoPath}`);
    process.exit(0);
  } else {
    process.exit(1);
  }
}

// Run if executed directly
main().catch((error) => {
  console.error("❌ Pipeline failed:", error);
  process.exit(1);
});