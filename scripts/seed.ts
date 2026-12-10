/**
 * Validates scripts/seed/source.ts and writes data/seed/*.json.
 * Usage: npm run seed
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { checkSeed } from "./seed/checks";
import { seedSql } from "./seed/sql";
import * as source from "./seed/source";

const OUT = path.join(process.cwd(), "data", "seed");

async function main() {
  const set = {
    people: source.people,
    spaces: source.spaces,
    works: source.works,
    media: source.media,
    answerThemes: source.answerThemes,
  };
  const errors = checkSeed(set);
  if (errors.length) {
    console.error(`Seed is invalid (${errors.length} problems):\n  ${errors.join("\n  ")}`);
    process.exit(1);
  }
  await mkdir(OUT, { recursive: true });
  const files: [string, unknown][] = [
    ["people.json", set.people],
    ["spaces.json", set.spaces],
    ["works.json", set.works],
    ["media.json", set.media],
    ["answer-themes.json", set.answerThemes],
  ];
  for (const [name, data] of files) await writeFile(path.join(OUT, name), JSON.stringify(data, null, 2) + "\n");
  const sqlDir = path.join(process.cwd(), "supabase", "seed");
  await mkdir(sqlDir, { recursive: true });
  await writeFile(path.join(sqlDir, "seed.sql"), seedSql(set));
  console.log(
    `Wrote ${set.people.length} people, ${set.spaces.length} spaces, ${set.works.length} works, ${set.media.length} media to data/seed/ and supabase/seed/seed.sql`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
