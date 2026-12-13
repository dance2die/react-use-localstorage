import { describe, expect, it } from 'bun:test';
import { createRequire } from 'node:module';
import { act, renderHook } from '@testing-library/react';
import useLocalStorageEsm from 'react-use-localstorage';

type HookFn = typeof useLocalStorageEsm;

interface CjsModuleShape {
  __esModule?: boolean;
  default: HookFn;
}

function assertCjsModule(mod: unknown): CjsModuleShape {
  if (
    typeof mod !== 'object' ||
    mod === null ||
    !('default' in mod) ||
    typeof (mod as { default: unknown }).default !== 'function'
  ) {
    throw new Error('Expected CJS module with callable default export');
  }
  return mod as CjsModuleShape;
}

const require = createRequire(import.meta.url);
const cjsRaw: unknown = require('react-use-localstorage');
const cjsMod = assertCjsModule(cjsRaw);

describe('built package exports', () => {
  it('resolves distinct ESM and CJS entrypoints', () => {
    const esmPath = import.meta
      .resolve('react-use-localstorage')
      .replace(/\\/g, '/');
    const cjsPath = require
      .resolve('react-use-localstorage')
      .replace(/\\/g, '/');

    expect(esmPath.endsWith('/dist/index.js')).toBe(true);
    expect(cjsPath.endsWith('/dist/index.cjs')).toBe(true);
    expect(typeof useLocalStorageEsm).toBe('function');
    expect(cjsMod.__esModule).toBe(true);
    expect(Object.keys(cjsMod)).toEqual(['default']);
    expect(typeof cjsMod.default).toBe('function');
    expect(useLocalStorageEsm).not.toBe(cjsMod.default);
  });

  const targets: Array<[string, HookFn]> = [
    ['ESM (dist/index.js)', useLocalStorageEsm],
    ['CJS (dist/index.cjs)', cjsMod.default],
  ];

  for (const [label, useLocalStorage] of targets) {
    describe(label, () => {
      const KEY = 'dist-key';

      it('returns initial value when localStorage is empty', () => {
        const { result } = renderHook(() => useLocalStorage(KEY, 'initial'));
        expect(result.current[0]).toBe('initial');
      });

      it('reads pre-existing localStorage value on mount', () => {
        localStorage.setItem(KEY, 'persisted');
        const { result } = renderHook(() => useLocalStorage(KEY, 'initial'));
        expect(result.current[0]).toBe('persisted');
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
              storageArea: window.localStorage,
            })
          );
        });

        expect(result.current[0]).toBe('synced');
      });
    });
  }
});
