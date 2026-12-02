import { ExternalLink, LocateFixed, Plus, Star, Trash2 } from 'lucide-react'
import { lazy, Suspense, useEffect, useState } from 'react'
import { BERS, CRITERIA, HOME_TYPES, STATUS, STATUS_ORDER, viewingScore, withPrice } from '../core/home'
import { eur, isoDate, isoMonth, num, uid } from '../core/format'
import { kEur } from '../core/ppr'
import type { Development, Listing, ListingStatus, Viewing } from '../core/types'
import { useBook, type AreaStat, type SoldSale } from '../data/BookProvider'
import { Button, cx, Empty, Field, Sheet } from '../ui/kit'

const HomeMap = lazy(() => import('../ui/HomeMap'))

const safeUrl = (u?: string) => (u && /^https:\/\//i.test(u) ? u : undefined)

function Stars({ value, onChange, label }: { value: number; onChange(v: number): void; label: string }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1">
      <span className="text-[15px]">{label}</span>
      <span className="flex" role="radiogroup" aria-label={label}>
        {[1, 2, 3, 4, 5].map(i => (
          <button key={i} type="button" role="radio" aria-checked={value === i} aria-label={`${i} 分`} onClick={() => onChange(value === i ? 0 : i)} className="grid size-9 place-items-center">
            <Star size={20} className={i <= value ? 'fill-[var(--s4)] text-[var(--s4)]' : 'text-hair'} />
          </button>
        ))}
      </span>
    </div>
  )
}

/** Location picker: geocode the address (web build) or tap the mini map. */
function Locate({ address, lat, lng, onChange }: { address: string; lat?: number; lng?: number; onChange(p: { lat?: number; lng?: number }): void }) {
  const { backend, session, notify } = useBook()
  const [busy, setBusy] = useState(false)
  const [show, setShow] = useState(lat != null)
  if (session.mode !== 'http') return <p className="text-xs text-ink-2">地图定位只在网页版可用。</p>
  const find = async () => {
    if (!backend || address.trim().length < 3) return
    setBusy(true)
    try { const p = await backend.home.geocode(address); onChange(p); setShow(true) }
    catch (e) { notify((e as Error).message); setShow(true) }
    finally { setBusy(false) }
  }
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="soft" onClick={() => void find()} disabled={busy || address.trim().length < 3}><LocateFixed size={16} />{busy ? '定位中…' : '按地址定位'}</Button>
        <Button size="sm" variant="ghost" onClick={() => setShow(v => !v)}>{show ? '收起地图' : '在地图上选'}</Button>
        {lat != null && <span className="self-center text-xs text-ink-2">已定位</span>}
      </div>
      {show && (
        <Suspense fallback={<div className="h-[220px] rounded-[12px] bg-panel-2" />}>
          <HomeMap height={220} pick={{ lat, lng, onPick: onChange }} layers={{ listings: false, sold: false, devs: false }} />
          <p className="text-xs text-ink-2">点地图任意位置可以手动放置/移动标记。</p>
        </Suspense>
      )}
    </div>
  )
}

/* ---------------- listing ---------------- */

export function ListingSheet({ open, item, areaMedian, onClose }: { open: boolean; item?: Listing; areaMedian?: number | null; onClose(): void }) {
  const { saveListing, deleteListing } = useBook()
  const [f, setF] = useState<Listing>(() => item || { id: uid(), address: '', price: 0, status: 'watching', added: isoDate() })
  const [price, setPrice] = useState(item?.price ? String(item.price) : '')
  const [vEdit, setVEdit] = useState<Viewing | null>(null)
  const [armed, setArmed] = useState(false)
  const set = (p: Partial<Listing>) => setF(x => ({ ...x, ...p }))
  const save = () => {
    const next = withPrice({ ...f, address: f.address.trim().slice(0, 200), url: safeUrl(f.url?.trim()) }, Math.round(num(price)), isoDate())
    void saveListing(next); onClose()
  }
  const addViewing = (v: Viewing) => { set({ viewings: [...(f.viewings || []).filter(x => x.id !== v.id), v], status: f.status === 'watching' || f.status === 'booked' ? 'viewed' : f.status }); setVEdit(null) }
  const p = num(price)
  return (
    <Sheet open={open} onClose={onClose} title={item ? '房源' : '添加房源'} wide footer={<>
      {item && <Button variant="danger" className="mr-auto" onClick={() => (armed ? (void deleteListing(item.id), onClose()) : setArmed(true))}><Trash2 size={16} />{armed ? '再点一次确认' : '删除'}</Button>}
      <Button variant="ghost" onClick={onClose}>取消</Button>
      <Button disabled={!f.address.trim() || !(p > 0)} onClick={save}>保存</Button>
    </>}>
      <div className="grid gap-3">
        <Field label="地址"><input value={f.address} onChange={e => set({ address: e.target.value })} placeholder="如 12 Oak Drive, Greystones, Co. Wicklow" className="field" /></Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="区域（用于对比成交价）"><input value={f.area || ''} onChange={e => set({ area: e.target.value })} placeholder="Greystones / Dublin 18" className="field" /></Field>
          <Field label="要价 €" hint={areaMedian && p ? `区域成交中位数 ${kEur(areaMedian)}，${p >= areaMedian ? '高' : '低'} ${Math.abs(Math.round((p / areaMedian - 1) * 100))}%` : undefined}>
            <input inputMode="numeric" value={price} onChange={e => setPrice(e.target.value)} className="field num" />
          </Field>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <Field label="卧室"><input inputMode="numeric" value={f.beds ?? ''} onChange={e => set({ beds: num(e.target.value) || undefined })} className="field" /></Field>
          <Field label="面积 m²"><input inputMode="numeric" value={f.sqm ?? ''} onChange={e => set({ sqm: num(e.target.value) || undefined })} className="field" /></Field>
          <Field label="BER"><select value={f.ber || ''} onChange={e => set({ ber: e.target.value || undefined })} className="field"><option value="">—</option>{BERS.map(b => <option key={b}>{b}</option>)}</select></Field>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Field label="类型"><select value={f.type || ''} onChange={e => set({ type: e.target.value || undefined })} className="field"><option value="">—</option>{HOME_TYPES.map(t => <option key={t}>{t}</option>)}</select></Field>
          <Field label="状态"><select value={f.status} onChange={e => set({ status: e.target.value as ListingStatus })} className="field">{STATUS_ORDER.map(s => <option key={s} value={s}>{STATUS[s]}</option>)}</select></Field>
        </div>
        <Field label="链接（Daft / MyHome 房源页）"><input value={f.url || ''} onChange={e => set({ url: e.target.value })} placeholder="https://www.daft.ie/…" className="field" inputMode="url" /></Field>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!f.newBuild} onChange={e => set({ newBuild: e.target.checked })} className="size-4 accent-[var(--ink)]" />新房（New build）</label>
        <Locate address={f.address} lat={f.lat} lng={f.lng} onChange={pt => set(pt)} />
        <Field label="备注"><textarea value={f.note || ''} onChange={e => set({ note: e.target.value })} rows={2} className="w-full rounded-[10px] bg-panel-2 p-3 text-[16px] outline-none focus:ring-2 focus:ring-ink" /></Field>

        {(f.priceHistory?.length ?? 0) > 1 && (
          <div className="text-sm"><div className="mb-1 text-ink-2">价格变化</div>
            {f.priceHistory!.map((h, i) => <div key={i} className="num flex justify-between border-b border-line py-1 last:border-0"><span>{h.date}</span><span>{eur(h.price)}</span></div>)}
          </div>
        )}

        <div className="border-t border-line pt-3">
          <div className="mb-2 flex items-center justify-between"><b className="font-semibold">看房记录</b>
            <Button size="sm" variant="soft" onClick={() => setVEdit({ id: uid(), date: isoDate(), scores: {} })}><Plus size={16} />记录一次看房</Button></div>
          {(f.viewings || []).map(v => {
            const s = viewingScore(v)
            return (
              <button key={v.id} type="button" onClick={() => setVEdit(v)} className="flex w-full items-start justify-between gap-3 border-b border-line py-2 text-left last:border-0 hover:opacity-80">
                <span className="min-w-0"><span className="block text-[15px]">{v.date}</span><span className="block truncate text-xs text-ink-2">{[v.pros && `优点：${v.pros}`, v.cons && `缺点：${v.cons}`].filter(Boolean).join(' · ')}</span></span>
                <span className="num shrink-0 font-semibold">{s ? s.toFixed(1) + ' / 5' : '—'}</span>
              </button>
            )
          })}
          {!f.viewings?.length && !vEdit && <Empty>看完房给各项打分，之后可以横向对比。</Empty>}
          {vEdit && <ViewingForm v={vEdit} onSave={addViewing} onCancel={() => setVEdit(null)} onDelete={() => { set({ viewings: (f.viewings || []).filter(x => x.id !== vEdit.id) }); setVEdit(null) }} />}
        </div>
      </div>
    </Sheet>
  )
}

function ViewingForm({ v, onSave, onCancel, onDelete }: { v: Viewing; onSave(v: Viewing): void; onCancel(): void; onDelete(): void }) {
  const [x, setX] = useState<Viewing>(v)
  return (
    <div className="mt-2 grid gap-2 rounded-[12px] bg-panel-2 p-3">
      <Field label="看房日期"><input type="date" value={x.date} onChange={e => setX({ ...x, date: e.target.value })} className="field bg-panel" /></Field>
      <div>{CRITERIA.map(([k, label]) => <Stars key={k} label={label} value={num(x.scores[k])} onChange={n => setX({ ...x, scores: { ...x.scores, [k]: n } })} />)}</div>
      <Field label="优点"><input value={x.pros || ''} onChange={e => setX({ ...x, pros: e.target.value })} className="field bg-panel" /></Field>
      <Field label="缺点 / 要注意的问题"><input value={x.cons || ''} onChange={e => setX({ ...x, cons: e.target.value })} placeholder="潮湿、噪音、需要翻新…" className="field bg-panel" /></Field>
      <div className="flex flex-wrap justify-end gap-2">
        <Button size="sm" variant="ghost" className="mr-auto text-red" onClick={onDelete}>删除这次记录</Button>
        <Button size="sm" variant="ghost" onClick={onCancel}>取消</Button>
        <Button size="sm" onClick={() => onSave(x)}>保存这次看房</Button>
      </div>
    </div>
  )
}

/* ---------------- development ---------------- */

const DEV_STATUS: Record<Development['status'], string> = { rumoured: '传闻', planning: '规划/审批中', launching: '即将开售', selling: '在售', soldout: '售罄' }

export function DevelopmentSheet({ open, item, onClose }: { open: boolean; item?: Development; onClose(): void }) {
  const { saveDevelopment, deleteDevelopment } = useBook()
  const [f, setF] = useState<Development>(() => item || { id: uid(), name: '', status: 'launching' })
  const [armed, setArmed] = useState(false)
  const set = (p: Partial<Development>) => setF(x => ({ ...x, ...p }))
  return (
    <Sheet open={open} onClose={onClose} title={item ? '新盘' : '添加新盘'} wide footer={<>
      {item && <Button variant="danger" className="mr-auto" onClick={() => (armed ? (void deleteDevelopment(item.id), onClose()) : setArmed(true))}><Trash2 size={16} />{armed ? '再点一次确认' : '删除'}</Button>}
      <Button variant="ghost" onClick={onClose}>取消</Button>
      <Button disabled={!f.name.trim()} onClick={() => { void saveDevelopment({ ...f, name: f.name.trim().slice(0, 80), url: safeUrl(f.url?.trim()) }); onClose() }}>保存</Button>
    </>}>
      <div className="grid gap-3">
        <Field label="楼盘名称"><input value={f.name} onChange={e => set({ name: e.target.value })} placeholder="如 Archers Wood" className="field" /></Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="开发商"><input value={f.developer || ''} onChange={e => set({ developer: e.target.value })} className="field" /></Field>
          <Field label="区域"><input value={f.area || ''} onChange={e => set({ area: e.target.value })} placeholder="Greystones" className="field" /></Field>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Field label="起价 €"><input inputMode="numeric" value={f.priceFrom ?? ''} onChange={e => set({ priceFrom: num(e.target.value) || undefined })} className="field num" /></Field>
          <Field label="最高价 €"><input inputMode="numeric" value={f.priceTo ?? ''} onChange={e => set({ priceTo: num(e.target.value) || undefined })} className="field num" /></Field>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Field label="状态"><select value={f.status} onChange={e => set({ status: e.target.value as Development['status'] })} className="field">{Object.entries(DEV_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
          <Field label="开售月份"><input type="month" value={f.launch || ''} min={isoMonth().slice(0, 4) + '-01'} onChange={e => set({ launch: e.target.value })} className="field" /></Field>
        </div>
        <Field label="户型"><input value={f.homeTypes || ''} onChange={e => set({ homeTypes: e.target.value })} placeholder="3 床半独立、4 床独立…" className="field" /></Field>
        <Field label="链接"><input value={f.url || ''} onChange={e => set({ url: e.target.value })} placeholder="https://…" className="field" inputMode="url" /></Field>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!f.htb} onChange={e => set({ htb: e.target.checked })} className="size-4 accent-[var(--ink)]" />可能符合 Help to Buy（以 Revenue 官方条件为准）</label>
        <Locate address={[f.name, f.area].filter(Boolean).join(', ')} lat={f.lat} lng={f.lng} onChange={pt => set(pt)} />
        <Field label="备注"><textarea value={f.note || ''} onChange={e => set({ note: e.target.value })} rows={2} className="w-full rounded-[10px] bg-panel-2 p-3 text-[16px] outline-none focus:ring-2 focus:ring-ink" /></Field>
      </div>
    </Sheet>
  )
}
export { DEV_STATUS }

/* ---------------- area sold prices ---------------- */

export function AreaSheet({ open, area, months, onClose }: { open: boolean; area?: AreaStat; months: number; onClose(): void }) {
  const { backend } = useBook()
  const [sales, setSales] = useState<SoldSale[] | null>(null)
  const [onlyNew, setOnlyNew] = useState(false)
  useEffect(() => {
    setSales(null)
    if (!open || !area || !backend) return
    backend.home.sales(area.area, Math.max(months, 24)).then(setSales).catch(() => setSales([]))
  }, [open, area, months, backend])
  if (!area) return <Sheet open={false} onClose={onClose} title=""><span /></Sheet>
  const list = (sales || []).filter(s => !onlyNew || s.new_build)
  return (
    <Sheet open={open} onClose={onClose} title={`${area.area} 成交价`} wide>
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-[12px] bg-panel-2 p-3"><div className="text-xs text-ink-2">近 {months} 个月中位数</div><div className="font-display text-xl font-semibold">{kEur(area.median)}</div></div>
        <div className="rounded-[12px] bg-panel-2 p-3"><div className="text-xs text-ink-2">成交套数</div><div className="font-display text-xl font-semibold">{area.n}</div></div>
        <div className="rounded-[12px] bg-panel-2 p-3"><div className="text-xs text-ink-2">新房中位数</div><div className="font-display text-xl font-semibold">{area.new_median ? kEur(area.new_median) : '—'}</div></div>
      </div>
      <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={onlyNew} onChange={e => setOnlyNew(e.target.checked)} className="size-4 accent-[var(--ink)]" />只看新房</label>
      <div className="mt-2">
        {sales === null ? <Empty>加载中…</Empty> : list.length ? list.map((s, i) => (
          <div key={i} className="flex items-start justify-between gap-3 border-b border-line py-2 last:border-0">
            <span className="min-w-0"><span className="block text-[15px]">{s.address}</span><span className="text-xs text-ink-2">{s.date}{s.new_build ? ' · 新房（已含 13.5% VAT）' : ''}</span></span>
            <span className="num shrink-0 font-medium">{eur(s.price)}</span>
          </div>
        )) : <Empty>没有记录</Empty>}
      </div>
      <p className="mt-3 text-xs text-ink-2">数据来源：Property Services Regulatory Authority 住宅成交价登记册（propertypriceregister.ie），为向 Revenue 申报的成交价，不含房屋面积等细节，也不是价格指数。</p>
      <div className="mt-2 flex flex-wrap gap-3 text-sm">
        <a className="inline-flex items-center gap-1 underline" href={`https://www.daft.ie/property-for-sale/${area.county.toLowerCase()}`} target="_blank" rel="noreferrer">在 Daft 看在售房源 <ExternalLink size={14} /></a>
      </div>
    </Sheet>
  )
}

export const statusPill = (s: ListingStatus) => cx('rounded-full px-2 py-0.5 text-xs',
  s === 'offer' ? 'bg-red/12 text-red' : s === 'viewed' ? 'bg-good/12 text-good' : s === 'booked' ? 'bg-[var(--s1)]/12 text-[var(--s1)]' : s === 'dropped' ? 'bg-panel-2 text-ink-2 line-through' : 'bg-panel-2')
