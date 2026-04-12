import { memo } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, CartesianGrid } from 'recharts';

const RETURN_PERIODS = ['1M', '3M', '6M', '1Y', '2Y', '3Y', '5Y'];

function ReturnsBars({ metrics, height = 200 }) {
  const data = RETURN_PERIODS
    .map(key => ({
      period: key,
      value: metrics?.[key] ?? null,
    }))
    .filter(d => d.value !== null);

  if (data.length === 0) {
    return (
      <div className="h-32 flex items-center justify-center text-text-muted text-sm">
        No return data available
      </div>
    );
  }

  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 10, bottom: 5, left: -10 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(42,42,62,0.5)" vertical={false} />
          <XAxis
            dataKey="period"
            tick={{ fontSize: 11, fill: '#9ca3af', fontWeight: 500 }}
            tickLine={false}
            axisLine={{ stroke: '#2a2a3e' }}
          />
          <YAxis
            tick={{ fontSize: 10, fill: '#6b7280' }}
            tickLine={false}
            axisLine={false}
            tickFormatter={v => `${v}%`}
            width={45}
          />
          <Tooltip
            cursor={false}
            contentStyle={{
              background: '#16162a',
              border: '1px solid #2a2a3e',
              borderRadius: '8px',
              fontSize: '12px',
              color: '#e8e8f0',
            }}
            labelStyle={{ color: '#9ca3af', marginBottom: 2 }}
            itemStyle={{ color: '#e8e8f0' }}
            formatter={(value) => [`${value > 0 ? '+' : ''}${value.toFixed(2)}%`, 'Return']}
          />
          <Bar dataKey="value" radius={[4, 4, 0, 0]} maxBarSize={40} activeBar={false}>
            {data.map((entry, i) => (
              <Cell
                key={i}
                fill={entry.value >= 0 ? '#22c55e' : '#f43f5e'}
                fillOpacity={0.85}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export default memo(ReturnsBars);
