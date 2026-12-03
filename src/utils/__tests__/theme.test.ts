import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  nextTheme,
  readStoredTheme,
  resolvePrimary,
  resolveSecondary,
  resolveTheme,
  storePrimary,
  storeSecondary,
  storeTheme,
  themeScript,
} from '../theme';

type SystemQuery = {
  matches: boolean;
  listeners: Array<() => void>;
};

// jsdom has no matchMedia; this is the browser boundary.
const stubSystem = (isDark: boolean) => {
  const query: SystemQuery = { matches: isDark, listeners: [] };
  vi.stubGlobal('matchMedia', () => ({
    get matches() {
      return query.matches;
    },
    addEventListener: (_: string, listener: () => void) =>
      query.listeners.push(listener),
  }));
  return {
    change: (nextIsDark: boolean) => {
      query.matches = nextIsDark;
      query.listeners.forEach(listener => listener());
    },
  };
};

const runScript = () => new Function(themeScript)();
const attribute = (name = 'data-theme') =>
  document.documentElement.getAttribute(name);

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
  document.documentElement.removeAttribute('data-primary');
  document.documentElement.removeAttribute('data-secondary');
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('resolveTheme', () => {
  it('should use the stored choice even when it differs from the system', () => {
    expect(resolveTheme({ stored: 'dark', isSystemDark: false })).toBe('dark');
    expect(resolveTheme({ stored: 'light', isSystemDark: true })).toBe('light');
  });

  it('should follow the system when nothing is stored', () => {
    expect(resolveTheme({ stored: null, isSystemDark: true })).toBe('dark');
    expect(resolveTheme({ stored: null, isSystemDark: false })).toBe('light');
  });

  it('should ignore a stored value that is not a theme', () => {
    expect(resolveTheme({ stored: 'blue', isSystemDark: true })).toBe('dark');
  });
});

describe('nextTheme', () => {
  it('should flip between light and dark', () => {
    expect(nextTheme('light')).toBe('dark');
    expect(nextTheme('dark')).toBe('light');
  });
});

describe('stored theme', () => {
  it('should read back what was stored under tt-theme', () => {
    storeTheme('dark');

    expect(localStorage.getItem('tt-theme')).toBe('dark');
    expect(readStoredTheme()).toBe('dark');
  });

  it('should return null when nothing is stored', () => {
    expect(readStoredTheme()).toBeNull();
  });

  it('should not throw when the browser blocks storage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });

    expect(readStoredTheme()).toBeNull();
    expect(() => storeTheme('dark')).not.toThrow();
  });
});

describe('themeScript', () => {
  it('should set the stored theme even when the system is light', () => {
    stubSystem(false);
    localStorage.setItem('tt-theme', 'dark');

    runScript();

    expect(attribute()).toBe('dark');
  });

  it('should follow a dark system when nothing is stored', () => {
    stubSystem(true);

    runScript();

    expect(attribute()).toBe('dark');
  });

  it('should follow a light system when nothing is stored', () => {
    stubSystem(false);

    runScript();

    expect(attribute()).toBe('light');
  });

  it('should fall back to the system when storage is blocked', () => {
    stubSystem(true);
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });

    runScript();

    expect(attribute()).toBe('dark');
  });

  it('should follow a system change while no choice is stored', () => {
    const system = stubSystem(false);
    runScript();

    system.change(true);

    expect(attribute()).toBe('dark');
  });

  it('should keep a stored choice when the system changes', () => {
    const system = stubSystem(false);
    localStorage.setItem('tt-theme', 'light');
    runScript();

    system.change(true);

    expect(attribute()).toBe('light');
  });
});

describe('palette colors', () => {
  it('should keep a color of its role', () => {
    expect(resolvePrimary('blue')).toBe('blue');
    expect(resolveSecondary('yellow')).toBe('yellow');
  });

  it('should fall back to the default for a missing or foreign color', () => {
    expect(resolvePrimary(null)).toBe('orange');
    expect(resolvePrimary('neutral')).toBe('orange');
    expect(resolveSecondary('orange')).toBe('neutral');
  });

  it('should store each color under its own key', () => {
    storePrimary('yellow');
    storeSecondary('blue');

    expect(localStorage.getItem('tt-primary')).toBe('yellow');
    expect(localStorage.getItem('tt-secondary')).toBe('blue');
  });

  it('should not throw when the browser blocks storage', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });

    expect(() => storePrimary('blue')).not.toThrow();
    expect(() => storeSecondary('blue')).not.toThrow();
  });
});

describe('themeScript palette', () => {
  it('should set the stored primary and secondary colors', () => {
    stubSystem(false);
    localStorage.setItem('tt-primary', 'blue');
    localStorage.setItem('tt-secondary', 'yellow');

    runScript();

    expect(attribute('data-primary')).toBe('blue');
    expect(attribute('data-secondary')).toBe('yellow');
  });

  it('should fall back to orange and neutral when nothing is stored', () => {
    stubSystem(false);

    runScript();

    expect(attribute('data-primary')).toBe('orange');
    expect(attribute('data-secondary')).toBe('neutral');
  });

  it('should ignore a stored value that is not a color of that role', () => {
    stubSystem(false);
    localStorage.setItem('tt-primary', 'neutral');
    localStorage.setItem('tt-secondary', 'red');

    runScript();

    expect(attribute('data-primary')).toBe('orange');
    expect(attribute('data-secondary')).toBe('neutral');
  });

  it('should fall back to the defaults when storage is blocked', () => {
    stubSystem(false);
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });

    runScript();

    expect(attribute('data-primary')).toBe('orange');
    expect(attribute('data-secondary')).toBe('neutral');
  });
});
