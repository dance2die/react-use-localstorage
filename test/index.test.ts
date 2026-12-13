import { describe, expect, it, spyOn } from 'bun:test';
import { act, renderHook } from '@testing-library/react';
import useLocalStorage from '../src/index';

describe('useLocalStorage', (): void => {
  const KEY = 'key';
  const VALUE = {
    INITIAL: 'initial value',
    CHANGED: 'changed value',
    NONE: '',
  };

  describe('Setup', () => {
    it('Returns initial value', () => {
      const { result } = renderHook(() => useLocalStorage(KEY, VALUE.INITIAL));
      expect(result.current[0]).toBe(VALUE.INITIAL);
    });

    it('When no initial value is passed, returns an empty string', () => {
      const { result } = renderHook(() => useLocalStorage(KEY));
      expect(result.current[0]).toBe(VALUE.NONE);
    });

    it('Returns existing value from localStorage instead of initial value', () => {
      localStorage.setItem(KEY, VALUE.CHANGED);
      const { result } = renderHook(() => useLocalStorage(KEY, VALUE.INITIAL));
      expect(result.current[0]).toBe(VALUE.CHANGED);
    });

    it('Returns setValue function', () => {
      const { result } = renderHook(() => useLocalStorage(KEY, VALUE.INITIAL));
      expect(typeof result.current[1]).toBe('function');
    });
  });

  it('When `setValue()` is called, the `value` updates', () => {
    const { result } = renderHook(() => useLocalStorage(KEY, VALUE.INITIAL));

    act(() => {
      result.current[1](VALUE.CHANGED);
    });

    expect(result.current[0]).toBe(VALUE.CHANGED);
  });

  it('When `value` changes, `localStorage` is updated', () => {
    const { result } = renderHook(() => useLocalStorage(KEY, VALUE.INITIAL));

    act(() => {
      result.current[1](VALUE.CHANGED);
    });

    expect(localStorage.getItem(KEY)).toBe(VALUE.CHANGED);
  });

  it('Supports consecutive updates via setValue()', () => {
    const { result } = renderHook(() => useLocalStorage(KEY, VALUE.INITIAL));

    act(() => {
      result.current[1]('first');
    });
    act(() => {
      result.current[1]('second');
    });

    expect(result.current[0]).toBe('second');
    expect(localStorage.getItem(KEY)).toBe('second');
  });

  it('Syncs `value` when localStorage is updated externally and component re-renders', () => {
    const { result, rerender } = renderHook(() =>
      useLocalStorage(KEY, VALUE.INITIAL)
    );

    localStorage.setItem(KEY, VALUE.CHANGED);
    act(() => {
      rerender();
    });

    expect(result.current[0]).toBe(VALUE.CHANGED);
  });

  it('Falls back to initial value when localStorage item is removed externally and component re-renders', () => {
    localStorage.setItem(KEY, VALUE.CHANGED);
    const { result, rerender } = renderHook(() =>
      useLocalStorage(KEY, VALUE.INITIAL)
    );
    expect(result.current[0]).toBe(VALUE.CHANGED);

    localStorage.removeItem(KEY);
    act(() => {
      rerender();
    });

    expect(result.current[0]).toBe(VALUE.INITIAL);
  });

  it('Syncs `value` when a `storage` event fires for the same key', () => {
    const { result } = renderHook(() => useLocalStorage(KEY, VALUE.INITIAL));

    act(() => {
      localStorage.setItem(KEY, VALUE.CHANGED);
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: KEY,
          newValue: VALUE.CHANGED,
        })
      );
    });

    expect(result.current[0]).toBe(VALUE.CHANGED);
  });

  it('Ignores `storage` events for a different key', () => {
    const { result } = renderHook(() => useLocalStorage(KEY, VALUE.INITIAL));

    act(() => {
      localStorage.setItem('other-key', VALUE.CHANGED);
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: 'other-key',
          newValue: VALUE.CHANGED,
        })
      );
    });

    expect(result.current[0]).toBe(VALUE.INITIAL);
  });

  it('Falls back to initial value when a `storage` event has newValue null', () => {
    localStorage.setItem(KEY, VALUE.CHANGED);
    const { result } = renderHook(() => useLocalStorage(KEY, VALUE.INITIAL));
    expect(result.current[0]).toBe(VALUE.CHANGED);

    act(() => {
      localStorage.removeItem(KEY);
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: KEY,
          newValue: null,
        })
      );
    });

    expect(result.current[0]).toBe(VALUE.INITIAL);
  });

  it('Removes the `storage` event listener on unmount', () => {
    const removeSpy = spyOn(window, 'removeEventListener');
    const { unmount } = renderHook(() => useLocalStorage(KEY, VALUE.INITIAL));

    unmount();

    expect(removeSpy).toHaveBeenCalledWith('storage', expect.any(Function));
    removeSpy.mockRestore();
  });
});
