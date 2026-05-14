import type { TopIdentifierEntry } from '../../lib/types';
import './TopIdentifiers.css';

interface Props {
  items: TopIdentifierEntry[];
  onFocus: (identifierID: string) => void;
}

function formatDuration(secs: number): string {
  if (secs === 0) return '—';
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${secs % 60}s`;
  return `${secs}s`;
}

export default function TopIdentifiers({ items, onFocus }: Props) {
  const max = items[0]?.eventCount ?? 1;

  return (
    <div className="top-ids">
      <h3 className="sidepanel-section-title">Top Identifiers</h3>
      <ul className="top-ids__list">
        {items.map((item, i) => (
          <li
            key={item.identifierID}
            className="top-ids__item"
            onClick={() => onFocus(item.identifierID)}
            title={`Click to focus in graph\n${item.identifierID}`}
          >
            <span className="top-ids__rank">{i + 1}</span>
            <div className="top-ids__info">
              <div className="top-ids__row">
                <span className="top-ids__label">{item.display}</span>
                {item.typeName && (
                  <span className="top-ids__type">{item.typeName}</span>
                )}
              </div>
              <div className="top-ids__bar-wrap">
                <div
                  className="top-ids__bar"
                  style={{ width: `${(item.eventCount / max) * 100}%` }}
                />
              </div>
            </div>
            <div className="top-ids__counts">
              <span className="top-ids__count">{item.eventCount.toLocaleString()}</span>
              <span className="top-ids__dur">{formatDuration(item.totalDurationSeconds)}</span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
