import './ProgressOverlay.css';

interface Props {
  pct: number;
  label: string;
  filename: string;
}

export default function ProgressOverlay({ pct, label, filename }: Props) {
  return (
    <div className="progress-overlay">
      <div className="progress-card">
        <p className="progress-filename">{filename}</p>
        <p className="progress-label">{label}</p>
        <div className="progress-track">
          <div className="progress-bar" style={{ width: `${pct}%` }} />
        </div>
        <p className="progress-pct">{pct}%</p>
      </div>
    </div>
  );
}
