import { afterEach, describe, expect, it, vi } from 'vitest';
import { createToastStore } from '../toast';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('toast store', () => {
  it('should add a toast with its message and variant and return its id', () => {
    const store = createToastStore();

    const id = store.add({ message: 'Saved', variant: 'success' });

    expect(store.getSnapshot()).toEqual([
      { id, message: 'Saved', variant: 'success', persistent: false },
    ]);
  });

  it('should keep the toasts in the order they were added', () => {
    const store = createToastStore();

    store.add({ message: 'First', variant: 'info' });
    store.add({ message: 'Second', variant: 'warning' });

    expect(store.getSnapshot().map(toast => toast.message)).toEqual([
      'First',
      'Second',
    ]);
  });

  it('should give every toast its own id', () => {
    const store = createToastStore();

    const first = store.add({ message: 'One', variant: 'info' });
    const second = store.add({ message: 'Two', variant: 'info' });

    expect(first).not.toBe(second);
  });

  it('should make an error toast persistent even when it is not asked to be', () => {
    const store = createToastStore();

    store.add({ message: 'Could not save', variant: 'error' });

    expect(store.getSnapshot()[0]).toMatchObject({ persistent: true });
  });

  it('should keep a persistent toast persistent when it is asked to be', () => {
    const store = createToastStore();

    store.add({
      message: 'Check your shop',
      variant: 'warning',
      persistent: true,
    });

    expect(store.getSnapshot()[0]).toMatchObject({ persistent: true });
  });

  it('should remove only the toast with the id it is given', () => {
    const store = createToastStore();
    const keep = store.add({ message: 'Keep', variant: 'info' });
    const drop = store.add({ message: 'Drop', variant: 'info' });

    store.remove(drop);

    expect(store.getSnapshot().map(toast => toast.id)).toEqual([keep]);
  });

  it('should do nothing when removing an id that is not there', () => {
    const store = createToastStore();
    store.add({ message: 'Keep', variant: 'info' });
    const before = store.getSnapshot();
    const listener = vi.fn();
    store.subscribe(listener);

    store.remove('missing');

    expect(store.getSnapshot()).toBe(before);
    expect(listener).not.toHaveBeenCalled();
  });

  it('should empty the list when it is cleared', () => {
    const store = createToastStore();
    store.add({ message: 'One', variant: 'info' });
    store.add({ message: 'Two', variant: 'info' });

    store.clear();

    expect(store.getSnapshot()).toEqual([]);
  });

  it('should return a new list after a change, so subscribers can see it', () => {
    const store = createToastStore();
    const before = store.getSnapshot();

    store.add({ message: 'Saved', variant: 'success' });

    expect(store.getSnapshot()).not.toBe(before);
  });

  it('should tell subscribers about each change', () => {
    const store = createToastStore();
    const listener = vi.fn();
    store.subscribe(listener);

    const id = store.add({ message: 'Saved', variant: 'success' });
    store.remove(id);

    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('should stop telling a subscriber once it has unsubscribed', () => {
    const store = createToastStore();
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);

    unsubscribe();
    store.add({ message: 'Saved', variant: 'success' });

    expect(listener).not.toHaveBeenCalled();
  });

  it('should start empty on the server snapshot', () => {
    const store = createToastStore();
    store.add({ message: 'Saved', variant: 'success' });

    expect(store.getServerSnapshot()).toEqual([]);
  });
});
