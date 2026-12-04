import { describe, expect, it } from 'vitest';
import { LEVELS, levelOf } from './stress';

describe('stress levels', () => {
  it('names the four bands at their edges', () => {
    expect(levelOf(0)).toBe(0);
    expect(levelOf(29)).toBe(0);
    expect(levelOf(30)).toBe(1);
    expect(levelOf(54)).toBe(1);
    expect(levelOf(55)).toBe(2);
    expect(levelOf(74)).toBe(2);
    expect(levelOf(75)).toBe(3);
    expect(levelOf(100)).toBe(3);
  });

  it('has a label for every band', () => {
    expect(LEVELS).toEqual(['Relaxed', 'Normal', 'Raised', 'High']);
  });
});
