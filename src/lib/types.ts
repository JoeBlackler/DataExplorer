// ─── Schema-aligned raw types ────────────────────────────────────────────────

export interface RawIdentifier {
  identifierID: string;
  identifierRaw: string;
  identifierRawComposition?: string;
  identifierStandardised?: string;
  identifierTypeID?: string;
  identifierTypeName?: string;
  firstSeen?: string;
  lastSeen?: string;
  validFrom?: string;
  validTo?: string;
  eventCount?: number;
  identifierSubType?: string;
  description?: string;
}

export interface RawGeoLocation {
  latitudeWGS84?: number;
  longitudeWGS84?: number;
  latitudeRaw?: string;
  longitudeRaw?: string;
  eastingOSGBMeterRef?: number;
  northingOSGBMeterRef?: number;
}

export interface RawCellLocation {
  mCCStandardised?: string;
  mNCStandardised?: string;
  lACStandardised?: string;
  cellIDStandardised?: string;
  cGIStandardised?: string;
  eCGIStandardised?: string;
  rATStandardised?: string;
  azimuthDegrees?: string;
  tACStandardised?: string;
  mCCRaw?: string;
  mNCRaw?: string;
  lACRaw?: string;
  cellIDRaw?: string;
}

export interface RawPostalAddress {
  fullAddressStandardised?: string;
  fullAddressRaw?: string;
  streetNameRaw?: string;
  cityRaw?: string;
  postcodeRaw?: string;
  countryRaw?: string;
}

export interface RawWifiAccessPoint {
  accessPointIDRaw?: string;
  accessPointNameRaw?: string;
  sSIDRaw?: string;
}

export interface RawLocation {
  locationID: string;
  firstSeen?: string;
  lastSeen?: string;
  eventCount?: number;
  geoLocation?: RawGeoLocation;
  cellLocation?: RawCellLocation;
  postalAddress?: RawPostalAddress;
  wifiAccessPoint?: RawWifiAccessPoint;
}

export interface RawPartyAttribute {
  key: string;
  value: string;
}

export interface RawEventParty {
  partyIdentifierID: string[];
  startDateTimeISO8601?: string;
  endDateTimeISO8601?: string;
  durationSeconds?: number;
  durationRaw?: string;
  startLocationID?: string;
  endLocationID?: string;
  roleStandardised: string;
  roleRaw?: string;
  dataReceivedBytes?: number;
  dataSentBytes?: number;
  partyAttribute?: RawPartyAttribute[];
}

export interface RawEventAttribute {
  key: string;
  value: string;
}

export interface RawEvent {
  processedEventID: string;
  sourceEventNumber?: string;
  eventType: string;
  eventSuperType?: string;
  eventTypeRaw?: string;
  eventParty: RawEventParty[];
  eventAttribute?: RawEventAttribute[];
}

// ─── Processed / application types ───────────────────────────────────────────

/** A single communication event, flattened for display */
export interface ProcessedEvent {
  processedEventID: string;
  eventType: string;
  eventSuperType?: string;
  startDateTime?: string;   // ISO8601 from originating party
  durationSeconds?: number;
  originatingIdentifierIDs: string[];
  terminatingIdentifierIDs: string[];
  startLocationID?: string;
  endLocationID?: string;
  rawAttributes?: RawEventAttribute[];
  partyAttributes?: { role: string; attributes: RawPartyAttribute[] }[];
}

/** Lookup map value for an identifier */
export interface IdentifierInfo {
  identifierID: string;
  display: string;         // identifierStandardised || identifierRaw
  typeName?: string;
  typeID?: string;
  eventCount?: number;
  firstSeen?: string;
  lastSeen?: string;
  description?: string;
}

/** A node in the graph (individual or grouped) */
export interface GraphNode {
  id: string;               // identifierID (individual) | sorted-joined IDs (grouped)
  label: string;
  typeName?: string;
  eventCount: number;
  identifierIDs: string[];  // all constituent identifier IDs
}

/** An edge in the graph */
export interface GraphEdge {
  id: string;               // "nodeA|nodeB" (sorted)
  sourceId: string;
  targetId: string;
  callCount: number;
  totalDurationSeconds: number;
  eventTypes: string[];     // distinct types present
  events: ProcessedEvent[];
}

/** Full graph data ready for Cytoscape */
export interface GraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

/** Metadata from the top-level standardised representation */
export interface DatasetMeta {
  schemaVersion?: string;
  standardisedRepresentationType?: string;
  processingEngine?: string;
  processingRequestID?: string;
  processingCompletionTimestamp?: string;
  cspOrganisationName?: string;
  authorisationIdentifier?: string;
  cspResultsFileName?: string;
  totalEvents: number;
  totalIdentifiers: number;
  totalLocations: number;
}

/** Everything the worker sends back to the main thread */
export interface WorkerResult {
  meta: DatasetMeta;
  identifiers: Record<string, IdentifierInfo>;
  locations: Record<string, RawLocation>;
  events: ProcessedEvent[];
  individualGraph: GraphData;
  groupedGraph: GraphData;
  stats: DatasetStats;
  validation: ValidationReport;
}

// ─── Statistics types ─────────────────────────────────────────────────────────

export interface TopIdentifierEntry {
  identifierID: string;
  display: string;
  typeName?: string;
  eventCount: number;
  totalDurationSeconds: number;
}

export interface TimelineBucket {
  label: string;        // "2024-03-01" etc.
  date: Date;
  count: number;
}

export interface EventTypeCount {
  eventType: string;
  count: number;
}

export interface DatasetStats {
  topIdentifiers: TopIdentifierEntry[];
  timeline: TimelineBucket[];
  eventTypeCounts: EventTypeCount[];
  dateRange: { min: string; max: string } | null;
}

// ─── Validation types ─────────────────────────────────────────────────────────

export type ValidationSeverity = 'error' | 'warning' | 'info';

export interface ValidationIssue {
  severity: ValidationSeverity;
  /** Short machine-readable code */
  code: string;
  /** Human-readable description */
  message: string;
  /** How many instances were found (for per-record checks) */
  count?: number;
  /** Up to 3 example identifiers / event IDs to help the user locate the data */
  examples?: string[];
}

export interface ValidationReport {
  /** false = at least one error-severity issue; tool was able to recover but graph may be incomplete */
  isValid: boolean;
  issues: ValidationIssue[];
  /** How many events were checked (may be a sample for large files) */
  checkedEvents: number;
  totalEvents: number;
}

// ─── Worker message types ─────────────────────────────────────────────────────

export type WorkerInMessage = { type: 'parse'; file: File };

export type WorkerOutMessage =
  | { type: 'progress'; pct: number; label: string }
  | { type: 'done'; result: WorkerResult }
  | { type: 'error'; message: string };
