import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
} from 'recharts';
import type { TimelineBucket } from '../../lib/types';
import './TimelineChart.css';

interface Props {
  timeline: TimelineBucket[];
}

// Downsample to at most N buckets by aggregating into week/month groups
function downsample(buckets: TimelineBucket[], maxPoints: number): { label: string; count: number }[] {
  if (buckets.length <= maxPoints) {
    return buckets.map((b) => ({ label: b.label, count: b.count }));
  }

  // Group by ISO week (YYYY-WXX) or month (YYYY-MM)
  const useWeek = buckets.length <= maxPoints * 7;
  const grouped = new Map<string, number>();
  for (const b of buckets) {
    let key: string;
    if (useWeek) {
      const d = new Date(b.date);
      const week = Math.ceil(
        ((d.getTime() - new Date(d.getFullYear(), 0, 1).getTime()) / 86400000 + 1) / 7
      );
      key = `${d.getFullYear()}-W${String(week).padStart(2, '0')}`;
    } else {
      key = b.label.slice(0, 7); // YYYY-MM
    }
    grouped.set(key, (grouped.get(key) ?? 0) + b.count);
  }
  return Array.from(grouped.entries()).map(([label, count]) => ({ label, count }));
}

export default function TimelineChart({ timeline }: Props) {
  const data = downsample(timeline, 90);
  const total = data.reduce((s, d) => s + d.count, 0);

  return (
    <div className="timeline-chart">
      <div className="sidepanel-section-title-row">
        <h3 className="sidepanel-section-title">Activity Timeline</h3>
        <span className="timeline-chart__total">{total.toLocaleString()} events</span>
      </div>
      <ResponsiveContainer width="100%" height={120}>
        <BarChart data={data} margin={{ top: 0, right: 4, bottom: 0, left: -24 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fill: '#475569', fontSize: 9 }}
            tickLine={false}
            axisLine={false}
            interval="preserveStartEnd"
          />
          <YAxis
            tick={{ fill: '#475569', fontSize: 9 }}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            contentStyle={{ background: '#1e293b', border: '1px solid #334155', borderRadius: 8, fontSize: 12 }}
            labelStyle={{ color: '#e2e8f0' }}
            itemStyle={{ color: '#a5b4fc' }}
            cursor={{ fill: '#334155' }}
          />
          <Bar dataKey="count" fill="#6366f1" radius={[2, 2, 0, 0]} name="Events" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
