import { PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import type { EventTypeCount } from '../../lib/types';
import './EventTypeChart.css';

const COLOURS = ['#6366f1', '#10b981', '#f59e0b', '#06b6d4', '#ec4899', '#8b5cf6', '#94a3b8'];

interface Props {
  counts: EventTypeCount[];
}

export default function EventTypeChart({ counts }: Props) {
  return (
    <div className="event-type-chart">
      <h3 className="sidepanel-section-title">Event Types</h3>
      <ResponsiveContainer width="100%" height={180}>
        <PieChart>
          <Pie
            data={counts}
            dataKey="count"
            nameKey="eventType"
            cx="50%"
            cy="50%"
            outerRadius={64}
            innerRadius={36}
            paddingAngle={2}
          >
            {counts.map((_, i) => (
              <Cell key={i} fill={COLOURS[i % COLOURS.length]} />
            ))}
          </Pie>
          <Tooltip
            contentStyle={{ background: '#1e293b', border: '1px solid #334155', borderRadius: 8, fontSize: 12 }}
            itemStyle={{ color: '#e2e8f0' }}
          />
          <Legend
            iconType="circle"
            iconSize={8}
            formatter={(val) => <span style={{ color: '#94a3b8', fontSize: 11 }}>{val}</span>}
          />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}
