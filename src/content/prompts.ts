/** Evidence prompts from docs/VOICE.md. These replace "Why did you choose Slalom?". */
export const PROMPTS = [
  {
    id: "defend",
    text: "What's the project you'd defend to a room of skeptics? What happened that never made it into the deck?",
  },
  { id: "a-day", text: "Describe a day here that couldn't have gone that way at your last place." },
  { id: "who-helped", text: "Who made your work better? What did they actually do?" },
  { id: "not-in-title", text: "What do you do here that isn't in your job title?" },
  { id: "almost-no", text: "What did you almost say no to?" },
  {
    id: "hard-here",
    text: "What's hard here? Say it like you'd tell a friend deciding between us and somewhere else.",
  },
  { id: "the-offer", text: "What would you tell the version of you who just got the offer?" },
  { id: "better-at", text: "What are you better at now than when you started, and who or what caused that?" },
  {
    id: "make-something",
    text: "Make something small. A sketch, a photo of your desk, a sentence. It doesn't need to explain itself.",
  },
  { id: "own", text: "Write your own." },
] as const;

export type PromptId = (typeof PROMPTS)[number]["id"];
export const PROMPT_IDS = PROMPTS.map((p) => p.id) as [PromptId, ...PromptId[]];
