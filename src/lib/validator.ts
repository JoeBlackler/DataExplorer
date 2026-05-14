import type {
  RawEvent,
  RawIdentifier,
  RawLocation,
  ValidationIssue,
  ValidationReport,
} from './types';

// ─── Schema enum constants (from STANDARDISE_EP_ES_SCHEMA_V1.6) ───────────────

const VALID_EVENT_TYPES = new Set([
  'Call', 'Call Forwarding', 'Text(SMS)', 'Text(MMS)',
  'Access', 'RADIUS Session', 'NAT Session', 'Other', 'Unknown',
]);

const VALID_EVENT_SUPER_TYPES = new Set([
  'Call', 'Message', 'Access', 'Device Event', 'Other', 'Unknown',
]);

const VALID_ROLES = new Set([
  'Originating-Party', 'Terminating-Party', 'Forwarded-to-Party',
  'Access User Equipment', 'Access Provider', 'Access Destination',
  'Other', 'Unknown',
]);

const VALID_REPRESENTATION_TYPES = new Set([
  'Standardised Telephony Events',
  'Standardised Access Events',
  'Standardised Subscriber',
]);

/** Maximum events to inspect in detail (performance guard for 100MB+ files) */
const MAX_SAMPLE = 5_000;

// ─── Helper ───────────────────────────────────────────────────────────────────

function pushIssue(issues: ValidationIssue[], issue: ValidationIssue) {
  issues.push(issue);
}

// ─── Main validator ───────────────────────────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function validateDataset(root: any): ValidationReport {
  const issues: ValidationIssue[] = [];
  let isValid = true;

  const error = (code: string, message: string, extras?: Partial<ValidationIssue>) => {
    isValid = false;
    pushIssue(issues, { severity: 'error', code, message, ...extras });
  };
  const warn = (code: string, message: string, extras?: Partial<ValidationIssue>) =>
    pushIssue(issues, { severity: 'warning', code, message, ...extras });
  const info = (code: string, message: string, extras?: Partial<ValidationIssue>) =>
    pushIssue(issues, { severity: 'info', code, message, ...extras });

  // ── 1. Top-level structure ────────────────────────────────────────────────

  if (root === null || typeof root !== 'object') {
    error('INVALID_ROOT', 'File is not a valid JSON object.');
    return { isValid: false, issues, checkedEvents: 0, totalEvents: 0 };
  }

  const sr = root?.standardisedRepresentation ?? root;

  if (!root?.standardisedRepresentation) {
    warn(
      'MISSING_SR_WRAPPER',
      'Top-level key "standardisedRepresentation" not found. Attempting to treat the root object as the representation directly.',
    );
  }

  // Schema version
  const schemaVersion = sr?.standardisedRepresentationSchemaVersion;
  if (!schemaVersion) {
    warn('MISSING_SCHEMA_VERSION', '"standardisedRepresentationSchemaVersion" is absent.');
  } else if (!String(schemaVersion).startsWith('1.')) {
    warn(
      'UNEXPECTED_SCHEMA_VERSION',
      `Schema version "${schemaVersion}" may not be fully supported. Expected 1.x.`,
    );
  }

  // Representation type
  const repType = sr?.standardisedRepresentationType;
  if (!repType) {
    warn('MISSING_REP_TYPE', '"standardisedRepresentationType" is absent.');
  } else if (!VALID_REPRESENTATION_TYPES.has(repType)) {
    warn(
      'UNKNOWN_REP_TYPE',
      `"standardisedRepresentationType" value "${repType}" is not a recognised enum value.`,
    );
  }

  // Required metadata fields
  for (const field of [
    'processingEngine', 'processingEngineVersion',
    'processingRequestID', 'processingCompletionTimestamp', 'processedFileID',
  ] as const) {
    if (!sr?.[field]) {
      warn(`MISSING_META_${field.toUpperCase()}`, `Required field "${field}" is absent.`);
    }
  }

  // ── 2. cspDisclosureRepresentation ───────────────────────────────────────

  const csp = sr?.cspDisclosureRepresentation;
  if (!csp) {
    error('MISSING_CSP', '"cspDisclosureRepresentation" object is absent. No event data can be extracted.');
    return { isValid: false, issues, checkedEvents: 0, totalEvents: 0 };
  }

  for (const field of ['cspOrganisationID', 'cspDisclosureSystemID', 'cspDisclosureProductID', 'authorisationIdentifier'] as const) {
    if (!csp[field]) {
      warn(`MISSING_CSP_${field.toUpperCase()}`, `"cspDisclosureRepresentation.${field}" is absent.`);
    }
  }

  const stdType = csp?.standardisedType;
  if (!stdType) {
    error('MISSING_STANDARDISED_TYPE', '"cspDisclosureRepresentation.standardisedType" is absent. No event or subscriber data present.');
    return { isValid: false, issues, checkedEvents: 0, totalEvents: 0 };
  }

  // ── 3. Event data ─────────────────────────────────────────────────────────

  const rawEvents: RawEvent[] = stdType?.standardisedEventParty?.event ?? [];
  const totalEvents = rawEvents.length;

  if (totalEvents === 0) {
    const hasSubs = Array.isArray(stdType?.standardisedEntitySubscriber?.subscriber)
      && stdType.standardisedEntitySubscriber.subscriber.length > 0;
    if (hasSubs) {
      info(
        'SUBSCRIBER_ONLY',
        'File contains subscriber data only (no events). The link graph will be empty.',
      );
    } else {
      warn('NO_EVENTS', 'No events found under "standardisedEventParty.event". The graph will be empty.');
    }
  }

  const sample = rawEvents.slice(0, MAX_SAMPLE);
  const checkedEvents = sample.length;

  // Per-event checks
  let missingEventID = 0;
  let badEventType = 0; const badEventTypeExamples: string[] = [];
  let badSuperType = 0;
  let emptyParty = 0;
  let badRole = 0; const badRoleExamples: string[] = [];
  let emptyPartyIDs = 0;
  let singlePartyEvents = 0;
  let noKnownRoleEvents = 0;

  for (const ev of sample) {
    if (!ev.processedEventID) missingEventID++;

    if (ev.eventType && !VALID_EVENT_TYPES.has(ev.eventType)) {
      badEventType++;
      if (badEventTypeExamples.length < 3) badEventTypeExamples.push(ev.eventType);
    }

    if (ev.eventSuperType && !VALID_EVENT_SUPER_TYPES.has(ev.eventSuperType)) {
      badSuperType++;
    }

    if (!Array.isArray(ev.eventParty) || ev.eventParty.length === 0) {
      emptyParty++;
      continue;
    }

    if (ev.eventParty.length === 1) singlePartyEvents++;

    let hasKnownRole = false;
    for (const party of ev.eventParty) {
      if (!party.roleStandardised || !VALID_ROLES.has(party.roleStandardised)) {
        badRole++;
        if (badRoleExamples.length < 3) badRoleExamples.push(party.roleStandardised ?? '(absent)');
      } else {
        hasKnownRole = true;
      }

      if (!Array.isArray(party.partyIdentifierID) || party.partyIdentifierID.length === 0) {
        emptyPartyIDs++;
      }
    }
    if (!hasKnownRole) noKnownRoleEvents++;
  }

  const scaleNote = totalEvents > MAX_SAMPLE
    ? ` (checked first ${MAX_SAMPLE.toLocaleString()} of ${totalEvents.toLocaleString()})`
    : '';

  if (missingEventID > 0) {
    warn('MISSING_EVENT_ID', `${missingEventID} event(s) are missing "processedEventID"${scaleNote}.`, { count: missingEventID });
  }

  if (badEventType > 0) {
    warn(
      'UNKNOWN_EVENT_TYPE',
      `${badEventType} event(s) have unrecognised "eventType" values${scaleNote}.`,
      { count: badEventType, examples: badEventTypeExamples },
    );
  }

  if (badSuperType > 0) {
    warn('UNKNOWN_SUPER_TYPE', `${badSuperType} event(s) have unrecognised "eventSuperType" values${scaleNote}.`, { count: badSuperType });
  }

  if (emptyParty > 0) {
    error(
      'EMPTY_EVENT_PARTY',
      `${emptyParty} event(s) have no "eventParty" entries${scaleNote}. These events cannot be graphed.`,
      { count: emptyParty },
    );
  }

  if (badRole > 0) {
    warn(
      'UNKNOWN_PARTY_ROLE',
      `${badRole} event-party record(s) have unrecognised "roleStandardised" values${scaleNote}.`,
      { count: badRole, examples: badRoleExamples },
    );
  }

  if (emptyPartyIDs > 0) {
    warn(
      'EMPTY_PARTY_IDENTIFIER_IDS',
      `${emptyPartyIDs} event-party record(s) have an empty "partyIdentifierID" array${scaleNote}. Those parties will have no graph node.`,
      { count: emptyPartyIDs },
    );
  }

  if (singlePartyEvents > 0) {
    const pct = Math.round((singlePartyEvents / checkedEvents) * 100);
    if (pct > 50) {
      warn(
        'MOSTLY_SINGLE_PARTY',
        `${pct}% of events checked have only one party. The graph will show nodes but few or no edges.`,
        { count: singlePartyEvents },
      );
    } else {
      info(
        'SOME_SINGLE_PARTY',
        `${singlePartyEvents} event(s) have only one party${scaleNote}. These produce isolated nodes without edges.`,
        { count: singlePartyEvents },
      );
    }
  }

  if (noKnownRoleEvents > 0 && checkedEvents > 0) {
    const pct = Math.round((noKnownRoleEvents / checkedEvents) * 100);
    warn(
      'NO_KNOWN_ROLES',
      `${pct}% of events checked have no parties with a recognised role. The tool will use a fallback pairing strategy, but some connections may be incorrect.`,
      { count: noKnownRoleEvents },
    );
  }

  // ── 4. Identifier array ───────────────────────────────────────────────────

  const rawIdentifiers: RawIdentifier[] = sr?.identifier ?? [];
  if (!Array.isArray(sr?.identifier)) {
    warn('MISSING_IDENTIFIER_ARRAY', 'Top-level "identifier" array is absent. Identifier type labels will not be available.');
  } else if (rawIdentifiers.length === 0) {
    warn('EMPTY_IDENTIFIER_ARRAY', 'Top-level "identifier" array is present but empty.');
  } else {
    // Check referential integrity: identifier IDs used in events should exist in the array
    const identifierIDSet = new Set(rawIdentifiers.map((i) => i.identifierID));
    let orphaned = 0;
    const orphanExamples: string[] = [];

    for (const ev of sample) {
      for (const party of (ev.eventParty ?? [])) {
        for (const id of (party.partyIdentifierID ?? [])) {
          if (!identifierIDSet.has(id)) {
            orphaned++;
            if (orphanExamples.length < 3) orphanExamples.push(id);
          }
        }
      }
    }

    if (orphaned > 0) {
      warn(
        'ORPHANED_IDENTIFIER_REFS',
        `${orphaned} identifier reference(s) in events point to IDs not present in the top-level "identifier" array${scaleNote}. Type labels for those identifiers will be absent.`,
        { count: orphaned, examples: orphanExamples },
      );
    }

    // Check required fields on identifiers
    let missingIdentifierRaw = 0;
    let missingTypeName = 0;
    for (const id of rawIdentifiers) {
      if (!id.identifierID) missingIdentifierRaw++;
      if (!id.identifierTypeName) missingTypeName++;
    }
    if (missingIdentifierRaw > 0) {
      error('MISSING_IDENTIFIER_ID', `${missingIdentifierRaw} identifier record(s) are missing "identifierID".`, { count: missingIdentifierRaw });
    }
    if (missingTypeName > 0) {
      warn('MISSING_IDENTIFIER_TYPE', `${missingTypeName} identifier record(s) are missing "identifierTypeName". Node colouring by type will be affected.`, { count: missingTypeName });
    }
  }

  // ── 5. Location array ─────────────────────────────────────────────────────

  const rawLocations: RawLocation[] = sr?.location ?? [];
  if (Array.isArray(sr?.location) && rawLocations.length > 0) {
    let noGeo = 0;
    for (const loc of rawLocations) {
      const hasGeo = loc.geoLocation?.latitudeWGS84 != null && loc.geoLocation?.longitudeWGS84 != null;
      const hasCell = !!loc.cellLocation?.cellIDStandardised;
      const hasAddress = !!(loc.postalAddress?.fullAddressStandardised || loc.postalAddress?.fullAddressRaw);
      if (!hasGeo && !hasCell && !hasAddress) noGeo++;
    }
    if (noGeo === rawLocations.length) {
      info(
        'NO_GEO_LOCATIONS',
        `None of the ${rawLocations.length} location records contain usable geo-coordinates, cell IDs, or addresses. The cell tower map will be empty.`,
      );
    } else if (noGeo > 0) {
      info(
        'PARTIAL_GEO_LOCATIONS',
        `${noGeo} of ${rawLocations.length} location records lack geo-coordinates, cell IDs, and addresses.`,
        { count: noGeo },
      );
    }
  }

  return { isValid, issues, checkedEvents, totalEvents };
}
