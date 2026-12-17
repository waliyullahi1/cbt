export const usePwa = () => {
  const isPwa = () =>
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as any).standalone === true // iPhone

  // Works mainly in Chrome on Android, from a normal browser tab
  const isInstalled = async () => {
    const apps = await (navigator as any).getInstalledRelatedApps?.()
    return Boolean(apps?.length)
  }

  return { isPwa, isInstalled }
}