import { describe, expect, it } from '@jest/globals';
import { isPrivateProjectId } from './project-visibility';

describe('isPrivateProjectId', () => {
  it('hides luminiscape regardless of case or surrounding space', () => {
    expect(isPrivateProjectId('luminiscape')).toBe(true);
    expect(isPrivateProjectId('LuminiScape')).toBe(true);
    expect(isPrivateProjectId(' luminiscape ')).toBe(true);
  });

  it('keeps public project slugs visible', () => {
    expect(isPrivateProjectId('portfolio3')).toBe(false);
    expect(isPrivateProjectId('purple-flair')).toBe(false);
    expect(isPrivateProjectId('')).toBe(false);
    expect(isPrivateProjectId(null)).toBe(false);
    expect(isPrivateProjectId(undefined)).toBe(false);
  });
});
