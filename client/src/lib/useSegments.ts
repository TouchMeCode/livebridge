import { useCallback, useMemo, useState } from 'react';
import type { Segment } from '../../../shared/protocol';

const MAX_KEPT = 300;

/**
 * Caption store shared by both pages.
 * Segments are kept by id, so a repeated update replaces the old version instead of adding a line,
 * and they are displayed by the server's `seq` (newest first), never by arrival order.
 */
export function useSegments() {
  const [byId, setById] = useState<Map<string, Segment>>(() => new Map());

  const upsert = useCallback((segment: Segment) => {
    setById((prev) => {
      const next = new Map(prev);
      next.set(segment.id, segment);
      if (next.size > MAX_KEPT) {
        // Drop the oldest by seq.
        const oldest = [...next.values()].sort((a, b) => a.seq - b.seq)[0];
        next.delete(oldest.id);
      }
      return next;
    });
  }, []);

  const reset = useCallback((segments: Segment[] = []) => {
    setById(new Map(segments.map((s) => [s.id, s])));
  }, []);

  const newestFirst = useMemo(
    () => [...byId.values()].filter((s) => s.source.trim() !== '').sort((a, b) => b.seq - a.seq),
    [byId],
  );

  return { segments: newestFirst, upsert, reset };
}
