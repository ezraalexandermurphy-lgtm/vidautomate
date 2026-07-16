import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { execSync } from "node:child_process";
import type { VideoScript, VisualAsset, Scene } from "./types.js";

// ============================================================
// Visual Asset Generator - creates images for video scenes
// ============================================================

export interface VisualsOptions {
  /** Replicate API token for image generation */
  replicateApiToken?: string;
  /** OpenAI API key for DALL-E generation */
  openaiApiKey?: string;
  /** Whether to generate minimal placeholder visuals */
  minimal?: boolean;
}

/**
 * Generate visual assets for each scene in the script
 */
export async function generateVisuals(
  script: VideoScript,
  options: VisualsOptions,
  assetsDir: string
): Promise<VisualAsset[]> {
  const assets: VisualAsset[] = [];

  for (const scene of script.scenes) {
    const asset = await generateSceneVisual(scene, options, assetsDir, script.id);
    assets.push(asset);
  }

  return assets;
}

/**
 * Generate a visual for a single scene
 */
async function generateSceneVisual(
  scene: Scene,
  options: VisualsOptions,
  assetsDir: string,
  videoId: string
): Promise<VisualAsset> {
  const imagePath = join(assetsDir, `${videoId}-scene-${scene.index}.png`);

  // Try AI image generation first
  if (options.openaiApiKey && !options.minimal) {
    try {
      return await generateWithDalle(scene, options.openaiApiKey, imagePath);
    } catch (error) {
      console.warn(`[Visuals] DALL-E failed for scene ${scene.index}, using fallback. ${error}`);
    }
  }

  if (options.replicateApiToken && !options.minimal) {
    try {
      return await generateWithReplicate(scene, options.replicateApiToken, imagePath);
    } catch (error) {
      console.warn(`[Visuals] Replicate failed for scene ${scene.index}, using fallback. ${error}`);
    }
  }

  // Fallback: generate a gradient/placeholder image using FFmpeg
  return generateFallbackVisual(scene, imagePath);
}

/**
 * Generate image using DALL-E 3
 */
async function generateWithDalle(
  scene: Scene,
  apiKey: string,
  imagePath: string
): Promise<VisualAsset> {
  const prompt = `Create a vertical (9:16) image for a social media video. ${scene.visualDescription}. Style: ${scene.visualStyle || "modern, clean"}. Professional, high quality, suitable for social media content.`;

  const response = await fetch("https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: "dall-e-3",
      prompt,
      n: 1,
      size: "1024x1792", // Vertical format
      quality: "standard",
    }),
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`DALL-E API error (${response.status}): ${errorBody}`);
  }

  const data = await response.json();
  const imageUrl = data.data?.[0]?.url;

  if (!imageUrl) {
    throw new Error("No image URL returned from DALL-E");
  }

  // Download the image
  const imgResponse = await fetch(imageUrl);
  const imgBuffer = Buffer.from(await imgResponse.arrayBuffer());
  writeFileSync(imagePath, imgBuffer);

  return {
    imagePath,
    sceneIndex: scene.index,
    duration: scene.duration,
    description: scene.visualDescription,
  };
}

/**
 * Generate image using Replicate (Stable Diffusion)
 */
async function generateWithReplicate(
  scene: Scene,
  apiToken: string,
  imagePath: string
): Promise<VisualAsset> {
  const prompt = `Vertical 9:16 image. ${scene.visualDescription}. Style: ${scene.visualStyle || "modern, clean"}`;

  // Start the prediction
  const response = await fetch("https://api.replicate.com/v1/predictions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiToken}`,
    },
    body: JSON.stringify({
      version: "stability-ai/sdxl:39ed52f2a78e934b3ba6e2a89f5b1c712de7dfea535525255b1aa35c5565e08b",
      input: {
        prompt,
        width: 768,
        height: 1344,
        num_outputs: 1,
      },
    }),
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`Replicate API error (${response.status}): ${errorBody}`);
  }

  const prediction = await response.json();

  // Poll for completion
  let result = prediction;
  while (result.status !== "succeeded" && result.status !== "failed") {
    await new Promise((r) => setTimeout(r, 2000));
    const pollResponse = await fetch(
      `https://api.replicate.com/v1/predictions/${result.id}`,
      {
        headers: { Authorization: `Bearer ${apiToken}` },
      }
    );
    result = await pollResponse.json();
  }

  if (result.status === "failed") {
    throw new Error(`Replicate prediction failed: ${result.error}`);
  }

  const imageUrl = result.output?.[0];
  if (!imageUrl) {
    throw new Error("No image URL in Replicate output");
  }

  // Download the image
  const imgResponse = await fetch(imageUrl);
  const imgBuffer = Buffer.from(await imgResponse.arrayBuffer());
  writeFileSync(imagePath, imgBuffer);

  return {
    imagePath,
    sceneIndex: scene.index,
    duration: scene.duration,
    description: scene.visualDescription,
  };
}

/**
 * Generate a fallback gradient/pattern image using FFmpeg
 */
function generateFallbackVisual(scene: Scene, imagePath: string): VisualAsset {
  // Ensure output directory exists
  const dir = imagePath.substring(0, imagePath.lastIndexOf("/"));
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }

  // Generate a gradient background using FFmpeg
  // Create a 1080x1920 vertical image with a gradient
  const hue = (scene.index * 60) % 360; // Different color for each scene
  try {
    execSync(
      `ffmpeg -y -f lavfi -i "color=c=#${hue.toString(16).padStart(2, "0")}2233:s=1080x1920:d=1" -frames:v 1 "${imagePath}" 2>/dev/null`,
      { stdio: "ignore" }
    );
  } catch {
    // If FFmpeg fails, create a minimal PNG
    writeFileSync(imagePath, Buffer.alloc(0));
  }

  return {
    imagePath,
    sceneIndex: scene.index,
    duration: scene.duration,
    description: scene.visualDescription,
  };
}