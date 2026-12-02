import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { compactEur, eur } from '../core/format'

export const SLOT = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)', 'var(--s5)', 'var(--s6)']
export const slotFor = (i: number, cat: string) => (cat === '其他' ? 'var(--s-other)' : SLOT[i % SLOT.length])

const tip = {
  contentStyle: { background: 'var(--panel)', border: '1px solid var(--hair)', borderRadius: 10, color: 'var(--ink)', fontSize: 13, boxShadow: '0 8px 24px #0002' },
  labelStyle: { color: 'var(--ink-2)', marginBottom: 2 },
  itemStyle: { color: 'var(--ink)', padding: 0 },
}
const axis = { stroke: 'var(--ink-2)', fontSize: 12, tickLine: false, axisLine: false }

export function NetWorthArea({ points, height = 150 }: { points: { m: string; v: number }[]; height?: number }) {
  if (points.length < 2) return <p className="grid place-items-center text-sm text-ink-2" style={{ height }}>每月更新一次账户余额，这里会画出净资产曲线</p>
  const label = (m: string) => `${Number(m.slice(5))}月`
  return (
    <div style={{ height }} aria-label="净资产走势图" role="img">
      <ResponsiveContainer>
        <AreaChart data={points} margin={{ top: 8, right: 4, bottom: 0, left: 4 }}>
          <defs>
            <linearGradient id="nwfill" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="var(--s1)" stopOpacity={0.28} />
              <stop offset="1" stopColor="var(--s1)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <XAxis dataKey="m" tickFormatter={label} {...axis} interval="preserveStartEnd" minTickGap={24} />
          <YAxis hide domain={['dataMin - 1000', 'dataMax + 1000']} />
          <Tooltip {...tip} formatter={(v) => [eur(Number(v)), '净资产']} labelFormatter={(m) => String(m)} cursor={{ stroke: 'var(--hair)' }} />
          <Area type="monotone" dataKey="v" stroke="var(--s1)" strokeWidth={2} fill="url(#nwfill)" activeDot={{ r: 5, stroke: 'var(--panel)', strokeWidth: 2 }} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

export function CashflowBars({ rows, height = 220 }: { rows: { m: string; inc: number; exp: number }[]; height?: number }) {
  return (
    <div style={{ height }} role="img" aria-label="近几个月收入与支出柱状图">
      <ResponsiveContainer>
        <BarChart data={rows} margin={{ top: 8, right: 0, bottom: 0, left: 0 }} barGap={2} barCategoryGap="28%">
          <CartesianGrid vertical={false} stroke="var(--grid)" />
          <XAxis dataKey="m" tickFormatter={m => `${Number(String(m).slice(5))}月`} {...axis} />
          <YAxis tickFormatter={compactEur} {...axis} width={48} />
          <Tooltip {...tip} cursor={{ fill: 'var(--panel-2)' }} labelFormatter={m => String(m)} formatter={(v, n) => [eur(Number(v)), n === 'inc' ? '收入' : '支出']} />
          <Bar dataKey="inc" fill="var(--s1)" radius={[4, 4, 0, 0]} maxBarSize={22} />
          <Bar dataKey="exp" fill="var(--s2)" radius={[4, 4, 0, 0]} maxBarSize={22} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export function Donut({ slices, total, size = 168, onPick }: { slices: { cat: string; value: number }[]; total: number; size?: number; onPick?(cat: string): void }) {
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label="支出分类占比">
      <ResponsiveContainer>
        <PieChart>
          <Pie data={slices} dataKey="value" nameKey="cat" innerRadius="64%" outerRadius="100%" paddingAngle={slices.length > 1 ? 1.5 : 0} stroke="var(--panel)" strokeWidth={2}
            startAngle={90} endAngle={-270} isAnimationActive animationDuration={700}
            onClick={(d) => onPick?.(String((d as { cat?: string }).cat))}>
            {slices.map((s, i) => <Cell key={s.cat} fill={slotFor(i, s.cat)} cursor={onPick ? 'pointer' : undefined} />)}
          </Pie>
          <Tooltip {...tip} formatter={(v, n) => [`${eur(Number(v))} · ${total ? Math.round((Number(v) / total) * 100) : 0}%`, String(n)]} />
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
        <div>
          <div className="text-xs text-ink-2">本月支出</div>
          <div className="font-display text-xl font-semibold">{eur(total)}</div>
        </div>
      </div>
    </div>
  )
}
