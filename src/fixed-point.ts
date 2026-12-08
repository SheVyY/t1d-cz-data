// Runs a suppression pass until it changes nothing. #233: hitting the pass cap used to publish
// a half-finished suppression silently, so it now stops the build.
export function runToFixedPoint(label: string, maxPasses: number, pass: () => boolean): void {
  for (let i = 0; i < maxPasses; i++) {
    if (!pass()) return;
  }
  throw new Error(`${label}: skrývání nezkonvergovalo do ${maxPasses} průchodů`);
}
