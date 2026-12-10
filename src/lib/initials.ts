/** Two letters for a mark or a stand-in portrait. Works for any script. */
export function initialsOf(name: string): string {
  const parts = name
    .replace(/\(.*?\)/g, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const pick = (p: string) => Array.from(p)[0] ?? "";
  if (parts.length === 1) return Array.from(parts[0]).slice(0, 2).join("").toUpperCase();
  return (pick(parts[0]) + pick(parts[parts.length - 1])).toUpperCase();
}
