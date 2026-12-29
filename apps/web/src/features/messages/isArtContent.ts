const ART_CHARACTER = /\p{Extended_Pictographic}|[←-⯿]|[#@*+=~^|\\/_\-.:]/u;
const VARIATION_SELECTOR = /[︀-️‍]/u;
const MIN_LINES = 2;
const MIN_LONGEST_LINE = 8;
const MIN_ART_RATIO = 0.6;

function visibleCharacters(text: string): string[] {
  return Array.from(text).filter(
    (character) => !/\s/.test(character) && !VARIATION_SELECTOR.test(character),
  );
}

export function isArtContent(content: string): boolean {
  if (content.trimStart().startsWith('```')) {
    return false;
  }

  const lines = content.split('\n');
  if (lines.length < MIN_LINES) {
    return false;
  }

  const longestLine = lines.reduce(
    (longest, line) => Math.max(longest, Array.from(line).length),
    0,
  );
  if (longestLine < MIN_LONGEST_LINE) {
    return false;
  }

  const characters = visibleCharacters(content);
  if (characters.length === 0) {
    return false;
  }

  const artCharacters = characters.filter((character) => ART_CHARACTER.test(character)).length;

  return artCharacters / characters.length >= MIN_ART_RATIO;
}
