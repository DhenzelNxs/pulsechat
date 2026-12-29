import { describe, expect, it } from 'vitest';
import { isArtContent } from '../../src/features/messages/isArtContent';

const emojiArt = [
  '⬜⬜🟪🟪🟪🟪⬜⬜',
  '⬜🟪🟪🟨🟨🟪🟪⬜',
  '🟪🟪🟨🟨🟨🟨🟪🟪',
  '⬜🟪🟪🟨🟨🟪🟪⬜',
].join('\n');

const blockArt = ['████▓▓▒▒░░', '██▓▓▒▒░░  ', '▓▓▒▒░░    '].join('\n');

describe('isArtContent', () => {
  it('detects emoji grid art', () => {
    expect(isArtContent(emojiArt)).toBe(true);
  });

  it('detects block drawing art', () => {
    expect(isArtContent(blockArt)).toBe(true);
  });

  it('ignores a single line, however arty', () => {
    expect(isArtContent('⬜🟪🟪🟨🟨🟪🟪⬜')).toBe(false);
  });

  it('ignores ordinary multi-line prose', () => {
    expect(isArtContent('oi, tudo bem?\nconsegue olhar o deploy hoje?')).toBe(false);
  });

  it('ignores prose that merely contains emoji', () => {
    expect(isArtContent('deploy feito 🎉\nagora é só monitorar 👀')).toBe(false);
  });

  it('leaves fenced code blocks to the markdown renderer', () => {
    expect(isArtContent('```js\nconst a = 1 + 2;\n```')).toBe(false);
  });

  it('ignores short art-ish lines', () => {
    expect(isArtContent('---\n***')).toBe(false);
  });
});
