import type {
  RawEvent,
  RawIdentifier,
  RawLocation,
  ProcessedEvent,
  IdentifierInfo,
  GraphNode,
  GraphEdge,
  GraphData,
} from './types';

// ─── Identifier lookup build ──────────────────────────────────────────────────

export function buildIdentifierMap(
  rawIdentifiers: RawIdentifier[]
): Record<string, IdentifierInfo> {
  const map: Record<string, IdentifierInfo> = {};
  for (const id of rawIdentifiers) {
    map[id.identifierID] = {
      identifierID: id.identifierID,
      display: id.identifierStandardised || id.identifierRaw,
      typeName: id.identifierTypeName,
      typeID: id.identifierTypeID,
      eventCount: id.eventCount,
      firstSeen: id.firstSeen,
      lastSeen: id.lastSeen,
      description: id.description,
    };
  }
  return map;
}

// ─── Event flattening ─────────────────────────────────────────────────────────

export function flattenEvents(rawEvents: RawEvent[]): ProcessedEvent[] {
  return rawEvents.map((ev) => {
    const originating = ev.eventParty.filter(
      (p) =>
        p.roleStandardised === 'Originating-Party' ||
        p.roleStandardised === 'Access User Equipment'
    );
    const terminating = ev.eventParty.filter(
      (p) =>
        p.roleStandardised === 'Terminating-Party' ||
        p.roleStandardised === 'Forwarded-to-Party' ||
        p.roleStandardised === 'Access Destination' ||
        p.roleStandardised === 'Access Provider'
    );

    // If no clear originating/terminating split, treat first party as originating
    // and all others as terminating so the event still creates graph edges
    const effectiveOriginating =
      originating.length > 0
        ? originating
        : terminating.length === 0 && ev.eventParty.length > 0
        ? [ev.eventParty[0]]
        : originating;

    const effectiveTerminating =
      terminating.length > 0
        ? terminating
        : originating.length === 0 && ev.eventParty.length > 1
        ? ev.eventParty.slice(1)
        : terminating;

    // Prefer originating party's datetime; fall back to any party
    const dateTimeParty =
      originating[0] ??
      terminating[0] ??
      ev.eventParty[0];

    const partyAttributes = ev.eventParty
      .filter((p) => p.partyAttribute && p.partyAttribute.length > 0)
      .map((p) => ({
        role: p.roleStandardised,
        attributes: p.partyAttribute!,
      }));

    return {
      processedEventID: ev.processedEventID,
      eventType: ev.eventType,
      eventSuperType: ev.eventSuperType,
      startDateTime: dateTimeParty?.startDateTimeISO8601,
      durationSeconds: dateTimeParty?.durationSeconds,
      originatingIdentifierIDs: effectiveOriginating.flatMap((p) => p.partyIdentifierID),
      terminatingIdentifierIDs: effectiveTerminating.flatMap((p) => p.partyIdentifierID),
      startLocationID: dateTimeParty?.startLocationID,
      endLocationID: dateTimeParty?.endLocationID,
      rawAttributes: ev.eventAttribute,
      partyAttributes: partyAttributes.length > 0 ? partyAttributes : undefined,
    };
  });
}

// ─── Graph building ───────────────────────────────────────────────────────────

/** Build individual-mode graph: one node per identifierID */
export function buildIndividualGraph(
  events: ProcessedEvent[],
  identifiers: Record<string, IdentifierInfo>
): GraphData {
  const nodeMap = new Map<string, GraphNode>();
  const edgeMap = new Map<string, GraphEdge>();

  const getOrCreateNode = (id: string): GraphNode => {
    if (!nodeMap.has(id)) {
      const info = identifiers[id];
      nodeMap.set(id, {
        id,
        label: info?.display ?? id,
        typeName: info?.typeName,
        eventCount: 0,
        identifierIDs: [id],
      });
    }
    return nodeMap.get(id)!;
  };

  for (const ev of events) {
    for (const origID of ev.originatingIdentifierIDs) {
      const origNode = getOrCreateNode(origID);
      origNode.eventCount++;

      for (const termID of ev.terminatingIdentifierIDs) {
        getOrCreateNode(termID);

        const [a, b] = [origID, termID].sort();
        const edgeKey = `${a}|${b}`;

        if (!edgeMap.has(edgeKey)) {
          edgeMap.set(edgeKey, {
            id: edgeKey,
            sourceId: a,
            targetId: b,
            callCount: 0,
            totalDurationSeconds: 0,
            eventTypes: [],
            events: [],
          });
        }
        const edge = edgeMap.get(edgeKey)!;
        edge.callCount++;
        edge.totalDurationSeconds += ev.durationSeconds ?? 0;
        if (!edge.eventTypes.includes(ev.eventType)) {
          edge.eventTypes.push(ev.eventType);
        }
        edge.events.push(ev);
      }
    }
  }

  return {
    nodes: Array.from(nodeMap.values()),
    edges: Array.from(edgeMap.values()),
  };
}

/** Build grouped-mode graph: each party's identifiers collapse to one "primary" node.
 *  Uses a vote-for-primary algorithm: each identifier maps to whichever primary
 *  (MSISDN preferred) it most frequently co-appears with in event parties.
 *  This avoids the cascade-merge bug where a shared subject identifier
 *  pulls all identifiers in the dataset into a single giant node. */
export function buildGroupedGraph(
  rawEvents: RawEvent[],
  events: ProcessedEvent[],
  identifiers: Record<string, IdentifierInfo>
): GraphData {
  // Priority order for selecting the "primary" identifier from a party
  const PRIORITY = ['MSISDN', 'MSRN', 'IMSI', 'IMEI', 'ICCID'];

  const selectPrimary = (ids: string[]): string => {
    for (const prefix of PRIORITY) {
      for (const id of ids) {
        const t = (identifiers[id]?.typeName ?? '').toUpperCase();
        if (t.includes(prefix)) return id;
      }
    }
    return ids[0];
  };

  // For each identifier, tally how many times each candidate primary appeared
  // alongside it across all event parties.
  const votes = new Map<string, Map<string, number>>();

  for (const ev of rawEvents) {
    for (const party of ev.eventParty) {
      if (party.partyIdentifierID.length === 0) continue;
      const primary = selectPrimary(party.partyIdentifierID);
      for (const id of party.partyIdentifierID) {
        const tally = votes.get(id) ?? new Map<string, number>();
        tally.set(primary, (tally.get(primary) ?? 0) + 1);
        votes.set(id, tally);
      }
    }
  }

  // Each identifier resolves to its most-voted primary
  const idToPrimary = new Map<string, string>();
  for (const [id, tally] of votes) {
    let best = id;
    let bestCount = 0;
    for (const [candidate, count] of tally) {
      if (count > bestCount) { bestCount = count; best = candidate; }
    }
    idToPrimary.set(id, best);
  }

  const getGroupKey = (id: string) => idToPrimary.get(id) ?? id;

  const nodeMap = new Map<string, GraphNode>();
  const edgeMap = new Map<string, GraphEdge>();

  const getOrCreateGroupNode = (id: string): GraphNode => {
    const gk = getGroupKey(id);
    if (!nodeMap.has(gk)) {
      const info = identifiers[gk];
      nodeMap.set(gk, {
        id: gk,
        label: info?.display ?? gk,
        typeName: info?.typeName,
        eventCount: 0,
        identifierIDs: [],
      });
    }
    const node = nodeMap.get(gk)!;
    if (!node.identifierIDs.includes(id)) node.identifierIDs.push(id);
    return node;
  };

  for (const ev of events) {
    for (const origID of ev.originatingIdentifierIDs) {
      const origNode = getOrCreateGroupNode(origID);
      origNode.eventCount++;

      for (const termID of ev.terminatingIdentifierIDs) {
        getOrCreateGroupNode(termID);

        const origGK = getGroupKey(origID);
        const termGK = getGroupKey(termID);
        if (origGK === termGK) continue; // self-loop, skip

        const [a, b] = [origGK, termGK].sort();
        const edgeKey = `${a}~~${b}`;

        if (!edgeMap.has(edgeKey)) {
          edgeMap.set(edgeKey, {
            id: edgeKey,
            sourceId: a,
            targetId: b,
            callCount: 0,
            totalDurationSeconds: 0,
            eventTypes: [],
            events: [],
          });
        }
        const edge = edgeMap.get(edgeKey)!;
        edge.callCount++;
        edge.totalDurationSeconds += ev.durationSeconds ?? 0;
        if (!edge.eventTypes.includes(ev.eventType)) {
          edge.eventTypes.push(ev.eventType);
        }
        edge.events.push(ev);
      }
    }
  }

  return {
    nodes: Array.from(nodeMap.values()),
    edges: Array.from(edgeMap.values()),
  };
}

// ─── Location helpers ─────────────────────────────────────────────────────────

export function buildLocationMap(
  rawLocations: RawLocation[]
): Record<string, RawLocation> {
  const map: Record<string, RawLocation> = {};
  for (const loc of rawLocations) {
    map[loc.locationID] = loc;
  }
  return map;
}
