import React, { useCallback, useState } from 'react';
import './DropZone.css';

interface Props {
  onFile: (file: File) => void;
}

export default function DropZone({ onFile }: Props) {
  const [dragging, setDragging] = useState(false);

  const handleFile = useCallback(
    (file: File) => {
      if (!file.name.toLowerCase().endsWith('.json')) {
        alert('Please drop a JSON file.');
        return;
      }
      onFile(file);
    },
    [onFile]
  );

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragging(false);
      const file = e.dataTransfer.files[0];
      if (file) handleFile(file);
    },
    [handleFile]
  );

  const onInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) handleFile(file);
    },
    [handleFile]
  );

  return (
    <div
      className={`dropzone${dragging ? ' dropzone--active' : ''}`}
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
    >
      <div className="dropzone__inner">
        <svg className="dropzone__icon" viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <rect width="64" height="64" rx="12" fill="currentColor" opacity="0.08" />
          <path d="M32 14v24M20 26l12-12 12 12" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M16 46h32" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        </svg>
        <h1 className="dropzone__title">DataExplorer</h1>
        <p className="dropzone__subtitle">
          Drop a Standardised Representation JSON file here
        </p>
        <label className="dropzone__button">
          Browse file
          <input
            type="file"
            accept=".json,application/json"
            onChange={onInputChange}
            style={{ display: 'none' }}
          />
        </label>
        <p className="dropzone__hint">Supports files up to 200 MB</p>
      </div>
    </div>
  );
}
