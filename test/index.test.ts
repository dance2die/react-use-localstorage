import { describe, expect, it, spyOn } from 'bun:test';
import {
  act,
  type RenderHookOptions,
  renderHook,
} from '@testing-library/react';
import useLocalStorage from '../src/index';

interface TrackedProps {
  storageKey: string;
  initialValue?: string;
}

function renderTracked(
  storageKey: string,
  initialValue?: string,
  options?: Omit<RenderHookOptions<TrackedProps>, 'initialProps'>
) {
  const renderedValues: string[] = [];
  const hook = renderHook(
    (props: TrackedProps) => {
      const res = useLocalStorage(props.storageKey, props.initialValue);
      renderedValues.push(res[0]);
      return res;
    },
    {
      ...options,
      initialProps: { storageKey, initialValue },
    }
  );
  return { ...hook, renderedValues };
}

function dispatchStorage(init: StorageEventInit) {
  window.dispatchEvent(new StorageEvent('storage', init));
}

describe('useLocalStorage', (): void => {
  const KEY = 'key';
  const VALUE = {
    INITIAL: 'initial value',
    CHANGED: 'changed value',
    NONE: '',
  };

  describe('Setup', () => {
    it('Returns initial value without mutating localStorage', () => {
      const { result, renderedValues } = renderTracked(KEY, VALUE.INITIAL);

      expect(result.current[0]).toBe(VALUE.INITIAL);
      expect(renderedValues).toEqual([VALUE.INITIAL]);
      expect(localStorage.getItem(KEY)).toBeNull();
    });

    it('When no initial value is passed, returns an empty string', () => {
      const renderedValues: string[] = [];
      const { result } = renderHook(() => {
        const res = useLocalStorage(KEY);
        renderedValues.push(res[0]);
        return res;
      });

      expect(result.current[0]).toBe(VALUE.NONE);
      expect(renderedValues).toEqual([VALUE.NONE]);
      expect(localStorage.getItem(KEY)).toBeNull();
    });

    it('Returns existing value from localStorage on the first render without flashing initial value', () => {
      localStorage.setItem(KEY, VALUE.CHANGED);
      const { result, renderedValues } = renderTracked(KEY, VALUE.INITIAL);

      expect(result.current[0]).toBe(VALUE.CHANGED);
      expect(renderedValues).toEqual([VALUE.CHANGED]);
    });

    it('Returns a referentially stable setValue function per key', () => {
      const { result, rerender } = renderTracked(KEY, VALUE.INITIAL);
      const initialSetter = result.current[1];

      expect(typeof initialSetter).toBe('function');

      act(() => {
        initialSetter(VALUE.CHANGED);
      });
      expect(result.current[1]).toBe(initialSetter);

      rerender({ storageKey: 'other-key', initialValue: VALUE.INITIAL });
      expect(result.current[1]).not.toBe(initialSetter);
    });
  });

  it('Updates state and writes to localStorage synchronously when setValue() is called', () => {
    const { result, renderedValues } = renderTracked(KEY, VALUE.INITIAL);

    act(() => {
      result.current[1](VALUE.CHANGED);
      expect(localStorage.getItem(KEY)).toBe(VALUE.CHANGED);
    });

    expect(result.current[0]).toBe(VALUE.CHANGED);
    expect(renderedValues).toEqual([VALUE.INITIAL, VALUE.CHANGED]);
  });

  it('Supports consecutive updates both across separate acts and within a single act', () => {
    const { result, renderedValues } = renderTracked(KEY, VALUE.INITIAL);

    act(() => {
      result.current[1]('first');
    });
    expect(result.current[0]).toBe('first');
    expect(localStorage.getItem(KEY)).toBe('first');

    act(() => {
      result.current[1]('second');
    });
    expect(result.current[0]).toBe('second');
    expect(localStorage.getItem(KEY)).toBe('second');

    act(() => {
      result.current[1]('third');
      result.current[1]('fourth');
    });
    expect(result.current[0]).toBe('fourth');
    expect(localStorage.getItem(KEY)).toBe('fourth');
    expect(renderedValues).toEqual([
      VALUE.INITIAL,
      'first',
      'second',
      'fourth',
    ]);
  });

  it('Preserves empty string "" even when initialValue is non-empty', () => {
    const { result, unmount } = renderTracked(KEY, VALUE.INITIAL);

    act(() => {
      result.current[1]('');
    });
    expect(result.current[0]).toBe('');
    expect(localStorage.getItem(KEY)).toBe('');

    unmount();

    const remounted = renderTracked(KEY, VALUE.INITIAL);
    expect(remounted.result.current[0]).toBe('');
    expect(remounted.renderedValues).toEqual(['']);

    act(() => {
      localStorage.setItem(KEY, VALUE.CHANGED);
      dispatchStorage({
        key: KEY,
        newValue: VALUE.CHANGED,
        storageArea: window.localStorage,
      });
    });
    expect(remounted.result.current[0]).toBe(VALUE.CHANGED);

    act(() => {
      localStorage.setItem(KEY, '');
      dispatchStorage({
        key: KEY,
        newValue: '',
        storageArea: window.localStorage,
      });
    });
    expect(remounted.result.current[0]).toBe('');
    expect(remounted.renderedValues).toEqual(['', VALUE.CHANGED, '']);
  });

  it('Syncs value when localStorage is updated or removed externally on re-render', () => {
    const { result, rerender, renderedValues } = renderTracked(
      KEY,
      VALUE.INITIAL
    );

    localStorage.setItem(KEY, VALUE.CHANGED);
    rerender({ storageKey: KEY, initialValue: VALUE.INITIAL });
    expect(result.current[0]).toBe(VALUE.CHANGED);

    localStorage.removeItem(KEY);
    rerender({ storageKey: KEY, initialValue: VALUE.INITIAL });
    expect(result.current[0]).toBe(VALUE.INITIAL);
    expect(renderedValues).toEqual([
      VALUE.INITIAL,
      VALUE.INITIAL,
      VALUE.CHANGED,
      VALUE.CHANGED,
      VALUE.INITIAL,
    ]);
  });

  it('Syncs value on matching storage event in a single render without intermediate flash', () => {
    const { result, renderedValues } = renderTracked(KEY, VALUE.INITIAL);

    act(() => {
      localStorage.setItem(KEY, VALUE.CHANGED);
      dispatchStorage({
        key: KEY,
        newValue: VALUE.CHANGED,
        storageArea: window.localStorage,
      });
    });

    expect(result.current[0]).toBe(VALUE.CHANGED);
    expect(renderedValues).toEqual([VALUE.INITIAL, VALUE.CHANGED]);
  });

  it('Ignores storage events for a different key with zero extra renders', () => {
    const { result, renderedValues } = renderTracked(KEY, VALUE.INITIAL);

    act(() => {
      localStorage.setItem('other-key', VALUE.CHANGED);
      dispatchStorage({
        key: 'other-key',
        newValue: VALUE.CHANGED,
        storageArea: window.localStorage,
      });
    });

    expect(result.current[0]).toBe(VALUE.INITIAL);
    expect(renderedValues).toEqual([VALUE.INITIAL]);
  });

  it('Ignores storage events from sessionStorage with zero extra renders', () => {
    const { result, renderedValues } = renderTracked(KEY, VALUE.INITIAL);

    act(() => {
      sessionStorage.setItem(KEY, VALUE.CHANGED);
      dispatchStorage({
        key: KEY,
        newValue: VALUE.CHANGED,
        storageArea: window.sessionStorage,
      });
    });

    expect(result.current[0]).toBe(VALUE.INITIAL);
    expect(renderedValues).toEqual([VALUE.INITIAL]);
  });

  it('Ignores storage events with the same newValue (zero extra renders)', () => {
    localStorage.setItem(KEY, VALUE.CHANGED);
    const { result, renderedValues } = renderTracked(KEY, VALUE.INITIAL);

    act(() => {
      dispatchStorage({
        key: KEY,
        newValue: VALUE.CHANGED,
        storageArea: window.localStorage,
      });
    });

    expect(result.current[0]).toBe(VALUE.CHANGED);
    expect(renderedValues).toEqual([VALUE.CHANGED]);
  });

  it('Resets to initial value when storage event has newValue null (single render)', () => {
    localStorage.setItem(KEY, VALUE.CHANGED);
    const { result, renderedValues } = renderTracked(KEY, VALUE.INITIAL);

    act(() => {
      localStorage.removeItem(KEY);
      dispatchStorage({
        key: KEY,
        newValue: null,
        storageArea: window.localStorage,
      });
    });

    expect(result.current[0]).toBe(VALUE.INITIAL);
    expect(renderedValues).toEqual([VALUE.CHANGED, VALUE.INITIAL]);
  });

  it('Resets to initial value on cross-tab localStorage.clear() (key: null)', () => {
    localStorage.setItem(KEY, VALUE.CHANGED);
    const { result, renderedValues } = renderTracked(KEY, VALUE.INITIAL);

    act(() => {
      localStorage.clear();
      dispatchStorage({
        key: null,
        newValue: null,
        storageArea: window.localStorage,
      });
    });

    expect(result.current[0]).toBe(VALUE.INITIAL);
    expect(renderedValues).toEqual([VALUE.CHANGED, VALUE.INITIAL]);
  });

  it('Updates storage listener and value when key or initialValue props change dynamically', () => {
    localStorage.setItem('k2', 'persisted-2');
    const keyHook = renderTracked('k1', 'default-1');
    expect(keyHook.result.current[0]).toBe('default-1');

    keyHook.rerender({ storageKey: 'k2', initialValue: 'default-1' });
    expect(keyHook.result.current[0]).toBe('persisted-2');

    act(() => {
      localStorage.setItem('k1', 'ignored-1');
      dispatchStorage({
        key: 'k1',
        newValue: 'ignored-1',
        storageArea: window.localStorage,
      });
    });
    expect(keyHook.result.current[0]).toBe('persisted-2');

    act(() => {
      localStorage.setItem('k2', 'updated-2');
      dispatchStorage({
        key: 'k2',
        newValue: 'updated-2',
        storageArea: window.localStorage,
      });
    });
    expect(keyHook.result.current[0]).toBe('updated-2');

    localStorage.setItem('dyn-init', 'saved');
    const initHook = renderTracked('dyn-init', 'a');
    expect(initHook.result.current[0]).toBe('saved');

    initHook.rerender({ storageKey: 'dyn-init', initialValue: 'b' });
    const countBeforeClear = initHook.renderedValues.length;

    act(() => {
      localStorage.removeItem('dyn-init');
      dispatchStorage({
        key: 'dyn-init',
        newValue: null,
        storageArea: window.localStorage,
      });
    });

    expect(initHook.result.current[0]).toBe('b');
    expect(initHook.renderedValues.slice(countBeforeClear)).toEqual(['b']);
  });

  it('Removes the exact added storage listener on unmount, swaps listeners cleanly on value updates, and ignores events after unmount', () => {
    const addSpy = spyOn(window, 'addEventListener');
    const removeSpy = spyOn(window, 'removeEventListener');

    try {
      const { result, unmount, renderedValues } = renderTracked(
        KEY,
        VALUE.INITIAL
      );

      const getStorageCalls = (spy: typeof addSpy) =>
        spy.mock.calls.filter(([type]) => type === 'storage');

      expect(getStorageCalls(addSpy)).toHaveLength(1);
      const firstHandler = getStorageCalls(addSpy)[0]?.[1];
      expect(typeof firstHandler).toBe('function');

      act(() => {
        result.current[1](VALUE.CHANGED);
      });

      expect(getStorageCalls(removeSpy)).toHaveLength(1);
      expect(getStorageCalls(removeSpy)[0]?.[1]).toBe(firstHandler);
      expect(getStorageCalls(addSpy)).toHaveLength(2);
      const secondHandler = getStorageCalls(addSpy)[1]?.[1];
      expect(typeof secondHandler).toBe('function');
      expect(secondHandler).not.toBe(firstHandler);

      unmount();

      expect(getStorageCalls(removeSpy)).toHaveLength(2);
      expect(getStorageCalls(removeSpy)[1]?.[1]).toBe(secondHandler);

      const countAtUnmount = renderedValues.length;
      act(() => {
        localStorage.setItem(KEY, 'after-unmount');
        dispatchStorage({
          key: KEY,
          newValue: 'after-unmount',
          storageArea: window.localStorage,
        });
      });

      expect(renderedValues).toHaveLength(countAtUnmount);
    } finally {
      addSpy.mockRestore();
      removeSpy.mockRestore();
    }
  });

  it('Persists across unmount/remount and isolates/syncs multiple hook instances', () => {
    const first = renderTracked(KEY, VALUE.INITIAL);
    act(() => {
      first.result.current[1](VALUE.CHANGED);
    });
    first.unmount();

    const remounted = renderTracked(KEY, VALUE.INITIAL);
    expect(remounted.renderedValues).toEqual([VALUE.CHANGED]);

    const other = renderTracked('other-key', 'other-initial');
    expect(other.result.current[0]).toBe('other-initial');

    const twin = renderTracked(KEY, VALUE.INITIAL);
    act(() => {
      localStorage.setItem(KEY, 'shared-update');
      dispatchStorage({
        key: KEY,
        newValue: 'shared-update',
        storageArea: window.localStorage,
      });
    });

    expect(remounted.result.current[0]).toBe('shared-update');
    expect(twin.result.current[0]).toBe('shared-update');
    expect(other.result.current[0]).toBe('other-initial');
  });

  it('Does not corrupt React state if localStorage.setItem throws (e.g., QuotaExceededError)', () => {
    const { result, renderedValues } = renderTracked(KEY, VALUE.INITIAL);
    const originalDescriptor = Object.getOwnPropertyDescriptor(
      window,
      'localStorage'
    );
    const originalStorage = window.localStorage;
    const throwingStorage = new Proxy(originalStorage, {
      get(target, prop) {
        if (prop === 'setItem') {
          return () => {
            throw new DOMException('Quota exceeded', 'QuotaExceededError');
          };
        }
        const value = Reflect.get(target, prop);
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });

    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get: () => throwingStorage,
    });

    try {
      expect(() => {
        act(() => {
          result.current[1](VALUE.CHANGED);
        });
      }).toThrow('Quota exceeded');

      expect(result.current[0]).toBe(VALUE.INITIAL);
      expect(renderedValues).toEqual([VALUE.INITIAL]);
    } finally {
      if (originalDescriptor) {
        Object.defineProperty(window, 'localStorage', originalDescriptor);
      }
    }
  });

  it('Works cleanly under React.StrictMode', () => {
    localStorage.setItem(KEY, 'strict-initial');
    const addSpy = spyOn(window, 'addEventListener');
    const removeSpy = spyOn(window, 'removeEventListener');

    try {
      const { result, unmount, renderedValues } = renderTracked(
        KEY,
        VALUE.INITIAL,
        { reactStrictMode: true }
      );

      expect(result.current[0]).toBe('strict-initial');
      expect(renderedValues).toEqual(['strict-initial', 'strict-initial']);

      act(() => {
        result.current[1]('strict-updated');
      });
      expect(result.current[0]).toBe('strict-updated');
      expect(localStorage.getItem(KEY)).toBe('strict-updated');

      act(() => {
        localStorage.setItem(KEY, 'strict-event');
        dispatchStorage({
          key: KEY,
          newValue: 'strict-event',
          storageArea: window.localStorage,
        });
      });
      expect(result.current[0]).toBe('strict-event');

      unmount();
      const addedStorage = addSpy.mock.calls.filter(([t]) => t === 'storage');
      const removedStorage = removeSpy.mock.calls.filter(
        ([t]) => t === 'storage'
      );
      expect(removedStorage).toHaveLength(addedStorage.length);
    } finally {
      addSpy.mockRestore();
      removeSpy.mockRestore();
    }
  });
});
