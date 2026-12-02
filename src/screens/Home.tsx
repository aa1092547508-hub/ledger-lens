import { Bell, ExternalLink, FileUp, Plus, RefreshCw } from 'lucide-react'
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CRITERIA, listingScore, perSqm, portalLinks, STATUS, STATUS_ORDER, vsMedian } from '../core/home'
import { eur, num } from '../core/format'
import { kEur } from '../core/ppr'
import type { Development, Listing, ListingStatus } from '../core/types'
import { useBook, type AreaStat } from '../data/BookProvider'
import { AreaSheet, DEV_STATUS, DevelopmentSheet, ListingSheet, statusPill } from '../features/HomeForms'
import { Button, Card, cx, Empty, Seg } from '../ui/kit'
import type { Layers } from '../ui/HomeMap'

const HomeMap = lazy(() => import('../ui/HomeMap'))
const COUNTIES = ['Dublin', 'Wicklow', 'Kildare']

export default function Home() {
  const { data, session, backend, notify } = useBook()
  const web = session.mode === 'http' && !!backend
  const [months, setMonths] = useState<'12' | '24'>('12')
  const [areas, setAreas] = useState<AreaStat[]>([])
  const [meta, setMeta] = useState<{ total: number; latest: string | null; sync: { value: string; at: string } | null; pending: number } | null>(null)
  const [locating, setLocating] = useState(false)
  const [layers, setLayers] = useState<Layers>({ listings: true, sold: true, devs: true })
  const [filter, setFilter] = useState<ListingStatus | 'active'>('active')
  const [busy, setBusy] = useState(false)
  const [sheet, setSheet] = useState<{ kind: 'listing'; item?: Listing } | { kind: 'dev'; item?: Development } | { kind: 'area'; item: AreaStat } | null>(null)
  const [focus, setFocus] = useState<{ lat: number; lng: number } | null>(null)
  const file = useRef<HTMLInputElement>(null)

  const load = useCallback(async (): Promise<number> => {
    if (!backend) return 0
    try { const r = await backend.home.areas(Number(months)); setAreas(r.areas); setMeta({ total: r.total, latest: r.latest, sync: r.sync, pending: r.pending }); return r.pending }
    catch (e) { notify((e as Error).message); return 0 }
  }, [backend, months, notify])
  useEffect(() => {
    if (!web || !backend) return
    let stop = false
    ;(async () => {
      let pending = (await load()) ?? 0
      // Locate remaining areas in the background while the map is open (server keeps to 1 request/s).
      for (let i = 0; i < 6 && pending > 0 && !stop; i++) {
        setLocating(true)
        try { await backend.home.locateMore() } catch { break }
        if (stop) break
        pending = (await load()) ?? 0
      }
      setLocating(false)
    })()
    return () => { stop = true }
  }, [web, backend, load])

  const medianOf = useMemo(() => {
    const m = new Map(areas.map(a => [a.area.toLowerCase(), a.median]))
    return (area?: string) => (area ? m.get(area.trim().toLowerCase()) ?? null : null)
  }, [areas])

  const sync = async () => {
    if (!backend) return
    setBusy(true)
    try {
      const r = await backend.home.sync()
      notify(r.skipped ? '刚刚同步过，稍后再试' : `成交价已更新：新增 ${r.added ?? 0} 条`)
      await load()
    } catch (e) { notify((e as Error).message) } finally { setBusy(false) }
  }
  const upload = async (f: File) => {
    if (!backend) return
    setBusy(true)
    try { const r = await backend.home.upload(f); notify(`导入 ${r.rows} 条，新增 ${r.added} 条`); await load() }
    catch (e) { notify((e as Error).message) } finally { setBusy(false) }
  }

  const listings = [...data.listings]
    .filter(l => (filter === 'active' ? l.status !== 'dropped' : l.status === filter))
    .sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) || (listingScore(b) ?? 0) - (listingScore(a) ?? 0))
  const viewed = data.listings.filter(l => l.viewings?.length)
  const hotNew = [...areas].filter(a => a.new_n >= 3).sort((a, b) => b.new_n - a.new_n).slice(0, 8)
  const syncInfo = (() => { try { return meta?.sync ? JSON.parse(meta.sync.value) as { report?: string[] } : null } catch { return null } })()
  const syncFailed = !!syncInfo?.report?.length && syncInfo.report.every(r => /HTTP|fetch|error/i.test(r))

  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
      <Card className="md:col-span-12" title="地图" action={web && <Seg<'12' | '24'> label="时间范围" value={months} onChange={setMonths} options={[['12', '近 12 个月'], ['24', '近 24 个月']]} />}>
        {web ? (
          <>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {([['listings', '我的房源'], ['sold', '成交价'], ['devs', '新盘']] as const).map(([k, l]) => (
                <button key={k} type="button" aria-pressed={layers[k]} onClick={() => setLayers(x => ({ ...x, [k]: !x[k] }))}
                  className={cx('h-9 rounded-full px-3.5 text-sm transition', layers[k] ? 'bg-ink text-panel' : 'bg-panel-2 text-ink-2')}>{l}</button>
              ))}
            </div>
            <Suspense fallback={<div className="h-[420px] rounded-[12px] bg-panel-2" />}>
              <HomeMap listings={data.listings} developments={data.developments} areas={areas} layers={layers} focus={focus}
                onArea={a => setSheet({ kind: 'area', item: a })} onListing={l => setSheet({ kind: 'listing', item: l })} onDevelopment={d => setSheet({ kind: 'dev', item: d })} />
            </Suspense>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-2">
              <span className="flex items-center gap-1">圆点 = 区域成交中位数（越深越贵，越大成交越多），点开看明细</span>
              <span className="flex items-center gap-1"><i className="inline-block h-3 w-6 rounded-full bg-ink" />我的房源要价</span>
              <span className="flex items-center gap-1"><i className="inline-block h-3 w-6 rounded-full border-2 border-ink" />新盘</span>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-sm">
              <span className="text-ink-2">{meta?.total ? `成交价登记册：${meta.total.toLocaleString()} 条，最新成交 ${meta.latest}${meta.sync ? ` · 上次同步 ${meta.sync.at.slice(0, 10)}` : ''}` : '还没有成交价数据。'}{' '}每周一自动更新。{locating && meta?.pending ? ` 正在为 ${meta.pending} 个区域定位…` : ''}</span>
              <span className="flex gap-2">
                <Button size="sm" variant="soft" disabled={busy} onClick={() => void sync()}><RefreshCw size={15} className={busy ? 'animate-spin' : ''} />立即同步</Button>
                <input ref={file} type="file" accept=".csv,text/csv" hidden onChange={e => { const f = e.target.files?.[0]; if (f) void upload(f); e.target.value = '' }} />
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => file.current?.click()}><FileUp size={15} />上传 CSV</Button>
              </span>
            </div>
            {syncFailed && <p className="mt-2 text-xs text-red">自动下载登记册失败（{syncInfo!.report![0]}）。可以在 propertypriceregister.ie 按县、按年份下载 CSV，再点"上传 CSV"。</p>}
          </>
        ) : <Empty>地图、区域成交价需要网页版（Vercel 部署的那个网站）。这里可以先记录房源和看房。</Empty>}
      </Card>

      <Card title="房源清单" className="md:col-span-7" action={<Button size="sm" variant="soft" onClick={() => setSheet({ kind: 'listing' })}><Plus size={16} />添加</Button>}>
        <div className="-mx-1 mb-2 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {(['active', ...STATUS_ORDER] as const).map(s => (
            <button key={s} type="button" aria-pressed={filter === s} onClick={() => setFilter(s)}
              className={cx('h-8 shrink-0 rounded-full px-3 text-sm', filter === s ? 'bg-ink text-panel' : 'bg-panel-2')}>{s === 'active' ? '进行中' : STATUS[s]}</button>
          ))}
        </div>
        {listings.length ? listings.map(l => {
          const med = medianOf(l.area), d = vsMedian(num(l.price), med), sc = listingScore(l), psm = perSqm(l)
          return (
            <button key={l.id} type="button" onClick={() => { setSheet({ kind: 'listing', item: l }); if (l.lat != null && l.lng != null) setFocus({ lat: l.lat, lng: l.lng }) }}
              className="flex w-full items-start justify-between gap-3 border-b border-line py-2.5 text-left last:border-0 hover:opacity-85">
              <span className="min-w-0">
                <span className="flex flex-wrap items-center gap-1.5"><span className="text-[15px] font-medium">{l.address}</span><span className={statusPill(l.status)}>{STATUS[l.status]}</span>{l.newBuild && <span className="rounded-full border border-hair px-2 py-0.5 text-xs">新房</span>}</span>
                <span className="block text-xs text-ink-2">{[l.area, l.beds && `${l.beds} 床`, l.type, l.ber && `BER ${l.ber}`, psm && `${eur(psm)}/m²`].filter(Boolean).join(' · ')}</span>
                {d != null && <span className={cx('text-xs', d > 0.1 ? 'text-red' : d < -0.05 ? 'text-good' : 'text-ink-2')}>比区域成交中位数{d >= 0 ? '高' : '低'} {Math.abs(Math.round(d * 100))}%</span>}
              </span>
              <span className="num shrink-0 text-right"><span className="block font-semibold">{eur(num(l.price))}</span>{sc != null && <span className="block text-xs text-ink-2">看房 {sc.toFixed(1)}/5</span>}</span>
            </button>
          )
        }) : <Empty>在 Daft / MyHome 上看到感兴趣的房子，就把地址和要价记在这里，会出现在地图上，还能和区域成交价对比。</Empty>}
      </Card>

      <Card title="找房 · 提醒" className="md:col-span-5">
        <p className="text-sm text-ink-2">Daft 和 MyHome 都有免费的保存搜索邮件提醒，新房源一上线就会发到你的邮箱。</p>
        <div className="mt-3 grid gap-2">
          {COUNTIES.map(c => { const p = portalLinks(c); return (
            <div key={c} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px]">
              <b className="w-16 font-medium">{c}</b>
              <a className="inline-flex items-center gap-1 underline underline-offset-2" href={p.daft} target="_blank" rel="noreferrer">Daft 在售<ExternalLink size={13} /></a>
              <a className="inline-flex items-center gap-1 underline underline-offset-2" href={p.daftNew} target="_blank" rel="noreferrer">Daft 新房<ExternalLink size={13} /></a>
              <a className="inline-flex items-center gap-1 underline underline-offset-2" href={p.myhome} target="_blank" rel="noreferrer">MyHome<ExternalLink size={13} /></a>
            </div>
          ) })}
        </div>
        <p className="mt-3 flex items-start gap-2 rounded-[10px] bg-panel-2 p-3 text-sm"><Bell size={16} className="mt-0.5 shrink-0" />在 Daft 搜好条件后点 ♡ 保存，再到 MyDaft → Saved Searches 打开邮件提醒。</p>
      </Card>

      <Card title="新盘追踪" className="md:col-span-7" action={<Button size="sm" variant="soft" onClick={() => setSheet({ kind: 'dev' })}><Plus size={16} />添加</Button>}>
        {data.developments.length ? [...data.developments].sort((a, b) => (a.launch || '9') < (b.launch || '9') ? -1 : 1).map(d => (
          <button key={d.id} type="button" onClick={() => { setSheet({ kind: 'dev', item: d }); if (d.lat != null && d.lng != null) setFocus({ lat: d.lat, lng: d.lng }) }}
            className="flex w-full items-start justify-between gap-3 border-b border-line py-2.5 text-left last:border-0 hover:opacity-85">
            <span className="min-w-0"><span className="block text-[15px] font-medium">{d.name} <span className="rounded-full bg-panel-2 px-2 py-0.5 text-xs font-normal">{DEV_STATUS[d.status]}</span></span>
              <span className="block text-xs text-ink-2">{[d.area, d.developer, d.homeTypes, d.launch && `开售 ${d.launch}`, d.htb && '可能符合 HTB'].filter(Boolean).join(' · ')}</span></span>
            <span className="num shrink-0 font-semibold">{d.priceFrom ? `${kEur(d.priceFrom)}${d.priceTo ? '–' + kEur(d.priceTo) : '+'}` : '—'}</span>
          </button>
        )) : <Empty>把关注的新楼盘记在这里（名称、开发商、起价、开售时间），会显示在地图上。</Empty>}
      </Card>

      <Card title="新房成交热点" className="md:col-span-5">
        {web ? (hotNew.length ? hotNew.map(a => (
          <button key={a.area} type="button" onClick={() => setSheet({ kind: 'area', item: a })} className="flex w-full justify-between gap-3 border-b border-line py-2 text-left text-[15px] last:border-0 hover:opacity-80">
            <span>{a.area} <span className="text-xs text-ink-2">{a.county}</span></span>
            <span className="num">{a.new_n} 套 · {a.new_median ? kEur(a.new_median) : '—'}</span>
          </button>
        )) : <Empty>同步成交价后，这里会列出近期新房成交最多的区域（官方数据，价格已加回 13.5% VAT）。</Empty>) : <Empty>需要网页版。</Empty>}
      </Card>

      <Card title="看房对比" className="md:col-span-12">
        {viewed.length ? (
          <div className="-mx-1 overflow-x-auto px-1">
            <table className="num w-full min-w-[640px] text-sm">
              <thead className="text-ink-2"><tr><th className="py-2 text-left font-normal">房源</th><th className="text-right font-normal">要价</th>{CRITERIA.map(([k, l]) => <th key={k} className="text-right font-normal">{l}</th>)}<th className="text-right font-normal">总分</th></tr></thead>
              <tbody>{[...viewed].sort((a, b) => (listingScore(b) ?? 0) - (listingScore(a) ?? 0)).map(l => {
                const avg = (k: string) => { const xs = (l.viewings || []).map(v => num(v.scores?.[k])).filter(x => x > 0); return xs.length ? (xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(1) : '—' }
                return (
                  <tr key={l.id} onClick={() => setSheet({ kind: 'listing', item: l })} className="cursor-pointer border-t border-line hover:bg-panel-2">
                    <td className="max-w-[18ch] truncate py-2">{l.address}</td><td className="text-right">{kEur(num(l.price))}</td>
                    {CRITERIA.map(([k]) => <td key={k} className="text-right">{avg(k)}</td>)}
                    <td className="text-right font-semibold">{listingScore(l)?.toFixed(1) ?? '—'}</td>
                  </tr>
                )
              })}</tbody>
            </table>
          </div>
        ) : <Empty>在房源里"记录一次看房"并打分后，这里会把看过的房子放在一起比。</Empty>}
      </Card>

      {sheet?.kind === 'listing' && <ListingSheet open item={sheet.item} areaMedian={medianOf(sheet.item?.area)} onClose={() => setSheet(null)} />}
      {sheet?.kind === 'dev' && <DevelopmentSheet open item={sheet.item} onClose={() => setSheet(null)} />}
      {sheet?.kind === 'area' && <AreaSheet open area={sheet.item} months={Number(months)} onClose={() => setSheet(null)} />}
    </div>
  )
}
