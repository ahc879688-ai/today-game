import { useEffect, useState } from 'react';

const read = (storage, key, fallback) => {
  try {
    const value = JSON.parse(window[storage].getItem(key));
    if (value === null || Array.isArray(value) !== Array.isArray(fallback) || typeof value !== typeof fallback) return fallback;
    return Array.isArray(fallback) ? value : { ...fallback, ...value };
  } catch {
    return fallback;
  }
};

/** 브라우저에 남는 상태. storage: 'sessionStorage'(이 탭에서만) 또는 'localStorage' */
export function useStored(storage, key, fallback) {
  const [value, setValue] = useState(() => read(storage, key, fallback));
  useEffect(() => {
    try {
      window[storage].setItem(key, JSON.stringify(value));
    } catch {
      // 저장이 막힌 브라우저에서는 새로고침하면 사라진다
    }
  }, [storage, key, value]);
  return [value, setValue];
}
