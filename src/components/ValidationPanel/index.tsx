import { useState } from 'react';
import type { ValidationReport, ValidationIssue, ValidationSeverity } from '../../lib/types';
import './ValidationPanel.css';

interface Props {
  report: ValidationReport;
  filename: string;
  onDismiss: () => void;
}

const SEVERITY_LABEL: Record<ValidationSeverity, string> = {
  error: 'Error',
  warning: 'Warning',
  info: 'Info',
};

const SEVERITY_ORDER: Record<ValidationSeverity, number> = {
  error: 0, warning: 1, info: 2,
};

function IssueRow({ issue }: { issue: ValidationIssue }) {
  const [expanded, setExpanded] = useState(false);
  const hasDetails = (issue.count != null && issue.count > 1) || (issue.examples && issue.examples.length > 0);

  return (
    <li className={`vi vi--${issue.severity}`}>
      <div className="vi__header" onClick={() => hasDetails && setExpanded(x => !x)}>
        <span className={`vi__badge vi__badge--${issue.severity}`}>
          {SEVERITY_LABEL[issue.severity]}
        </span>
        <span className="vi__code">{issue.code}</span>
        <span className="vi__msg">{issue.message}</span>
        {hasDetails && (
          <span className="vi__chevron">{expanded ? '▲' : '▼'}</span>
        )}
      </div>
      {expanded && hasDetails && (
        <div className="vi__detail">
          {issue.count != null && (
            <span className="vi__detail-count">{issue.count.toLocaleString()} instance(s)</span>
          )}
          {issue.examples && issue.examples.length > 0 && (
            <span className="vi__detail-examples">
              Examples: {issue.examples.map((e, i) => (
                <code key={i}>{e}</code>
              ))}
            </span>
          )}
        </div>
      )}
    </li>
  );
}

export default function ValidationPanel({ report, filename, onDismiss }: Props) {
  const [collapsed, setCollapsed] = useState(false);

  const errors   = report.issues.filter(i => i.severity === 'error');
  const warnings = report.issues.filter(i => i.severity === 'warning');
  const infos    = report.issues.filter(i => i.severity === 'info');

  // If all issues are 'info' severity and the report is valid, auto-collapse
  const autoCollapse = report.isValid && errors.length === 0 && warnings.length === 0;
  const isCollapsed = collapsed || (autoCollapse && collapsed === false && infos.length > 0 ? true : collapsed);

  const sorted = [...report.issues].sort(
    (a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]
  );

  const headerClass = errors.length > 0
    ? 'vp--error'
    : warnings.length > 0
    ? 'vp--warning'
    : 'vp--info';

  const summary = [
    errors.length > 0   && `${errors.length} error${errors.length > 1 ? 's' : ''}`,
    warnings.length > 0 && `${warnings.length} warning${warnings.length > 1 ? 's' : ''}`,
    infos.length > 0    && `${infos.length} notice${infos.length > 1 ? 's' : ''}`,
  ].filter(Boolean).join(' · ');

  const scopeNote = report.totalEvents > 0
    ? `Checked ${report.checkedEvents < report.totalEvents
        ? `first ${report.checkedEvents.toLocaleString()} of ${report.totalEvents.toLocaleString()} events`
        : `all ${report.totalEvents.toLocaleString()} events`
      }.`
    : '';

  return (
    <div className={`vp ${headerClass}${isCollapsed ? ' vp--collapsed' : ''}`}>
      <div className="vp__header">
        <button
          className="vp__toggle"
          onClick={() => setCollapsed(x => !x)}
          aria-expanded={!isCollapsed}
          aria-label="Toggle validation report"
        >
          <span className="vp__icon" aria-hidden="true">
            {errors.length > 0 ? '✖' : warnings.length > 0 ? '⚠' : 'ℹ'}
          </span>
          <span className="vp__title">
            Schema validation — <em>{filename}</em>
          </span>
          <span className="vp__summary">{summary}</span>
          <span className="vp__chevron">{isCollapsed ? '▼' : '▲'}</span>
        </button>
        <button className="vp__dismiss" onClick={onDismiss} aria-label="Dismiss validation report">
          ✕
        </button>
      </div>

      {!isCollapsed && (
        <div className="vp__body">
          {scopeNote && <p className="vp__scope">{scopeNote}</p>}
          {sorted.length === 0 ? (
            <p className="vp__clean">No issues found. File conforms to schema v1.6.</p>
          ) : (
            <ul className="vp__list">
              {sorted.map((issue, i) => (
                <IssueRow key={i} issue={issue} />
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
