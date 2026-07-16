import { randomUUID } from "node:crypto";
import type { NicheConfig, VideoScript, Scene } from "./types.js";
import { getNiche } from "./config.js";

// ============================================================
// Script Writer - generates short-form video scripts using LLM
// ============================================================

export interface ScriptWriterOptions {
  /** OpenAI API key (or other LLM provider) */
  apiKey: string;
  /** Model to use for generation */
  model?: string;
  /** Temperature for generation (0-1) */
  temperature?: number;
}

/**
 * Default script templates for when API is unavailable
 * These are high-quality templates that serve as fallbacks and
 * demonstrate the expected output format.
 */
const SCRIPT_TEMPLATES: Record<string, Array<{ topic: string; script: Omit<VideoScript, "id"> }>> = {
  "tech-facts": [
    {
      topic: "How AI is changing healthcare",
      script: {
        niche: "tech-facts",
        topic: "How AI is changing healthcare",
        hook: "AI is diagnosing diseases faster than any human doctor",
        scenes: [
          {
            index: 0,
            text: "AI is diagnosing diseases faster than any human doctor.",
            duration: 4,
            visualDescription: "Futuristic AI brain scanning medical data with glowing neural networks",
            visualStyle: "futuristic, digital health",
            transition: "fade",
            overlayText: "AI IN HEALTHCARE",
          },
          {
            index: 1,
            text: "In 2023, an AI system detected breast cancer years before traditional methods could.",
            duration: 5,
            visualDescription: "Split screen showing mammogram scan on one side and AI analysis on the other with highlighted areas",
            visualStyle: "medical tech, clean",
            transition: "fade",
            overlayText: "YEARS EARLIER DETECTION",
          },
          {
            index: 2,
            text: "The algorithm analyzed millions of scans in minutes, finding patterns invisible to the human eye.",
            duration: 5,
            visualDescription: "Abstract visualization of data patterns and neural network connections glowing",
            visualStyle: "abstract, tech",
            transition: "slide",
          },
          {
            index: 3,
            text: "And it's not just cancer — AI is predicting heart attacks, spotting rare diseases, and personalizing treatments.",
            duration: 6,
            visualDescription: "Digital heart with data streams flowing around it, medical icons floating",
            visualStyle: "medical, digital art",
            transition: "slide",
            overlayText: "HEART ATTACK PREDICTION",
          },
          {
            index: 4,
            text: "The future of medicine isn't just human — it's human and AI working together.",
            duration: 5,
            visualDescription: "Human hand and robotic hand reaching toward each other with glowing connection",
            visualStyle: "inspiring, futuristic",
            transition: "fade",
          },
        ],
        cta: "Follow for more mind-blowing tech facts",
        hashtags: ["#AI #Healthcare #Tech #FutureOfMedicine #ArtificialIntelligence"],
        estimatedDuration: 30,
        affiliateEmbedded: false,
      },
    },
    {
      topic: "Quantum computers explained simply",
      script: {
        niche: "tech-facts",
        topic: "Quantum computers explained simply",
        hook: "Quantum computers are about to break the internet",
        scenes: [
          {
            index: 0,
            text: "Quantum computers are about to break the internet — literally.",
            duration: 4,
            visualDescription: "A glowing quantum computer processor with swirling light particles",
            visualStyle: "futuristic, dark mode",
            transition: "fade",
            overlayText: "QUANTUM BREAKTHROUGH",
          },
          {
            index: 1,
            text: "While normal computers use bits — ones and zeros — quantum computers use qubits.",
            duration: 5,
            visualDescription: "Classic 0 and 1 symbols on one side, glowing qubit sphere on the other",
            visualStyle: "educational, clean",
            transition: "fade",
            overlayText: "BITS vs QUBITS",
          },
          {
            index: 2,
            text: "A qubit can be both 1 AND 0 at the same time. This is called superposition.",
            duration: 5,
            visualDescription: "Animated sphere showing both 0 and 1 simultaneously with quantum particles",
            visualStyle: "abstract, colorful",
            transition: "slide",
          },
          {
            index: 3,
            text: "This means a quantum computer with just 300 qubits could process more possibilities than there are atoms in the universe.",
            duration: 7,
            visualDescription: "Expanding universe of particles representing computing power, mind-bending scale",
            visualStyle: "cosmic, epic",
            transition: "zoom",
            overlayText: "300 QUBITS > UNIVERSE",
          },
          {
            index: 4,
            text: "The catch? They need to be cooled to near absolute zero to work.",
            duration: 5,
            visualDescription: "A quantum computer in a massive cooling chamber with frost and blue light",
            visualStyle: "sci-fi, cold aesthetic",
            transition: "fade",
          },
        ],
        cta: "Follow for more tech breakthroughs",
        hashtags: ["#QuantumComputing #Tech #Future #Science #Innovation"],
        estimatedDuration: 30,
        affiliateEmbedded: false,
      },
    },
  ],
};

/**
 * Generate a script for a short-form video using an LLM.
 * Falls back to templates if the API is unavailable.
 */
export async function generateScript(
  nicheId: string,
  topic: string,
  options: ScriptWriterOptions
): Promise<VideoScript> {
  const niche = getNiche(nicheId);
  const id = randomUUID();

  try {
    // Try to use the LLM API
    const script = await generateWithLLM(niche, topic, options);
    return { id, ...script };
  } catch (error) {
    // Fallback to templates
    console.warn(`[ScriptWriter] LLM API unavailable, using template fallback. Error: ${error}`);
    return generateFromTemplate(nicheId, topic, id);
  }
}

/**
 * Generate a script using OpenAI-compatible API
 */
async function generateWithLLM(
  niche: NicheConfig,
  topic: string,
  options: ScriptWriterOptions
): Promise<Omit<VideoScript, "id">> {
  const { apiKey, model = "gpt-4o-mini", temperature = 0.7 } = options;

  const systemPrompt = `You are a viral short-form video script writer. Your scripts are optimized for TikTok, YouTube Shorts, and Instagram Reels.

NICHE: ${niche.name}
TONE: ${niche.tone}
TARGET AUDIENCE: ${niche.targetAudience}
HOOK STYLES: ${niche.hookStyles.join(", ")}
TARGET DURATION: ${niche.targetDuration} seconds
VISUAL STYLE: ${niche.visualStyle.join(", ")}

RULES:
1. Write a script that is EXACTLY ${niche.targetDuration} seconds total
2. Start with a powerful hook (first 3-5 seconds)
3. Divide into 3-6 scenes with visual descriptions
4. Each scene should have: spoken text, duration in seconds, visual description, and optional overlay text
5. End with a clear call to action
6. Include 3-5 relevant hashtags
7. The hook should be bold, surprising, or controversial
8. Keep language simple and conversational
9. Each scene must be 3-8 seconds long
10. Return ONLY valid JSON, no markdown formatting

Output format:
{
  "niche": "${niche.id}",
  "topic": "<topic>",
  "hook": "<hook text>",
  "scenes": [
    {
      "index": 0,
      "text": "<spoken text>",
      "duration": <seconds>,
      "visualDescription": "<detailed visual description for image generation>",
      "visualStyle": "<style keywords>",
      "transition": "fade|cut|slide|zoom",
      "overlayText": "<optional text overlay>"
    }
  ],
  "cta": "<call to action>",
  "hashtags": ["#tag1", "#tag2"],
  "estimatedDuration": <total seconds>,
  "affiliateEmbedded": false
}`;

  const userPrompt = `Write a viral short-form video script about: "${topic}"`;

  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        temperature,
        max_tokens: 2000,
      }),
    });

    if (!response.ok) {
      const errorBody = await response.text();
      throw new Error(`OpenAI API error (${response.status}): ${errorBody}`);
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content;

    if (!content) {
      throw new Error("Empty response from LLM");
    }

    // Parse JSON from the response (handle potential markdown wrapping)
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    const jsonStr = jsonMatch ? jsonMatch[0] : content;
    const script = JSON.parse(jsonStr);

    // Validate basic structure
    if (!script.scenes || !Array.isArray(script.scenes) || script.scenes.length === 0) {
      throw new Error("Invalid script structure from LLM");
    }

    return {
      niche: niche.id,
      topic,
      hook: script.hook || "",
      scenes: script.scenes.map((s: any, i: number) => ({
        index: i,
        text: s.text || "",
        duration: Math.min(Math.max(s.duration || 3, 2), 10), // Clamp 2-10s
        visualDescription: s.visualDescription || `Scene ${i + 1}`,
        visualStyle: s.visualStyle || niche.visualStyle[0],
        transition: (s.transition as any) || "fade",
        overlayText: s.overlayText,
      })),
      cta: script.cta || `Follow for more ${niche.name.toLowerCase()}`,
      hashtags: script.hashtags || ["#viral", niche.id],
      estimatedDuration: script.estimatedDuration || niche.targetDuration,
      affiliateEmbedded: script.affiliateEmbedded || false,
      affiliateText: script.affiliateText,
    };
  } catch (error) {
    console.warn(`[ScriptWriter] LLM call failed: ${error}`);
    throw error; // Let caller handle fallback
  }
}

/**
 * Generate a script from built-in templates (fallback)
 */
function generateFromTemplate(nicheId: string, topic: string, id: string): VideoScript {
  const templates = SCRIPT_TEMPLATES[nicheId];
  if (templates && templates.length > 0) {
    // Pick a template that somewhat matches the topic, or the first one
    const template = templates[0];
    return {
      id,
      ...template.script,
    };
  }

  // Generic fallback script for any niche
  const niche = getNiche(nicheId);
  return {
    id,
    niche: nicheId,
    topic,
    hook: `Here's something amazing about ${topic}`,
    scenes: [
      {
        index: 0,
        text: `Here's something amazing about ${topic} that you need to know.`,
        duration: 4,
        visualDescription: `An engaging visual about ${topic}`,
        transition: "fade",
        overlayText: topic.toUpperCase(),
      },
      {
        index: 1,
        text: `This is going to change how you think about ${niche.name.toLowerCase()}.`,
        duration: 5,
        visualDescription: `Abstract representation of ${topic}`,
        transition: "fade",
      },
      {
        index: 2,
        text: `The science behind this is absolutely fascinating.`,
        duration: 5,
        visualDescription: `Educational visualization about ${topic}`,
        transition: "slide",
      },
      {
        index: 3,
        text: `And the best part? You can start applying this knowledge today.`,
        duration: 5,
        visualDescription: `Motivational scene related to ${topic}`,
        transition: "fade",
      },
    ],
    cta: `Follow for more ${niche.name.toLowerCase()}`,
    hashtags: [`#${nicheId}`, "#viral", "#fyp"],
    estimatedDuration: 20,
    affiliateEmbedded: false,
  };
}

/**
 * Update a script to naturally embed an affiliate mention
 */
export function embedAffiliate(script: VideoScript, affiliateText: string): VideoScript {
  // Add affiliate mention to the last scene's text
  const lastScene = script.scenes[script.scenes.length - 1];
  lastScene.text += ` By the way, ${affiliateText}`;
  lastScene.duration += 3;

  return {
    ...script,
    affiliateEmbedded: true,
    affiliateText,
    estimatedDuration: script.estimatedDuration + 3,
  };
}