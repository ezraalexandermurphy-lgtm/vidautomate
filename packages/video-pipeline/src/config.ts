import type { NicheConfig, PipelineConfig } from "./types.js";

// ============================================================
// Built-in Content Niches
// ============================================================
export const NICHE_REGISTRY: Record<string, NicheConfig> = {
  "tech-facts": {
    id: "tech-facts",
    name: "Tech Facts",
    description: "Bite-sized tech facts, AI news, and future tech insights",
    tone: "educational",
    targetAudience: "Tech enthusiasts, ages 18-35",
    hookStyles: [
      "Did you know that...",
      "This AI breakthrough changes everything...",
      "Most people don't know this about...",
      "The future of [topic] is here...",
    ],
    ctas: [
      "Follow for more tech insights",
      "Share this with a tech friend",
      "Comment your favorite tech fact",
      "Subscribe for daily tech",
    ],
    visualStyle: ["futuristic", "dark mode", "tech-themed", "digital art", "neon accents"],
    targetDuration: 30,
    affiliateKeywords: ["AI tools", "coding courses", "tech gadgets", "software"],
  },

  "fitness-tips": {
    id: "fitness-tips",
    name: "Fitness Tips",
    description: "Quick workout tips, nutrition advice, and fitness motivation",
    tone: "inspiring",
    targetAudience: "Fitness enthusiasts, ages 18-45",
    hookStyles: [
      "Stop doing this if you want results...",
      "The #1 mistake people make when...",
      "This exercise changed my body...",
      "Want to [goal]? Do this instead...",
    ],
    ctas: [
      "Save this for your next workout",
      "Tag a friend who needs to see this",
      "Follow for more fitness tips",
      "Try this today and thank me later",
    ],
    visualStyle: ["energetic", "bright", "gym aesthetic", "before/after", "motivational"],
    targetDuration: 25,
    affiliateKeywords: ["workout gear", "supplements", "fitness app", "gym equipment"],
  },

  "psychology-facts": {
    id: "psychology-facts",
    name: "Psychology Facts",
    description: "Fascinating psychology facts and human behavior insights",
    tone: "educational",
    targetAudience: "Curious minds, self-improvement seekers, ages 18-40",
    hookStyles: [
      "Your brain is wired to...",
      "Psychologists discovered that...",
      "This behavior reveals more than you think...",
      "The way you [action] says a lot about...",
    ],
    ctas: [
      "Follow for more mind-blowing facts",
      "Share this if it changed your perspective",
      "Comment your thoughts below",
      "Save this for later",
    ],
    visualStyle: ["calm", "minimalist", "mindful", "neutral tones", "brain imagery"],
    targetDuration: 30,
    affiliateKeywords: ["self-help books", "meditation app", "therapy resources", "productivity tools"],
  },

  "money-tips": {
    id: "money-tips",
    name: "Money Tips",
    description: "Personal finance tips, investing basics, and wealth-building strategies",
    tone: "educational",
    targetAudience: "Young professionals, ages 20-40",
    hookStyles: [
      "Here's how I saved $X in Y months...",
      "Most people waste money on...",
      "The investing strategy that works...",
      "Stop making this financial mistake...",
    ],
    ctas: [
      "Follow for financial freedom",
      "Save this money tip",
      "Share with someone who needs this",
      "Start implementing this today",
    ],
    visualStyle: ["clean", "professional", "green accents", "charts", "minimalist"],
    targetDuration: 35,
    affiliateKeywords: ["investing app", "budgeting tool", "credit card", "financial course"],
  },

  "life-hacks": {
    id: "life-hacks",
    name: "Life Hacks",
    description: "Clever life hacks, productivity tips, and everyday shortcuts",
    tone: "entertaining",
    targetAudience: "General audience, ages 16-50",
    hookStyles: [
      "This hack will save you hours...",
      "I can't believe I didn't know this...",
      "The most useful hack you'll see today...",
      "Try this hack right now...",
    ],
    ctas: [
      "Follow for daily hacks",
      "Tag someone who needs this",
      "Save this for later",
      "Try it and let me know",
    ],
    visualStyle: ["bright", "colorful", "clean", "product-focused", "step-by-step"],
    targetDuration: 20,
    affiliateKeywords: ["kitchen gadgets", "organization tools", "productivity apps", "home essentials"],
  },
};

// ============================================================
// Default Pipeline Configuration
// ============================================================
export const DEFAULT_PIPELINE_CONFIG: PipelineConfig = {
  outputDir: "./output",
  assetsDir: "./assets",
  resolution: { width: 1080, height: 1920 },
  fps: 30,
  transitionDuration: 0.5,
  branding: {
    text: "VidAutomate",
    position: "bottom-right",
  },
  captionStyle: {
    fontSize: 48,
    fontFamily: "Arial",
    fontColor: "white",
    backgroundColor: "black@0.5",
    position: "bottom",
  },
};

// ============================================================
// Helper Functions
// ============================================================
export function getNiche(nicheId: string): NicheConfig {
  const niche = NICHE_REGISTRY[nicheId];
  if (!niche) {
    throw new Error(`Unknown niche: "${nicheId}". Available: ${Object.keys(NICHE_REGISTRY).join(", ")}`);
  }
  return niche;
}

export function getNicheList(): string[] {
  return Object.keys(NICHE_REGISTRY);
}