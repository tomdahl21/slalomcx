/**
 * Seed source. Every person, work and story here is FICTIONAL. Never add real colleagues.
 * Run `npm run seed` to validate this and write data/seed/*.json.
 *
 * The set is built to stress the system (docs/ARCHITECTURE.md, Seed data). The six stress spaces:
 *   p02 Jo Park ............................ very sparse
 *   p01 Rosalind Achterberg ................ very dense, six works
 *   p04 Chen Siyuan 陈思远 .................. dark and photographic
 *   p05 Δήμητρα Καλογεράκη ................. illustrated
 *   p06 Ignatius Bello ..................... type only
 *   p07 Wren Halvorsen-Ortiz ............... free-placement scrapbook
 */
import type { Block, Media, Person, Space, Theme, Work } from "../../src/lib/schema";
import type { AnswerTheme } from "../../src/lib/schema";
import { STARTER_THEMES } from "../../src/lib/theme/starters";

const CREATED = "2026-10-01T15:00:00.000Z";
const UPDATED = "2026-11-20T15:00:00.000Z";
const PUBLISHED = "2026-11-21T15:00:00.000Z";

// ---------------------------------------------------------------------------------------------
// Media helpers. Phase 0 has no files: records point at keys the Phase 0b sample set will fill.
// ---------------------------------------------------------------------------------------------

export const media: Media[] = [];

function addMedia(
  m: Omit<Media, "status" | "renditions" | "bytes" | "createdAt" | "originalKey"> & { bytes?: number },
): string {
  media.push({
    status: "ready",
    originalKey: `seed/${m.ownerId}/${m.id}`,
    renditions: [],
    bytes: m.bytes ?? 2_400_000,
    createdAt: CREATED,
    ...m,
  });
  return m.id;
}

type Conf = Media["confidentiality"];
let n = 0;
const nextId = (owner: string) => `m-${owner}-${++n}`;

function img(owner: string, alt: string, conf: Conf = "public", extra: Partial<Media> = {}): string {
  return addMedia({ id: nextId(owner), ownerId: owner, kind: "image", alt, confidentiality: conf, ...extra });
}
function decorative(owner: string, conf: Conf = "public", extra: Partial<Media> = {}): string {
  return addMedia({
    id: nextId(owner),
    ownerId: owner,
    kind: "image",
    decorative: true,
    confidentiality: conf,
    ...extra,
  });
}
function vid(owner: string, alt: string, opts: { conf?: Conf; speech?: boolean; durationSec?: number } = {}): string {
  const id = nextId(owner);
  return addMedia({
    id,
    ownerId: owner,
    kind: "video",
    alt,
    confidentiality: opts.conf ?? "public",
    durationSec: opts.durationSec ?? 18,
    hasSpeech: opts.speech ?? false,
    captions: opts.speech ? [{ lang: "en", url: `seed/${owner}/${id}.en.vtt` }] : undefined,
    poster: `seed/${owner}/${id}.poster.jpg`,
    scrubUrl: `seed/${owner}/${id}.scrub.mp4`,
    bytes: 48_000_000,
  });
}

// ---------------------------------------------------------------------------------------------
// People
// ---------------------------------------------------------------------------------------------

type P = Omit<Person, "slug" | "visibility"> & {
  slug?: string;
  visibility?: Partial<Person["visibility"]>;
  photo?: boolean;
};

const raw: P[] = [
  {
    id: "p01",
    displayName: "Rosalind Achterberg",
    role: "Principal Service Designer",
    office: "Chicago",
    status: "current",
    startYear: 2015,
    capabilities: ["service-design", "research", "cx-strategy"],
    photo: true,
  },
  {
    id: "p02",
    displayName: "Jo Park",
    role: "Designer",
    office: "Minneapolis",
    status: "current",
    startYear: 2025,
    capabilities: ["product-design"],
    photo: false,
  },
  {
    id: "p03",
    displayName: "Maximiliana Oyelaran-Featherstonehaugh",
    slug: "maximiliana-oyelaran-featherstonehaugh",
    role: "Senior Consultant, Content Design and Information Architecture for Regulated Industries",
    office: "Dallas",
    status: "current",
    startYear: 2019,
    capabilities: ["content-design", "accessibility", "research", "design-systems"],
    photo: true,
  },
  {
    id: "p04",
    displayName: "Chen Siyuan 陈思远",
    slug: "chen-siyuan",
    role: "Senior Product Designer",
    office: "Denver",
    status: "current",
    startYear: 2021,
    capabilities: ["product-design", "prototyping"],
    photo: true,
  },
  {
    id: "p05",
    displayName: "Δήμητρα Καλογεράκη",
    slug: "dimitra-kalogeraki",
    role: "Brand Designer and Illustrator",
    office: "Kansas City",
    status: "current",
    startYear: 2018,
    capabilities: ["brand", "content-design"],
    photo: true,
  },
  {
    id: "p06",
    displayName: "Ignatius Bello",
    role: "Content Strategist",
    office: "St. Louis",
    status: "current",
    startYear: 2017,
    capabilities: ["content-design", "cx-strategy"],
    photo: false,
  },
  {
    id: "p07",
    displayName: "Wren Halvorsen-Ortiz",
    role: "Design Researcher",
    office: "Minneapolis",
    status: "current",
    startYear: 2020,
    capabilities: ["research", "service-design", "prototyping"],
    photo: true,
  },
  {
    id: "p08",
    displayName: "Theo Marchetti",
    role: "Experience Architect",
    office: "Chicago",
    status: "alumni",
    startYear: 2009,
    endYear: 2016,
    capabilities: ["product-design", "design-systems"],
    photo: true,
  },
  {
    id: "p09",
    displayName: "Nkechi Adeyemi-Strand",
    role: "Senior Researcher",
    office: "Dallas",
    status: "alumni",
    startYear: 2014,
    endYear: 2021,
    capabilities: ["research", "accessibility"],
    photo: false,
  },
  {
    id: "p10",
    displayName: "Lars Ekholm",
    role: "Design Lead",
    office: "Denver",
    status: "alumni",
    startYear: 2019,
    endYear: 2025,
    capabilities: ["service-design", "design-ops"],
    photo: true,
  },
  {
    id: "p11",
    displayName: "Priya Venkataraman",
    role: "Design Operations Lead",
    office: "Kansas City",
    status: "current",
    startYear: 2016,
    capabilities: ["design-ops", "design-systems"],
    photo: true,
    visibility: { years: false },
  },
  {
    id: "p12",
    displayName: "Marisol Quintanilla",
    role: "Accessibility Lead",
    office: "Chicago",
    status: "current",
    startYear: 2018,
    capabilities: ["accessibility", "research", "content-design"],
    photo: true,
  },
  {
    id: "p13",
    displayName: "Dev Raghunath",
    role: "Prototyper",
    office: "Denver",
    status: "current",
    startYear: 2022,
    capabilities: ["prototyping", "product-design"],
    photo: false,
  },
  {
    id: "p14",
    displayName: "Hannah Okonkwo-Reyes",
    role: "Design Systems Designer",
    office: "St. Louis",
    status: "current",
    startYear: 2019,
    capabilities: ["design-systems", "accessibility"],
    photo: true,
  },
  {
    id: "p15",
    displayName: "Samir Haddad",
    role: "Director, CX Strategy",
    office: "Dallas",
    status: "current",
    startYear: 2014,
    capabilities: ["cx-strategy", "service-design"],
    photo: true,
  },
  {
    id: "p16",
    displayName: "Yusra Ilunga",
    role: "Associate Researcher",
    office: "Chicago",
    status: "current",
    startYear: 2026,
    capabilities: ["research"],
    photo: true,
  },
  {
    id: "p17",
    displayName: "Beatrix Novak",
    role: "Brand and Content Lead",
    office: "Minneapolis",
    status: "current",
    startYear: 2017,
    capabilities: ["brand", "content-design", "cx-strategy"],
    photo: true,
    visibility: { office: false },
  },
  {
    id: "p18",
    displayName: "Tomás Ferreira-Lund",
    role: "Service Designer",
    office: "Kansas City",
    status: "current",
    startYear: 2021,
    capabilities: ["service-design", "research"],
    photo: true,
  },
  {
    id: "p19",
    displayName: "Gus Abernathy",
    role: "Senior Director, Experience Design",
    office: "Chicago",
    status: "current",
    startYear: 2011,
    capabilities: ["cx-strategy", "product-design", "design-ops"],
    photo: true,
  },
  {
    id: "p20",
    displayName: "Nguyễn Thảo Vy",
    slug: "nguyen-thao-vy",
    role: "Product Designer",
    office: "Dallas",
    status: "current",
    startYear: 2022,
    capabilities: ["product-design", "design-systems"],
    photo: true,
  },
  {
    id: "p21",
    displayName: "Ines Wójcik",
    slug: "ines-wojcik",
    role: "Content Designer",
    office: "Denver",
    status: "current",
    startYear: 2020,
    capabilities: ["content-design"],
    photo: true,
    visibility: { photo: false },
  },
  {
    id: "p22",
    displayName: "Rafael Montoya",
    role: "Prototyper and Researcher",
    office: "St. Louis",
    status: "current",
    startYear: 2023,
    capabilities: ["prototyping", "research"],
    photo: false,
  },
  {
    id: "p23",
    displayName: "Corinne Batiste",
    role: "Senior Accessibility Consultant",
    office: "Kansas City",
    status: "current",
    startYear: 2015,
    capabilities: ["accessibility", "research"],
    photo: true,
  },
  {
    id: "p24",
    displayName: "Aleksander Brandt",
    role: "Design Systems Lead",
    office: "Minneapolis",
    status: "current",
    startYear: 2016,
    capabilities: ["design-systems", "product-design", "prototyping"],
    photo: true,
  },
  {
    // New joiner. No space yet: the first-time path starts from nothing.
    id: "p25",
    displayName: "Noor Castellanos",
    role: "Service Designer",
    office: "Chicago",
    status: "current",
    startYear: 2026,
    capabilities: ["service-design"],
    photo: false,
  },
];

function slugify(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export const people: Person[] = raw.map(({ photo, slug, visibility, ...p }) => ({
  ...p,
  slug: slug ?? slugify(p.displayName),
  visibility: { photo: true, office: true, years: true, ...visibility },
  photoMediaId: photo ? img(p.id, `Photo of ${p.displayName.split(" ")[0]}`) : undefined,
}));

const photoOf = (id: string) => people.find((p) => p.id === id)?.photoMediaId as string;

// ---------------------------------------------------------------------------------------------
// Works. Fictional clients only. Media inherits the work's confidentiality.
// ---------------------------------------------------------------------------------------------

export const works: Work[] = [];

function work(
  w: Omit<Work, "mediaIds" | "collaborators"> & { media?: (conf: Conf) => string[]; with?: string[] },
): string {
  const { media: mk, with: collab, ...rest } = w;
  works.push({ ...rest, mediaIds: mk ? mk(rest.confidentiality) : [], collaborators: collab ?? [] });
  return w.id;
}

// p01, six works across every confidentiality status
work({
  id: "w01-a",
  ownerId: "p01",
  title: "The night shift at a hospital pharmacy",
  year: 2024,
  role: "Lead service designer",
  confidentiality: "anonymized",
  clientLabel: "A regional health system",
  outcome:
    "Missed-dose reports on the overnight shift fell from about nine a week to two in the four months after rollout.",
  whyProud:
    "We spent eleven nights on the floor before we drew a single box. The fix was a laminated card and a change to who answers the phone.",
  media: (c) => [
    img("p01", "A hand-drawn map of the pharmacy floor with phone call routes in red", c),
    img("p01", "Pharmacists sorting medication bins at 3 a.m.", c),
  ],
  with: ["p07", "p18"],
});
work({
  id: "w01-b",
  ownerId: "p01",
  title: "Library card in four minutes",
  year: 2022,
  role: "Service designer",
  confidentiality: "public",
  outcome: "Sign-up dropped from three visits to one. The library kept the paper form for people who prefer it.",
  whyProud: "The librarians designed half of it. I mostly held the marker.",
  media: (c) => [img("p01", "A librarian testing a paper prototype with a patron at the front desk", c)],
  with: ["p06"],
});
work({
  id: "w01-c",
  ownerId: "p01",
  title: "Claims intake for a mid-size insurer",
  year: 2021,
  role: "Research and service design",
  confidentiality: "internal",
  outcome: "Internal only. Ask me in person.",
  whyProud: "First project where the adjusters asked us to come back.",
  media: (c) => [img("p01", "Sticky-note wall of claim types grouped by adjuster", c)],
  with: ["p15"],
});
work({
  id: "w01-d",
  ownerId: "p01",
  title: "Returns without the counter",
  year: 2020,
  role: "Service designer",
  confidentiality: "anonymized",
  clientLabel: "A national retailer",
  outcome: "Store returns moved to a self-serve shelf in 40 pilot stores.",
  whyProud: "We tested it with a folding table and a printed sign before anyone wrote code.",
  with: ["p13"],
});
work({
  id: "w01-e",
  ownerId: "p01",
  title: "Benefits enrollment, rewritten",
  year: 2018,
  role: "Researcher",
  confidentiality: "internal",
  outcome: "Internal only.",
  whyProud: "I learned to say no to a stakeholder without making it a fight.",
  with: ["p03"],
});
work({
  id: "w01-f",
  ownerId: "p01",
  title: "Transit fare cap explainer",
  year: 2016,
  role: "Junior designer",
  confidentiality: "public",
  outcome: "A one-page explainer the transit agency still prints.",
  whyProud: "My first project here. Theo told me to cut it in half, twice. He was right both times.",
  media: (c) => [img("p01", "Printed fare cap leaflet pinned to a bus shelter", c)],
  with: ["p08"],
});

work({
  id: "w03-a",
  ownerId: "p03",
  title: "Plain-language loan disclosures",
  year: 2023,
  role: "Content design lead",
  confidentiality: "anonymized",
  clientLabel: "A community bank",
  outcome: "Reading grade dropped from 14 to 8. Legal signed off on the third draft.",
  whyProud: "The compliance team now asks for a content designer before they start.",
  media: (c) => [img("p03", "Before and after versions of a loan disclosure, side by side", c)],
  with: ["p12", "p21"],
});
work({
  id: "w04-a",
  ownerId: "p04",
  title: "Field app for wind turbine techs",
  year: 2024,
  role: "Product designer",
  confidentiality: "anonymized",
  clientLabel: "An energy company",
  outcome: "Techs log an inspection with gloves on, in under two minutes.",
  whyProud: "I climbed one. Once.",
  media: (c) => [
    vid("p04", "A technician tapping through an inspection on a tablet at the top of a turbine", { conf: c }),
    img("p04", "Wind turbines in fog at dawn", c),
  ],
  with: ["p13", "p20"],
});
work({
  id: "w05-a",
  ownerId: "p05",
  title: "Wayfinding for a children's museum",
  year: 2022,
  role: "Illustrator and brand designer",
  confidentiality: "public",
  outcome: "Forty illustrated signs, readable by people who can't read yet.",
  whyProud: "The test group was eleven five-year-olds and they were brutal.",
  media: (c) => [
    img("p05", "Illustrated sign of a whale pointing toward the restrooms", c),
    img("p05", "Pencil sketches of animal characters for the signs", c),
  ],
  with: ["p17"],
});
work({
  id: "w06-a",
  ownerId: "p06",
  title: "Utility outage messages",
  year: 2023,
  role: "Content strategist",
  confidentiality: "anonymized",
  clientLabel: "A Midwest utility",
  outcome: 'Calls during outages fell by a third once texts gave a real restore time instead of "working on it".',
  whyProud: "We wrote 212 messages. People only ever see four.",
  with: ["p01"],
});
work({
  id: "w07-a",
  ownerId: "p07",
  title: "Diary study with dairy farmers",
  year: 2023,
  role: "Research lead",
  confidentiality: "public",
  outcome: "Eight weeks, fourteen farms, one cooperative app rebuilt around milking time instead of office hours.",
  whyProud: "A farmer mailed us a Polaroid of his barn cat. It's on my desk.",
  media: (c) => [
    img("p07", "Polaroid of a grey barn cat on a hay bale", c),
    img("p07", "Research diary pages with coffee stains", c),
    img("p07", "Milking parlor at 5 a.m.", c),
  ],
  with: ["p01", "p18"],
});
work({
  id: "w07-b",
  ownerId: "p07",
  title: "Hospital discharge, from the patient's side",
  year: 2025,
  role: "Researcher",
  confidentiality: "internal",
  outcome: "Internal only.",
  whyProud: "The hardest interviews I've done.",
  with: ["p01"],
});
work({
  id: "w08-a",
  ownerId: "p08",
  title: "A component library before they had a name",
  year: 2012,
  role: "Experience architect",
  confidentiality: "public",
  outcome: "A shared UI kit for an airline's web and kiosk teams.",
  whyProud: 'We called it "the parts bin". It ran for six years.',
  with: ["p19", "p24"],
});
work({
  id: "w09-a",
  ownerId: "p09",
  title: "Screen reader testing panel",
  year: 2019,
  role: "Senior researcher",
  confidentiality: "public",
  outcome: "A standing panel of 30 screen reader users, paid properly, that three projects shared.",
  whyProud: "It outlasted me. That was the point.",
  with: ["p12", "p23"],
});
work({
  id: "w10-a",
  ownerId: "p10",
  title: "Ski resort lift tickets",
  year: 2023,
  role: "Design lead",
  confidentiality: "anonymized",
  clientLabel: "A mountain resort group",
  outcome: "Lift lines on Saturday mornings got about ten minutes shorter.",
  whyProud: "We did research on skis.",
  media: (c) => [vid("p10", "Skiers scanning passes at a lift gate", { conf: c })],
  with: ["p11", "p04"],
});
work({
  id: "w11-a",
  ownerId: "p11",
  title: "How design work gets staffed",
  year: 2025,
  role: "Design ops lead",
  confidentiality: "internal",
  outcome: "Internal only.",
  whyProud: "Nobody noticed it changed, which is how you know it worked.",
  with: ["p19", "p10"],
});
work({
  id: "w12-a",
  ownerId: "p12",
  title: "Accessible voting kiosk",
  year: 2024,
  role: "Accessibility lead",
  confidentiality: "public",
  outcome: "Audio, high-contrast and switch-access modes, tested with 40 voters with disabilities.",
  whyProud: "A tester voted privately for the first time in twenty years. She told us twice.",
  media: (c) => [
    vid("p12", "A voter using a sip-and-puff switch on a kiosk, talking through the steps", { conf: c, speech: true }),
  ],
  with: ["p09", "p23", "p03"],
});
work({
  id: "w13-a",
  ownerId: "p13",
  title: "Cardboard checkout",
  year: 2023,
  role: "Prototyper",
  confidentiality: "public",
  outcome: "A full-size cardboard self-checkout we wheeled into three stores.",
  whyProud: "People tried to pay it.",
  media: (c) => [img("p13", "A cardboard self-checkout machine with a hand-drawn screen", c)],
  with: ["p04", "p01"],
});
work({
  id: "w14-a",
  ownerId: "p14",
  title: "Tokens for three brands, one codebase",
  year: 2024,
  role: "Design systems designer",
  confidentiality: "anonymized",
  clientLabel: "A hospitality group",
  outcome: "Three hotel brands share one set of components and look nothing alike.",
  whyProud: "The engineers stopped forking.",
  with: ["p24", "p20"],
});
work({
  id: "w15-a",
  ownerId: "p15",
  title: "Why members leave",
  year: 2022,
  role: "CX strategy lead",
  confidentiality: "internal",
  outcome: "Internal only.",
  whyProud: "The board deck had one chart and a quote. They read the quote.",
  with: ["p01", "p17"],
});
work({
  id: "w17-a",
  ownerId: "p17",
  title: "Renaming a credit union",
  year: 2021,
  role: "Brand and content lead",
  confidentiality: "public",
  outcome: "A new name, voice and sign system for 22 branches.",
  whyProud: "We kept the old mascot. The members voted.",
  media: (c) => [img("p17", "New branch sign being installed on a brick wall", c)],
  with: ["p05", "p15"],
});
work({
  id: "w18-a",
  ownerId: "p18",
  title: "Food bank intake",
  year: 2024,
  role: "Service designer",
  confidentiality: "public",
  outcome: "Intake went from a 20-minute interview to a 4-minute conversation.",
  whyProud: "Pro bono. The volunteers run it now without us.",
  media: (c) => [img("p18", "Volunteers at a folding table with a new intake card", c)],
  with: ["p07", "p01"],
});
work({
  id: "w19-a",
  ownerId: "p19",
  title: "Airline kiosks, the second time",
  year: 2014,
  role: "Design director",
  confidentiality: "anonymized",
  clientLabel: "A US airline",
  outcome: "Check-in at the kiosk got about 40 seconds faster.",
  whyProud: "Theo and Aleks did the hard part. I kept the meetings short.",
  with: ["p08", "p24"],
});
work({
  id: "w20-a",
  ownerId: "p20",
  title: "Pharmacy refill app",
  year: 2025,
  role: "Product designer",
  confidentiality: "anonymized",
  clientLabel: "A pharmacy chain",
  outcome: "Refills in three taps, Vietnamese and Spanish at launch.",
  whyProud: "I translated the first test script for my mom. She found two bugs.",
  media: (c) => [img("p20", "Phone screens showing the refill flow in Vietnamese", c)],
  with: ["p14", "p04"],
});
work({
  id: "w21-a",
  ownerId: "p21",
  title: "Error messages for a tax filing tool",
  year: 2024,
  role: "Content designer",
  confidentiality: "internal",
  outcome: "Internal only.",
  whyProud: "180 error messages, each one now says what to do next.",
  with: ["p03"],
});
work({
  id: "w22-a",
  ownerId: "p22",
  title: "Paper prototype of a parking app",
  year: 2025,
  role: "Prototyper",
  confidentiality: "public",
  outcome: "A one-day sprint, a stack of index cards and a decision not to build it.",
  whyProud: "Saving someone from building the wrong thing counts.",
});
work({
  id: "w23-a",
  ownerId: "p23",
  title: "Audit of a state benefits portal",
  year: 2025,
  role: "Accessibility consultant",
  confidentiality: "internal",
  outcome: "Internal only.",
  whyProud: "We fixed the forms first, the ones people need on their worst day.",
  with: ["p09", "p12"],
});
work({
  id: "w24-a",
  ownerId: "p24",
  title: "Retiring a design system",
  year: 2023,
  role: "Design systems lead",
  confidentiality: "anonymized",
  clientLabel: "A software company",
  outcome: "Two systems became one. 600 components became 140.",
  whyProud: "Deleting things is underrated.",
  with: ["p14", "p08"],
});

// ---------------------------------------------------------------------------------------------
// Spaces
// ---------------------------------------------------------------------------------------------

let b = 0;
const bid = () => `b${++b}`;

const st = (text: string, pos?: Block["pos"]): Block => ({ id: bid(), type: "statement", text, ...(pos && { pos }) });
const wk = (workId: string, pos?: Block["pos"]): Block => ({ id: bid(), type: "work", workId, ...(pos && { pos }) });
const portrait = (owner: string, pos?: Block["pos"]): Block => ({
  id: bid(),
  type: "portrait",
  mediaId: photoOf(owner),
  alt: `Photo of ${people.find((p) => p.id === owner)!.displayName.split(" ")[0]}`,
  ...(pos && { pos }),
});
const ask = (chips: string[], pos?: Block["pos"]): Block => ({ id: bid(), type: "askMe", chips, ...(pos && { pos }) });
const now = (text: string, pos?: Block["pos"]): Block => ({ id: bid(), type: "currently", text, ...(pos && { pos }) });
const note = (from: string, text: string, approved = true, pos?: Block["pos"]): Block => ({
  id: bid(),
  type: "colleagueNote",
  fromPersonId: from,
  text,
  approved,
  ...(pos && { pos }),
});
const why = (
  promptId: Extract<Block, { type: "whyHere" }>["promptId"],
  text: string,
  themes: string[] = [],
  pos?: Block["pos"],
): Block => ({ id: bid(), type: "whyHere", promptId, text, answerThemeIds: themes, ...(pos && { pos }) });
const mediaBlock = (mediaIds: string[], treatment: string, caption?: string, pos?: Block["pos"]): Block =>
  ({
    id: bid(),
    type: "media",
    mediaIds,
    treatment: { id: treatment, props: {} },
    ...(caption && { caption }),
    ...(pos && { pos }),
  }) as Block;
const object = (mediaId: string, alt: string, pos?: Block["pos"]): Block => ({
  id: bid(),
  type: "object",
  mediaId,
  alt,
  ...(pos && { pos }),
});
const links = (l: { label: string; url: string }[], pos?: Block["pos"]): Block => ({
  id: bid(),
  type: "elsewhere",
  links: l,
  ...(pos && { pos }),
});

function space(
  personId: string,
  theme: Theme,
  blocks: Block[],
  opts: { placement?: Space["placement"]; state?: Space["state"] } = {},
): Space {
  const state = opts.state ?? "published";
  return {
    personId,
    version: 1,
    state,
    theme,
    placement: opts.placement ?? "stack",
    blocks,
    updatedAt: UPDATED,
    ...(state === "published" && { publishedAt: PUBLISHED }),
  };
}

const T = STARTER_THEMES;

export const spaces: Space[] = [
  // Very dense
  space("p01", { ...T.editorial, palette: "newsprint" }, [
    st("I design the part of the service nobody sees until it breaks."),
    portrait("p01"),
    wk("w01-a"),
    wk("w01-b"),
    wk("w01-c"),
    wk("w01-d"),
    wk("w01-e"),
    wk("w01-f"),
    why(
      "a-day",
      "A Tuesday in 2019. A client VP asked us to skip research to save two weeks. Gus said no on the call, before I could. Then he told them what we'd cut instead. I'd never seen a boss spend his own capital on my method.",
      ["room-to-say-no"],
    ),
    why(
      "hard-here",
      "The staffing changes fast. You can be on a hospital project in March and a bank in May. Some people love that. I needed two years to stop treating every roll-off as a breakup.",
      ["the-hard-parts"],
    ),
    why(
      "who-helped",
      "Theo Marchetti, on my first project. He cut my leaflet in half and then in half again, and he sat with me while I did it so it didn't feel like punishment.",
    ),
    ask(["Overnight research", "Laminated cards", "Saying no to a VP", "Service blueprints that fit on one page"]),
    now("Reading a 1970s maintenance manual for a printing press. For fun."),
    note("p07", "Rosalind will find the one person in the building who actually knows how it works, usually by 9 a.m."),
    note("p18", "She taught me to draw the phone calls, not the screens."),
    mediaBlock(
      [
        img("p01", "Whiteboard covered in service blueprint lanes", "public"),
        img("p01", "A desk with three highlighters and a pharmacy shift schedule", "public"),
        decorative("p01"),
      ],
      "pile",
      "Things from the last two years",
    ),
    links([{ label: "Writing", url: "https://medium.com/@example-rachterberg" }]),
  ]),

  // Very sparse
  space("p02", { ...T.quiet }, [st("New here. Ask me in six months.")]),

  // Long name, long role
  space("p03", { ...T.editorial, palette: "lagoon", typePairing: "lora-avenir" }, [
    st("Legal says no until you show them the sentence. So I show them the sentence."),
    portrait("p03"),
    wk("w03-a"),
    why(
      "not-in-title",
      "I run a reading group for compliance people at three clients. It started as a joke. Now they bring snacks.",
      ["mixed-teams"],
    ),
    ask(["Reading grade", "Disclosures", "Working with lawyers", "Hyphenated surnames on forms"]),
    now("Collecting forms that ask for your name in more than one box."),
  ]),

  // Dark and photographic
  space(
    "p04",
    {
      palette: "ink",
      typePairing: "avenir-solo",
      background: {
        mode: "photo",
        mediaId: decorative("p04", "public", { focal: { x: 0.5, y: 0.35 }, dominantColors: ["#1B2630", "#8A9BA8"] }),
      },
      motion: "parallax",
      cursor: "spotlight",
    },
    [
      mediaBlock(
        [
          vid("p04", "Slow pan across a city at night, rain on the window"),
          img("p04", "Long exposure of traffic on a highway interchange"),
        ],
        "scrub",
      ),
      st("I take pictures of places where software meets weather."),
      wk("w04-a"),
      mediaBlock(
        [img("p04", "Empty parking structure, top floor, sodium lights"), img("p04", "The same structure at noon")],
        "lens",
        "Same place, eleven hours apart",
      ),
      why(
        "better-at",
        "Arguing for the edge case. Hannah taught me to bring the one user who breaks the design to the critique, by name, every time.",
        ["mixed-teams"],
      ),
      now("Shooting a roll of film a week, mostly of loading docks."),
    ],
  ),

  // Illustrated
  space(
    "p05",
    {
      palette: "newsprint",
      typePairing: "avenir-lora",
      background: { mode: "grain" },
      motion: "drift",
      cursor: "trail",
      accent: "#1F3DB8",
    },
    [
      object(img("p05", "Illustrated whale in a yellow raincoat"), "Illustrated whale in a yellow raincoat"),
      st("Δεν σχεδιάζω λογότυπα. I draw the thing people point at when they're lost."),
      mediaBlock(
        [
          img("p05", "Sketchbook spread of hands holding phones"),
          img("p05", "Ink drawing of a ferry terminal"),
          img("p05", "Watercolor of a bus stop in the rain"),
          img("p05", "Character sheet for a museum mascot"),
        ],
        "pile",
        "Sketchbook, 2025",
      ),
      wk("w05-a"),
      portrait("p05"),
      why(
        "make-something",
        "I drew everyone on my last team as birds. The project lead is a heron. She asked for it as her profile picture.",
      ),
      ask(["Wayfinding", "Drawing for people who can't read yet", "Greek letterforms"]),
    ],
  ),

  // Type only
  space(
    "p06",
    { palette: "chalk", typePairing: "lora-solo", background: { mode: "flat" }, motion: "still", cursor: "default" },
    [
      st("Every outage message is a promise. Most of them are lies."),
      why(
        "defend",
        'The outage texts. A director wanted "We\'re working hard to restore your power." We tested it against "Crews are on Elm St. Back by 9 p.m." The specific one cut calls by a third. It also meant someone had to know where the crews were, which was the real project.',
        ["say-the-specific-thing"],
      ),
      why(
        "the-offer",
        "You'll want to write everything. Write less. The best thing you'll ship this year is a sentence someone deletes from a form.",
      ),
      why(
        "hard-here",
        "Content strategy gets sold as copywriting and then scoped as copywriting. I spend the first two weeks of most projects explaining that the words are the last step.",
        ["the-hard-parts"],
      ),
      now("Rereading the instructions on my microwave."),
      ask(["Outage messages", "Error states", "Cutting a paragraph to a line"]),
      wk("w06-a"),
      links([{ label: "Writing", url: "https://substack.com/@example-ibello" }]),
    ],
  ),

  // Free-placement scrapbook
  space(
    "p07",
    { ...T.scrapbook, accent: "#7A2E8C", palette: "clay" },
    [
      st("I go where the work happens and stay until it's boring.", { col: 0, row: 0, w: 7, h: 3, z: 2 }),
      portrait("p07", { col: 8, row: 0, w: 4, h: 5, z: 1 }),
      object(img("p07", "A muddy pair of rubber boots"), "A muddy pair of rubber boots", {
        col: 6,
        row: 3,
        w: 3,
        h: 4,
        z: 3,
      }),
      mediaBlock(
        [
          img("p07", "Interview notes taped to a barn door"),
          img("p07", "A hand-drawn timeline of a milking day"),
          img("p07", "Coffee mug with a cooperative logo, chipped"),
        ],
        "pile",
        undefined,
        { col: 0, row: 4, w: 6, h: 6, z: 1 },
      ),
      wk("w07-a", { col: 7, row: 7, w: 5, h: 6, z: 2 }),
      wk("w07-b", { col: 0, row: 11, w: 5, h: 4 }),
      why(
        "almost-no",
        "The dairy study. Eight weeks of 5 a.m. starts. I said I'd think about it. Rosalind said she'd come for the first week, and she did.",
        ["room-to-say-no"],
        { col: 5, row: 13, w: 7, h: 4, z: 2 },
      ),
      note("p01", "Wren's field notes are better than most final reports.", true, {
        col: 1,
        row: 16,
        w: 4,
        h: 2,
        z: 4,
      }),
      now("Learning to drive a stick shift. Farm reasons.", { col: 8, row: 18, w: 4, h: 2 }),
    ],
    { placement: "free" },
  ),

  // Alumni
  space("p08", { ...T.gallery, palette: "harbor" }, [
    st("I left in 2016. I still have the parts bin on a hard drive."),
    portrait("p08"),
    wk("w08-a"),
    why(
      "who-helped",
      "Gus, who let a 26-year-old present to an airline's CIO and then took the blame when the demo crashed.",
      ["mixed-teams"],
    ),
  ]),
  space("p09", { ...T.quiet, palette: "moss" }, [
    st("Pay your research participants properly."),
    wk("w09-a"),
    why(
      "hard-here",
      "When I was there, accessibility work got cut first when budgets tightened. I hear that's changed. I'd want to see it in a scope of work before I believed it.",
      ["the-hard-parts"],
    ),
  ]),
  space("p10", { ...T.editorial, palette: "fog" }, [
    st("Most of my best work happened in a parking lot at 7 a.m."),
    portrait("p10"),
    wk("w10-a"),
    why(
      "the-offer",
      "Ask for the hard client in your first year. You'll learn more from one bad steering committee than three good ones.",
    ),
  ]),

  space("p11", { ...T.editorial, palette: "moss", typePairing: "avenir-solo" }, [
    st("I make sure the right designer is on the right project, and that nobody's on three."),
    portrait("p11"),
    wk("w11-a"),
    why(
      "not-in-title",
      "I keep a spreadsheet of who wants to learn what. It's the most-used file I own and it isn't in anyone's tooling.",
      ["mixed-teams"],
    ),
    ask(["Staffing", "Spreadsheets", "Rituals that don't feel like rituals"]),
  ]),
  space("p12", { ...T.gallery, palette: "plum" }, [
    st("If it doesn't work with a switch, it doesn't work."),
    portrait("p12"),
    wk("w12-a"),
    why(
      "defend",
      "The voting kiosk. Everyone wanted to cut switch access to hit the date. We tested with three switch users the week before launch, filmed it, and showed the client. Switch access shipped.",
      ["room-to-say-no"],
    ),
    note(
      "p03",
      "Marisol reviewed my disclosures with a screen reader at 2x speed and found four things in ten minutes.",
    ),
  ]),
  space(
    "p13",
    {
      palette: "signal",
      typePairing: "mono-avenir",
      background: { mode: "flat" },
      motion: "magnetic",
      cursor: "default",
    },
    [
      st("Cardboard first. Code when we're sure."),
      wk("w13-a"),
      mediaBlock(
        [
          img("p13", "Box cutter, tape and a stack of corrugated sheets"),
          img("p13", "Cardboard kiosk being carried through a store aisle"),
        ],
        "plain",
      ),
      why(
        "a-day",
        "We built a full-size checkout out of cardboard in one afternoon in the Denver office. Two people from the data practice wandered over and helped. Nobody asked what cost center it was on.",
      ),
    ],
  ),
  space("p14", { ...T.editorial, palette: "fog", typePairing: "avenir-solo" }, [
    st("Three brands, one codebase, no forks."),
    portrait("p14"),
    wk("w14-a"),
    why("better-at", "Talking to engineers about naming. Aleks made me sit in on every component review for a year.", [
      "mixed-teams",
    ]),
  ]),
  space("p15", { ...T.quiet, palette: "harbor" }, [
    st("A good strategy is a decision someone can disagree with."),
    portrait("p15"),
    wk("w15-a"),
    why("hard-here", "We say yes to clients a lot. Sometimes I'm the one saying it, and I'm not always right.", [
      "the-hard-parts",
    ]),
  ]),
  space("p16", { ...T.editorial, palette: "paper" }, [
    st("First year. Still writing everything down."),
    portrait("p16"),
    why("the-offer", "Ask who's doing research on your project in week one. If the answer is nobody, ask to do it."),
    now("Shadowing a study on hospital discharge."),
  ]),
  space("p17", { ...T.editorial, palette: "clay", typePairing: "lora-avenir" }, [
    st("Names are product decisions."),
    portrait("p17"),
    wk("w17-a"),
    why("who-helped", "Dimitra, who drew the mascot so well that 3,000 credit union members voted to keep it."),
    ask(["Naming", "Voice and tone", "Keeping the mascot"]),
  ]),
  space("p18", { ...T.editorial, palette: "lagoon" }, [
    st("Draw the phone calls, not the screens."),
    portrait("p18"),
    wk("w18-a"),
    why("not-in-title", "I run the pro bono intake for our office. Two food banks and a tenants' union so far.", [
      "mixed-teams",
    ]),
  ]),
  space("p19", { ...T.gallery, palette: "ink" }, [
    st("I hire people who are better than me and then try to keep up."),
    portrait("p19"),
    wk("w19-a"),
    why(
      "hard-here",
      "I'm a director and I still don't have a clean answer for how designers get promoted here. We're working on it. Ask me how it's going.",
      ["the-hard-parts"],
    ),
  ]),
  space("p20", { ...T.editorial, palette: "chalk", typePairing: "avenir-solo", accent: "#0C62FB" }, [
    st("Tôi thiết kế cho mẹ tôi. I design for my mom first."),
    portrait("p20"),
    wk("w20-a"),
    why(
      "a-day",
      "I asked to test in Vietnamese and the team rewrote the test plan that afternoon. At my last job that would have been a quarter.",
    ),
  ]),
  space("p21", { ...T.quiet, palette: "paper" }, [
    st("Every error message should say what to do next."),
    wk("w21-a"),
    why("better-at", "Deleting my own sentences. Maximiliana's edits are ruthless and always kind."),
  ]),
  space(
    "p22",
    {
      palette: "fog",
      typePairing: "mono-avenir",
      background: { mode: "gradient" },
      motion: "drift",
      cursor: "default",
    },
    [st("I build things to find out if we should build them."), wk("w22-a"), now("Learning Swift. Slowly.")],
  ),
  // Draft: only visible to the owner and staff. Holds an unapproved colleague note.
  space(
    "p23",
    { ...T.editorial, palette: "moss" },
    [
      st("Fix the form people need on their worst day first."),
      portrait("p23"),
      wk("w23-a"),
      note("p12", "Corinne can hear a missing label from across the room.", false),
    ],
    { state: "draft" },
  ),
  // In review: submitted, waiting for a curator.
  space(
    "p24",
    { ...T.gallery, palette: "ember" },
    [
      st("Deleting things is underrated."),
      portrait("p24"),
      wk("w24-a"),
      why(
        "who-helped",
        'Theo, in 2014, who showed me the parts bin and said "this should be smaller". It took me nine years.',
        ["mixed-teams"],
      ),
    ],
    { state: "in_review" },
  ),
];

export const answerThemes: AnswerTheme[] = [
  { id: "room-to-say-no", name: "Room to say no" },
  { id: "mixed-teams", name: "People outside your lane" },
  { id: "the-hard-parts", name: "The hard parts" },
  { id: "say-the-specific-thing", name: "Saying the specific thing" },
];
