import { useEffect, useState } from 'react';

/**
 * sessionStorage ile kalıcı state. Sayfalar arası gezince (ve sekme yenilenince)
 * filtre değerleri korunur; kullanıcı temizleyene kadar kalır.
 */
export function useStickyState<T>(key: string, initial: T) {
  const storageKey = `filter:${key}`;
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = sessionStorage.getItem(storageKey);
      return raw != null ? (JSON.parse(raw) as T) : initial;
    } catch {
      return initial;
    }
  });

  useEffect(() => {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(value));
    } catch {
      /* yoksay */
    }
  }, [storageKey, value]);

  return [value, setValue] as const;
}
