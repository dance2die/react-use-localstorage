import type { Dispatch } from 'react';
import { useCallback, useEffect, useState } from 'react';

export default function useLocalStorage(
  key: string,
  initialValue: string = ''
): [string, Dispatch<string>] {
  const [value, setValue] = useState(
    () => window.localStorage.getItem(key) ?? initialValue
  );

  const setItem = useCallback(
    (newValue: string) => {
      window.localStorage.setItem(key, newValue);
      setValue(newValue);
    },
    [key]
  );

  useEffect(() => {
    const newValue = window.localStorage.getItem(key) ?? initialValue;
    if (value !== newValue) {
      setValue(newValue);
    }
  });

  const handleStorage = useCallback(
    (event: StorageEvent) => {
      if (event.storageArea && event.storageArea !== window.localStorage) {
        return;
      }
      if (event.key === null || event.key === key) {
        const nextValue = event.newValue ?? initialValue;
        if (nextValue !== value) {
          setValue(nextValue);
        }
      }
    },
    [key, initialValue, value]
  );

  useEffect(() => {
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [handleStorage]);

  return [value, setItem];
}
