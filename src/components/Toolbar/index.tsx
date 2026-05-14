import type { DatasetMeta } from '../../lib/types';
import './Toolbar.css';

interface Props {
  meta: DatasetMeta;
  groupingMode: 'individual' | 'grouped';
  onGroupingChange: (mode: 'individual' | 'grouped') => void;
  filter: string;
  onFilterChange: (val: string) => void;
  onResetLayout: () => void;
  onNewFile: () => void;
}

export default function Toolbar({
  meta,
  groupingMode,
  onGroupingChange,
  filter,
  onFilterChange,
  onResetLayout,
  onNewFile,
}: Props) {
  return (
    <header className="toolbar">
      <div className="toolbar__brand">
        <span className="toolbar__logo">DataExplorer</span>
        {meta.cspOrganisationName && (
          <span className="toolbar__meta-chip">{meta.cspOrganisationName}</span>
        )}
        {meta.standardisedRepresentationType && (
          <span className="toolbar__meta-chip toolbar__meta-chip--type">
            {meta.standardisedRepresentationType}
          </span>
        )}
      </div>

      <div className="toolbar__stats">
        <span className="toolbar__stat">
          <span className="toolbar__stat-val">{meta.totalEvents.toLocaleString()}</span>
          <span className="toolbar__stat-lbl">events</span>
        </span>
        <span className="toolbar__stat">
          <span className="toolbar__stat-val">{meta.totalIdentifiers.toLocaleString()}</span>
          <span className="toolbar__stat-lbl">identifiers</span>
        </span>
        <span className="toolbar__stat">
          <span className="toolbar__stat-val">{meta.totalLocations.toLocaleString()}</span>
          <span className="toolbar__stat-lbl">locations</span>
        </span>
      </div>

      <div className="toolbar__controls">
        <div className="toggle-group" role="group" aria-label="Identifier grouping">
          <button
            className={`toggle-btn${groupingMode === 'individual' ? ' toggle-btn--active' : ''}`}
            onClick={() => onGroupingChange('individual')}
          >
            Individual
          </button>
          <button
            className={`toggle-btn${groupingMode === 'grouped' ? ' toggle-btn--active' : ''}`}
            onClick={() => onGroupingChange('grouped')}
          >
            Grouped
          </button>
        </div>

        <input
          className="toolbar__filter"
          type="search"
          placeholder="Filter identifiers…"
          value={filter}
          onChange={(e) => onFilterChange(e.target.value)}
          aria-label="Filter identifiers"
        />

        <button className="toolbar__icon-btn" onClick={onResetLayout} title="Reset graph layout">
          <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path d="M4 10a6 6 0 1 1 1.5 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            <path d="M4 14V10H8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>

        <button className="toolbar__icon-btn toolbar__icon-btn--new" onClick={onNewFile} title="Load new file">
          <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path d="M5 10H15M10 5v10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </button>
      </div>
    </header>
  );
}
