import { describe, expect, it } from 'vitest';
import { missingKeys, withFallback } from '../messages';

const english = {
  Shell: { openMenu: 'Open menu', askAi: 'AI Assistant' },
  Home: { title: 'Overview' },
};

describe('withFallback', () => {
  it('should keep the strings of the active catalog', () => {
    const vietnamese = {
      Shell: { openMenu: 'Mở menu', askAi: 'Trợ lý AI' },
      Home: { title: 'Tổng quan' },
    };

    expect(withFallback(vietnamese, english)).toEqual(vietnamese);
  });

  it('should fill nested keys the active catalog lacks from the fallback', () => {
    const vietnamese = { Shell: { openMenu: 'Mở menu' } };

    expect(withFallback(vietnamese, english)).toEqual({
      Shell: { openMenu: 'Mở menu', askAi: 'AI Assistant' },
      Home: { title: 'Overview' },
    });
  });

  it('should not change its inputs', () => {
    const vietnamese = { Shell: { openMenu: 'Mở menu' } };

    withFallback(vietnamese, english);

    expect(vietnamese).toEqual({ Shell: { openMenu: 'Mở menu' } });
    expect(english.Shell).toEqual({
      openMenu: 'Open menu',
      askAi: 'AI Assistant',
    });
  });
});

describe('missingKeys', () => {
  it('should list the nested key paths the active catalog lacks', () => {
    expect(missingKeys({ Shell: { openMenu: 'Mở menu' } }, english)).toEqual([
      'Shell.askAi',
      'Home.title',
    ]);
  });

  it('should list nothing when the active catalog is complete', () => {
    expect(
      missingKeys(
        {
          Shell: { openMenu: 'Mở menu', askAi: 'Trợ lý AI' },
          Home: { title: 'Tổng quan' },
        },
        english,
      ),
    ).toEqual([]);
  });
});
