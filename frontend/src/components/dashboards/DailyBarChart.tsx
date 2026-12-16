import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const AXIS_TICK = { fontSize: 12, fill: "var(--color-text-muted)" };

/** Uma série por dia. Uma só cor, sem legenda: o título do painel diz o que é. */
export function DailyBarChart({
  data,
  seriesName,
  formatValue = (value) => value.toLocaleString("pt-PT"),
  compactAxis = false,
}: {
  data: Array<{ name: string; total: number }>;
  seriesName: string;
  formatValue?: (value: number) => string;
  /** Eixo em milhares/milhões, para valores em FCFA. */
  compactAxis?: boolean;
}) {
  return (
    <div className="h-64 px-3 py-5">
      <div className="h-full" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 4, right: 8, left: compactAxis ? 0 : -20, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--color-border)" />
            <XAxis dataKey="name" tick={AXIS_TICK} axisLine={false} tickLine={false} />
            <YAxis
              allowDecimals={false}
              tick={AXIS_TICK}
              axisLine={false}
              tickLine={false}
              tickFormatter={
                compactAxis
                  ? (v: number) => v.toLocaleString("pt-PT", { notation: "compact", maximumFractionDigits: 1 })
                  : undefined
              }
            />
            <Tooltip
              cursor={{ fill: "var(--color-surface-muted)" }}
              formatter={(value: number) => [formatValue(value), seriesName]}
              itemStyle={{ color: "var(--color-text)" }}
              contentStyle={{
                borderRadius: 8,
                border: "1px solid var(--color-border)",
                background: "var(--color-surface-elevated)",
                color: "var(--color-text)",
              }}
            />
            <Bar dataKey="total" name={seriesName} fill="var(--color-primary-600)" radius={[4, 4, 0, 0]} maxBarSize={40} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>{seriesName}</caption>
        <tbody>
          {data.map((d) => (
            <tr key={d.name}>
              <th scope="row">{d.name}</th>
              <td>{formatValue(d.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
