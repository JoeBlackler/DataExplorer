import { useState } from 'react';
import type { GraphEdge, ProcessedEvent, RawLocation, IdentifierInfo } from '../../lib/types';
import './DetailPanel.css';

interface Props {
  edge: GraphEdge | null;
  identifiers: Record<string, IdentifierInfo>;
  locations: Record<string, RawLocation>;
  onClose: () => void;
}

function formatDuration(secs?: number): string {
  if (secs == null) return '—';
  if (secs < 60) return `${secs}s`;
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m}m ${s}s`;
}

function formatDateTime(dt?: string): string {
  if (!dt) return '—';
  try {
    return new Date(dt).toLocaleString(undefined, {
      year: 'numeric', month: 'short', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
  } catch {
    return dt;
  }
}

function locationLabel(locID: string | undefined, locations: Record<string, RawLocation>): string {
  if (!locID) return '—';
  const loc = locations[locID];
  if (!loc) return locID;
  const cell = loc.cellLocation;
  if (cell?.cellIDStandardised) {
    return `Cell ${cell.cellIDStandardised}${cell.lACStandardised ? ` / LAC ${cell.lACStandardised}` : ''}`;
  }
  const geo = loc.geoLocation;
  if (geo?.latitudeWGS84 != null && geo?.longitudeWGS84 != null) {
    return `${geo.latitudeWGS84.toFixed(5)}, ${geo.longitudeWGS84.toFixed(5)}`;
  }
  const addr = loc.postalAddress;
  if (addr?.fullAddressStandardised) return addr.fullAddressStandardised;
  if (addr?.fullAddressRaw) return addr.fullAddressRaw;
  return locID;
}

type SortKey = 'startDateTime' | 'durationSeconds' | 'eventType';

function EventRow({
  ev,
  identifiers,
  locations,
}: {
  ev: ProcessedEvent;
  identifiers: Record<string, IdentifierInfo>;
  locations: Record<string, RawLocation>;
}) {
  const [expanded, setExpanded] = useState(false);

  const origLabels = ev.originatingIdentifierIDs
    .map((id) => identifiers[id]?.display ?? id)
    .join(', ');
  const termLabels = ev.terminatingIdentifierIDs
    .map((id) => identifiers[id]?.display ?? id)
    .join(', ');

  return (
    <>
      <tr
        className="detail-row"
        onClick={() => setExpanded((x) => !x)}
        aria-expanded={expanded}
      >
        <td className="detail-cell detail-cell--type">
          <span className={`event-badge event-badge--${ev.eventType.replace(/[^a-z]/gi, '').toLowerCase()}`}>
            {ev.eventType}
          </span>
        </td>
        <td className="detail-cell">{formatDateTime(ev.startDateTime)}</td>
        <td className="detail-cell detail-cell--mono">{formatDuration(ev.durationSeconds)}</td>
        <td className="detail-cell detail-cell--id" title={origLabels}>{origLabels || '—'}</td>
        <td className="detail-cell detail-cell--id" title={termLabels}>{termLabels || '—'}</td>
        <td className="detail-cell">{locationLabel(ev.startLocationID, locations)}</td>
        <td className="detail-cell expand-toggle">{expanded ? '▲' : '▼'}</td>
      </tr>
      {expanded && (
        <tr className="detail-row detail-row--expanded">
          <td colSpan={7}>
            <div className="event-detail-extra">
              <div className="event-detail-field">
                <span className="event-detail-key">Event ID</span>
                <span className="event-detail-val">{ev.processedEventID}</span>
              </div>
              {ev.endLocationID && ev.endLocationID !== ev.startLocationID && (
                <div className="event-detail-field">
                  <span className="event-detail-key">End location</span>
                  <span className="event-detail-val">{locationLabel(ev.endLocationID, locations)}</span>
                </div>
              )}
              {ev.rawAttributes?.map((a) => (
                <div className="event-detail-field" key={a.key}>
                  <span className="event-detail-key">{a.key}</span>
                  <span className="event-detail-val">{a.value}</span>
                </div>
              ))}
              {ev.partyAttributes?.map((pa) => pa.attributes.map((a) => (
                <div className="event-detail-field" key={`${pa.role}-${a.key}`}>
                  <span className="event-detail-key">[{pa.role}] {a.key}</span>
                  <span className="event-detail-val">{a.value}</span>
                </div>
              )))}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

export default function DetailPanel({ edge, identifiers, locations, onClose }: Props) {
  const [sortKey, setSortKey] = useState<SortKey>('startDateTime');
  const [sortAsc, setSortAsc] = useState(true);

  if (!edge) return null;

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc((a) => !a);
    } else {
      setSortKey(key);
      setSortAsc(true);
    }
  };

  const sorted = [...edge.events].sort((a, b) => {
    let cmp = 0;
    if (sortKey === 'startDateTime') {
      cmp = (a.startDateTime ?? '').localeCompare(b.startDateTime ?? '');
    } else if (sortKey === 'durationSeconds') {
      cmp = (a.durationSeconds ?? 0) - (b.durationSeconds ?? 0);
    } else if (sortKey === 'eventType') {
      cmp = a.eventType.localeCompare(b.eventType);
    }
    return sortAsc ? cmp : -cmp;
  });

  const srcNode = edge.sourceId.split('|').map((id) => identifiers[id]?.display ?? id)[0];
  const tgtNode = edge.targetId.split('|').map((id) => identifiers[id]?.display ?? id)[0];
  const avgDur = edge.callCount > 0
    ? Math.round(edge.totalDurationSeconds / edge.callCount)
    : 0;

  const SortHeader = ({ label, col }: { label: string; col: SortKey }) => (
    <th
      className={`detail-th${sortKey === col ? ' detail-th--active' : ''}`}
      onClick={() => handleSort(col)}
    >
      {label} {sortKey === col ? (sortAsc ? '↑' : '↓') : ''}
    </th>
  );

  return (
    <aside className="detail-panel">
      <div className="detail-panel__header">
        <div>
          <h2 className="detail-panel__title">
            <span className="detail-panel__node">{srcNode}</span>
            <span className="detail-panel__arrow">↔</span>
            <span className="detail-panel__node">{tgtNode}</span>
          </h2>
          <div className="detail-panel__meta">
            <span>{edge.callCount} event{edge.callCount !== 1 ? 's' : ''}</span>
            <span>·</span>
            <span>{edge.eventTypes.join(' / ')}</span>
            {edge.totalDurationSeconds > 0 && (
              <>
                <span>·</span>
                <span>Total {formatDuration(edge.totalDurationSeconds)}</span>
                <span>·</span>
                <span>Avg {formatDuration(avgDur)}</span>
              </>
            )}
          </div>
        </div>
        <button className="detail-panel__close" onClick={onClose} aria-label="Close">✕</button>
      </div>

      <div className="detail-panel__body">
        <table className="detail-table">
          <thead>
            <tr>
              <SortHeader label="Type" col="eventType" />
              <SortHeader label="Date / Time" col="startDateTime" />
              <SortHeader label="Duration" col="durationSeconds" />
              <th className="detail-th">Originating</th>
              <th className="detail-th">Terminating</th>
              <th className="detail-th">Location</th>
              <th className="detail-th" />
            </tr>
          </thead>
          <tbody>
            {sorted.map((ev) => (
              <EventRow
                key={ev.processedEventID}
                ev={ev}
                identifiers={identifiers}
                locations={locations}
              />
            ))}
          </tbody>
        </table>
      </div>
    </aside>
  );
}
