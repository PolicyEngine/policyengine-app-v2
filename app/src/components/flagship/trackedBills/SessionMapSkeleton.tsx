import { SkeletonLine, SkeletonRegion } from '@/components/flagship/states';

/** The session map's width over its height: us-atlas's 975 × 610 Albers viewport. */
export const SESSION_MAP_ASPECT_RATIO = '975 / 610';

/**
 * The map's place while its code and boundaries load: the same shape, so
 * nothing below it jumps when it arrives. It lives apart from the map so
 * the page can show it without loading the map's module.
 */
export default function SessionMapSkeleton() {
  return (
    <SkeletonRegion label="Loading the map">
      <SkeletonLine width="100%" height="auto" style={{ aspectRatio: SESSION_MAP_ASPECT_RATIO }} />
    </SkeletonRegion>
  );
}
