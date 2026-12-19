/**
 * Calls the listener when the pixel density changes, for example when the window moves to another
 * screen, or when the player zooms the page. Returns a function that stops watching.
 */
export function watchPixelDensity(listener: () => void): () => void {
  const controller = new AbortController();
  const watch = () => {
    matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`).addEventListener(
      'change',
      () => {
        listener();
        watch();
      },
      { once: true, signal: controller.signal },
    );
  };
  watch();
  return () => {
    controller.abort();
  };
}
