import type { Dispatch } from 'react';
import useLocalStorage from 'react-use-localstorage';

export function useVerifyEsmTypes(): [
  [string, Dispatch<string>],
  [string, Dispatch<string>],
] {
  const withInitial: [string, Dispatch<string>] = useLocalStorage(
    'key',
    'initial'
  );
  const withoutInitial: [string, Dispatch<string>] = useLocalStorage('key');

  // @ts-expect-error key must be a string
  useLocalStorage(123);
  // @ts-expect-error initialValue must be a string
  useLocalStorage('key', 123);

  return [withInitial, withoutInitial];
}
