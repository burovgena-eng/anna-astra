export const JUMP_OUT_START = .928;
export const JOURNEY_HEADER_START = .985;

export function phase(value: number, from: number, to: number) {
  const fraction = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return fraction * fraction * (3 - 2 * fraction);
}
export const STAR_TEXT_SETTLED = .186;
export const RUNE_REWRITE_START = .666;
export const RUNE_REWRITE_END = .882;

const chapterFrames = [0, .224, .608, .905, 1];
const chapterThresholds = [.006, .30, .58, .83];
const reverseThresholds = [.002, .275, .555, .805];
const clipDurations = [1650, 2900, 3600, 1650];

export function isJourneyTransition(frame: number) {
  return !chapterFrames.includes(frame);
}

export function nextJourneySwipeStop(frame: number, direction: number) {
  const chapter = chapterFrames.indexOf(frame);
  if (chapter < 0) return undefined;
  if (direction > 0) return chapter < chapterThresholds.length ? chapterThresholds[chapter] + .001 : 1.005;
  return chapter > 0 ? reverseThresholds[chapter - 1] - .001 : -.005;
}

export function nextJourneyStop(current: number, target: number) {
  const forward = target > current;
  const boundary = forward
    ? chapterThresholds.find(value => current < value && value <= target)
    : reverseThresholds.findLast(value => target < value && value <= current);
  return boundary === undefined ? undefined : boundary + (forward ? .001 : -.001);
}

export function createJourneyPlayback() {
  let chapter = 0;
  let requested = 0;
  let clip: { from: number; to: number; lastFrame: number; elapsed: number } | undefined;

  return (scroll: number, now: number) => {
    if (scroll < 0 || scroll >= 1) {
      chapter = requested = scroll < 0 ? 0 : chapterFrames.length - 1;
      clip = undefined;
      return chapterFrames[chapter];
    }

    while (requested < chapterThresholds.length && scroll >= chapterThresholds[requested]) requested++;
    while (requested > 0 && scroll < reverseThresholds[requested - 1]) requested--;

    if (!clip && chapter !== requested) {
      clip = { from: chapter, to: chapter + Math.sign(requested - chapter), lastFrame: now, elapsed: 0 };
    }
    if (!clip) return chapterFrames[chapter];

    clip.elapsed += Math.min(42, Math.max(0, now - clip.lastFrame));
    clip.lastFrame = now;
    const elapsed = clip.elapsed / clipDurations[Math.min(clip.from, clip.to)];
    if (elapsed >= 1) {
      chapter = clip.to;
      clip = undefined;
      return chapterFrames[chapter];
    }
    return chapterFrames[clip.from] + (chapterFrames[clip.to] - chapterFrames[clip.from]) * elapsed;
  };
}
