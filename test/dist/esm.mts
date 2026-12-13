import type { Dispatch } from 'react';
import useLocalStorage from 'react-use-localstorage';

type Expect<T extends true> = T;
type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
    ? true
    : false;

export type HookSignatureCheck = Expect<
  Equal<
    typeof useLocalStorage,
    (key: string, initialValue?: string) => [string, Dispatch<string>]
  >
>;

export function useVerifyEsmTypes(): [
  [string, Dispatch<string>],
  [string, Dispatch<string>],
] {
  const withInitial = useLocalStorage('key', 'initial');
  const withoutInitial = useLocalStorage('key');

  const [, setItem] = withInitial;
  setItem('ok');

  // @ts-expect-error key is required
  useLocalStorage();
  // @ts-expect-error takes at most 2 arguments
  useLocalStorage('key', 'initial', 'extra');
  // @ts-expect-error key must be a string
  useLocalStorage(123);
  // @ts-expect-error initialValue must be a string
  useLocalStorage('key', 123);
  // @ts-expect-error setItem expects a string
  setItem(123);
  // @ts-expect-error setItem does not accept a functional updater
  setItem((prev: string) => prev);

  return [withInitial, withoutInitial];
}
