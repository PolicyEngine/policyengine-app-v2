/** A circle's least radius, as a share of the average circle's, so that a household of no weight still shows. */
const LEAST_RADIUS_SHARE = 0.35;

/**
 * Each household's circle's radius as a multiple of the average circle's:
 * its area is in proportion to the household's size.
 */
export function radiusShares(sizes: ArrayLike<number>): Float64Array {
  let totalSize = 0;
  for (let household = 0; household < sizes.length; household += 1) {
    totalSize += sizes[household];
  }
  const averageSize = totalSize > 0 ? totalSize / sizes.length : 1;
  return Float64Array.from(sizes, (size) =>
    Math.max(LEAST_RADIUS_SHARE, Math.sqrt(size / averageSize))
  );
}
