import { afterEach, describe, expect, it, vi } from 'vitest';
import { saveFile } from '../save-file';

// Saving a file the browser made: a temporary link with the file name, clicked once.

afterEach(() => {
  vi.restoreAllMocks();
});

describe('saveFile', () => {
  it('should download the blob under the given name through a temporary link', () => {
    const url = 'blob:file-1';
    const createObjectURL = vi.fn(() => url);
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL });
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    saveFile(new Blob(['a,b']), 'toptop-items.csv');

    const link = click.mock.contexts[0] as HTMLAnchorElement;
    expect(link.download).toBe('toptop-items.csv');
    expect(link.href).toBe(url);
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });
});
