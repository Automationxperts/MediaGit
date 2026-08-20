export function getNextSlideIndex(
  indices: number[],
  currentIndex: number,
  direction: -1 | 1,
  loop: boolean
): number | null {
  if (!indices.length) return null;
  const position = indices.indexOf(currentIndex);
  if (position === -1) return direction === 1 ? indices[0] : indices[indices.length - 1];
  const nextPosition = position + direction;
  if (nextPosition < 0 || nextPosition >= indices.length) {
    if (!loop) return null;
    return direction === 1 ? indices[0] : indices[indices.length - 1];
  }
  return indices[nextPosition];
}
