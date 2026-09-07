/**
 * Calculates display and buffer dimensions preserving aspect ratio with a capped maximum edge.
 * @param width Source width
 * @param height Source height
 * @param maxEdge Maximum allowed dimension on the longest edge (default 1280px)
 */
export function calculateCappedDimensions(
  width: number,
  height: number,
  maxEdge = 1280
): { width: number; height: number } {
  if (width <= 0 || height <= 0) {
    return { width: 0, height: 0 };
  }

  const longest = Math.max(width, height);
  if (longest <= maxEdge) {
    return { width: Math.round(width), height: Math.round(height) };
  }

  const scale = maxEdge / longest;
  return {
    width: Math.round(width * scale),
    height: Math.round(height * scale),
  };
}
