import { describe, expect, it } from 'vitest'
import { areaOf, kEur, median, parsePPR } from './ppr'

describe('PPR', () => {
  it('derives areas', () => {
    expect(areaOf('12 OAK DRIVE, GREYSTONES, CO. WICKLOW', 'Wicklow')).toBe('Greystones')
    expect(areaOf('Apt 3, The Grange, Sandyford, Dublin 18', 'Dublin')).toBe('Dublin 18')
    expect(areaOf('5 Main St, Naas, Co Kildare', 'Kildare')).toBe('Naas')
    expect(areaOf('Ballymore Eustace', 'Kildare')).toBe('Kildare')
  })
  it('parses rows and adds VAT to new homes', () => {
    const csv = '"Date of Sale (dd/mm/yyyy)","Address","County","Eircode","Price (€)","Not Full Market Price","VAT Exclusive","Description of Property","Property Size Description"\n' +
      '"03/01/2026","1 Elm Park, Bray, Co. Wicklow","Wicklow","A98X1Y2","€400,000.00","No","Yes","New Dwelling house /Apartment",""\n' +
      '"15/02/2026","22 Main St, Naas","Kildare","","€350,000.00","No","No","Second-Hand Dwelling house /Apartment",""\n'
    const s = parsePPR(csv)
    expect(s).toHaveLength(2)
    expect(s[0]).toMatchObject({ date: '2026-01-03', area: 'Bray', price: 454000, newBuild: true, eircode: 'A98X1Y2' })
    expect(s[1]).toMatchObject({ area: 'Naas', price: 350000, newBuild: false })
  })
  it('median and labels', () => {
    expect(median([3, 1, 2])).toBe(2)
    expect(median([1, 2, 3, 4])).toBe(2.5)
    expect(kEur(485000)).toBe('€485k')
    expect(kEur(1250000)).toBe('€1.3m')
  })
})
