import { describe, expect, it } from 'bun:test';
import { createRequire } from 'node:module';
import { act, renderHook } from '@testing-library/react';
import useLocalStorageEsm from 'react-use-localstorage';

const require = createRequire(import.meta.url);
const cjsMod = require('react-use-localstorage') as {
  __esModule?: boolean;
  default: typeof useLocalStorageEsm;
};

describe('built package exports', () => {
  it('exposes valid ESM and CJS module exports', () => {
    expect(typeof useLocalStorageEsm).toBe('function');
    expect(cjsMod.__esModule).toBe(true);
    expect(typeof cjsMod.default).toBe('function');
  });

  const targets: Array<[string, typeof useLocalStorageEsm]> = [
    ['ESM (dist/index.js)', useLocalStorageEsm],
    ['CJS (dist/index.cjs)', cjsMod.default],
  ];

  for (const [label, useLocalStorage] of targets) {
    describe(label, () => {
      const KEY = 'dist-key';

      it('returns initial value and reads pre-existing localStorage value', () => {
        const { result: initialResult } = renderHook(() =>
          useLocalStorage(KEY, 'initial')
        );
        expect(initialResult.current[0]).toBe('initial');

        localStorage.setItem(KEY, 'persisted');
        const { result: persistedResult } = renderHook(() =>
          useLocalStorage(KEY, 'initial')
        );
        expect(persistedResult.current[0]).toBe('persisted');
      });

      it('updates state and localStorage via setValue', () => {
        const { result } = renderHook(() => useLocalStorage(KEY, 'initial'));

        act(() => {
          result.current[1]('updated');
        });

        expect(result.current[0]).toBe('updated');
        expect(localStorage.getItem(KEY)).toBe('updated');
      });

      it('syncs state on cross-tab storage events', () => {
        const { result } = renderHook(() => useLocalStorage(KEY, 'initial'));

        act(() => {
          localStorage.setItem(KEY, 'synced');
          window.dispatchEvent(
            new StorageEvent('storage', {
              key: KEY,
              newValue: 'synced',
            })
          );
        });

        expect(result.current[0]).toBe('synced');
      });
    });
  }
});
