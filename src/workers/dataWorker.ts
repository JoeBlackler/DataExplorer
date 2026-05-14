/// <reference lib="webworker" />

import type {
  WorkerInMessage,
  WorkerOutMessage,
  RawIdentifier,
  RawLocation,
  RawEvent,
  DatasetMeta,
} from '../lib/types';
import {
  buildIdentifierMap,
  flattenEvents,
  buildIndividualGraph,
  buildGroupedGraph,
  buildLocationMap,
} from '../lib/graphBuilder';
import { computeStats } from '../lib/statistics';
import { validateDataset } from '../lib/validator';

function post(msg: WorkerOutMessage) {
  self.postMessage(msg);
}

self.onmessage = async (e: MessageEvent<WorkerInMessage>) => {
  if (e.data.type !== 'parse') return;

  const file = e.data.file;

  try {
    post({ type: 'progress', pct: 5, label: 'Reading file…' });
    const text = await file.text();

    post({ type: 'progress', pct: 25, label: 'Parsing JSON…' });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const root: any = JSON.parse(text);

    post({ type: 'progress', pct: 35, label: 'Validating schema…' });
    const validation = validateDataset(root);

    post({ type: 'progress', pct: 45, label: 'Extracting identifiers & locations…' });

    const sr = root?.standardisedRepresentation ?? root;

    const rawIdentifiers: RawIdentifier[] = sr?.identifier ?? [];
    const rawLocations: RawLocation[] = sr?.location ?? [];

    // Navigate the deep event path
    const csp = sr?.cspDisclosureRepresentation;
    const stdType = csp?.standardisedType;
    const rawEvents: RawEvent[] =
      stdType?.standardisedEventParty?.event ?? [];

    // Metadata extraction
    const meta: DatasetMeta = {
      schemaVersion: sr?.standardisedRepresentationSchemaVersion,
      standardisedRepresentationType: sr?.standardisedRepresentationType,
      processingEngine: sr?.processingEngine,
      processingRequestID: sr?.processingRequestID,
      processingCompletionTimestamp: sr?.processingCompletionTimestamp,
      cspOrganisationName: csp?.cspOrganisationName,
      authorisationIdentifier: csp?.authorisationIdentifier,
      cspResultsFileName: csp?.cspResultsFile?.cspResultsFileName,
      totalEvents: rawEvents.length,
      totalIdentifiers: rawIdentifiers.length,
      totalLocations: rawLocations.length,
    };

    post({ type: 'progress', pct: 55, label: 'Building identifier map…' });
    const identifiers = buildIdentifierMap(rawIdentifiers);

    post({ type: 'progress', pct: 60, label: 'Building location map…' });
    const locations = buildLocationMap(rawLocations);

    post({ type: 'progress', pct: 65, label: 'Flattening events…' });
    const events = flattenEvents(rawEvents);

    post({ type: 'progress', pct: 75, label: 'Building individual graph…' });
    const individualGraph = buildIndividualGraph(events, identifiers);

    post({ type: 'progress', pct: 85, label: 'Building grouped graph…' });
    const groupedGraph = buildGroupedGraph(rawEvents, events, identifiers);

    post({ type: 'progress', pct: 93, label: 'Computing statistics…' });
    const stats = computeStats(events, identifiers);

    post({ type: 'progress', pct: 100, label: 'Done' });
    post({
      type: 'done',
      result: {
        meta,
        identifiers,
        locations,
        events,
        individualGraph,
        groupedGraph,
        stats,
        validation,
      },
    });
  } catch (err) {
    post({
      type: 'error',
      message: err instanceof Error ? err.message : String(err),
    });
  }
};
