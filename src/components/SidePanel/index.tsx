import { useState } from 'react';
import type { DatasetStats, RawLocation } from '../../lib/types';
import TopIdentifiers from './TopIdentifiers';
import TimelineChart from './TimelineChart';
import EventTypeChart from './EventTypeChart';
import GeoMap from './GeoMap';
import './SidePanel.css';

interface Props {
  stats: DatasetStats;
  locations: Record<string, RawLocation>;
  onFocusIdentifier: (id: string) => void;
}

type Section = 'identifiers' | 'timeline' | 'types' | 'map';

export default function SidePanel({ stats, locations, onFocusIdentifier }: Props) {
  const [open, setOpen] = useState<Set<Section>>(
    new Set(['identifiers', 'timeline', 'types', 'map'])
  );

  const toggle = (s: Section) =>
    setOpen((prev) => {
      const next = new Set(prev);
      next.has(s) ? next.delete(s) : next.add(s);
      return next;
    });

  const Section = ({
    id,
    label,
    children,
  }: {
    id: Section;
    label: string;
    children: React.ReactNode;
  }) => (
    <div className="sidepanel-section">
      <button
        className="sidepanel-section__toggle"
        onClick={() => toggle(id)}
        aria-expanded={open.has(id)}
      >
        {label}
        <span className="sidepanel-section__chevron">{open.has(id) ? '▲' : '▼'}</span>
      </button>
      {open.has(id) && <div className="sidepanel-section__body">{children}</div>}
    </div>
  );

  return (
    <aside className="sidepanel">
      <Section id="identifiers" label="Top Identifiers">
        <TopIdentifiers items={stats.topIdentifiers} onFocus={onFocusIdentifier} />
      </Section>
      <Section id="timeline" label="Activity Timeline">
        <TimelineChart timeline={stats.timeline} />
      </Section>
      <Section id="types" label="Event Types">
        <EventTypeChart counts={stats.eventTypeCounts} />
      </Section>
      <Section id="map" label="Cell Tower Map">
        <GeoMap locations={locations} />
      </Section>
    </aside>
  );
}
