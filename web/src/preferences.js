const prefix = 'ondealaga:preferences:v1:';

export function usePreference(name, fallback) {
  const { useEffect, useState } = globalThis.React;
  const key = prefix + name;

  function read(value) {
    if (value === 'true') return true;
    if (value === 'false') return false;
    return fallback;
  }

  const [value, setValue] = useState(() => {
    try {
      return read(globalThis.localStorage.getItem(key));
    } catch {
      return fallback;
    }
  });

  useEffect(() => {
    function sync(event) {
      if (event.key === key || event.key === null) setValue(read(event.newValue));
    }
    globalThis.addEventListener('storage', sync);
    return () => globalThis.removeEventListener('storage', sync);
  }, [key, fallback]);

  function update(next) {
    setValue(next);
    try {
      globalThis.localStorage.setItem(key, String(next));
    } catch {
      // The control remains usable when storage is unavailable.
    }
  }

  return [value, update];
}
