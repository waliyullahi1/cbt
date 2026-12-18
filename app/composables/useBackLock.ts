export const useBackLock = () => {
  const locked = useState<boolean>("back-locked", () => false);

  const set = (value: boolean) => {
    locked.value = value;
    // Android app (ignored on the website)
    if (import.meta.client) {
      (window as any).AndroidBridge?.setBackLocked?.(value);
    }
  };

  return { locked, lock: () => set(true), unlock: () => set(false) };
};