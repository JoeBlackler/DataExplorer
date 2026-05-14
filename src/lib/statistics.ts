import type {
  ProcessedEvent,
  IdentifierInfo,
  DatasetStats,
  TopIdentifierEntry,
  TimelineBucket,
  EventTypeCount,
} from './types';

const TOP_N = 25;

export function computeStats(
  events: ProcessedEvent[],
  identifiers: Record<string, IdentifierInfo>
): DatasetStats {
  // ── Top identifiers by involvement (count of events they appear in) ──────
  const idEventCount = new Map<string, number>();
  const idDuration = new Map<string, number>();

  for (const ev of events) {
    const allIds = [
      ...ev.originatingIdentifierIDs,
      ...ev.terminatingIdentifierIDs,
    ];
    for (const id of allIds) {
      idEventCount.set(id, (idEventCount.get(id) ?? 0) + 1);
      idDuration.set(
        id,
        (idDuration.get(id) ?? 0) + (ev.durationSeconds ?? 0)
      );
    }
  }

  const topIdentifiers: TopIdentifierEntry[] = Array.from(idEventCount.entries())
    .sort(([, a], [, b]) => b - a)
    .slice(0, TOP_N)
    .map(([id, count]) => ({
      identifierID: id,
      display: identifiers[id]?.display ?? id,
      typeName: identifiers[id]?.typeName,
      eventCount: count,
      totalDurationSeconds: idDuration.get(id) ?? 0,
    }));

  // ── Timeline buckets (per day) ────────────────────────────────────────────
  const dayMap = new Map<string, number>();
  let minDate: string | null = null;
  let maxDate: string | null = null;

  for (const ev of events) {
    if (!ev.startDateTime) continue;
    const dayKey = ev.startDateTime.slice(0, 10); // "YYYY-MM-DD"
    dayMap.set(dayKey, (dayMap.get(dayKey) ?? 0) + 1);
    if (!minDate || dayKey < minDate) minDate = dayKey;
    if (!maxDate || dayKey > maxDate) maxDate = dayKey;
  }

  // Fill in missing days between min and max
  const timeline: TimelineBucket[] = [];
  if (minDate && maxDate) {
    const cursor = new Date(minDate);
    const end = new Date(maxDate);
    while (cursor <= end) {
      const key = cursor.toISOString().slice(0, 10);
      timeline.push({
        label: key,
        date: new Date(cursor),
        count: dayMap.get(key) ?? 0,
      });
      cursor.setDate(cursor.getDate() + 1);
    }
  }

  // ── Event type counts ──────────────────────────────────────────────────────
  const typeMap = new Map<string, number>();
  for (const ev of events) {
    typeMap.set(ev.eventType, (typeMap.get(ev.eventType) ?? 0) + 1);
  }
  const eventTypeCounts: EventTypeCount[] = Array.from(typeMap.entries())
    .sort(([, a], [, b]) => b - a)
    .map(([eventType, count]) => ({ eventType, count }));

  return {
    topIdentifiers,
    timeline,
    eventTypeCounts,
    dateRange: minDate && maxDate ? { min: minDate, max: maxDate } : null,
  };
}
