/**
 * Waits until the CSS transitions and animations in an element have ended, but at most `timeout`
 * milliseconds. Call it after the change, and then report `shown` to the host.
 */
export async function waitForTransitions(element: Element, timeout = 2000): Promise<void> {
  // Asking for the animations also starts the transitions of the last change.
  const running = element.getAnimations({ subtree: true });
  if (running.length === 0) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    // A replaced element cancels its animation, which is an end too.
    Promise.allSettled(running.map((animation) => animation.finished)),
    new Promise((resolve) => {
      timer = setTimeout(resolve, timeout);
    }),
  ]);
  clearTimeout(timer);
}
