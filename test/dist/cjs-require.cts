import type { Dispatch } from 'react';

import mod = require('react-use-localstorage');

type Expect<T extends true> = T;
type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
    ? true
    : false;

type CjsDefaultSignatureCheck = Expect<
  Equal<
    typeof mod.default,
    (key: string, initialValue?: string) => [string, Dispatch<string>]
  >
>;

function useVerifyCjsRequireTypes(): [
  [string, Dispatch<string>],
  [string, Dispatch<string>],
  CjsDefaultSignatureCheck,
] {
  const withInitial = mod.default('key', 'initial');
  const withoutInitial = mod.default('key');

  // @ts-expect-error CJS namespace object is not directly callable
  mod('key');

  return [withInitial, withoutInitial, true];
}

export = useVerifyCjsRequireTypes;
