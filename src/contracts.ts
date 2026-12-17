export type Period = 'day' | 'week' | 'month' | 'year' | 'custom'
export type DateRange = { from:string, through:string }
export type HistoryRequest = 'year' | DateRange
export type Bucket = {label: string, prompts: number}
export type Usage = {
  calendarMonths: number
  prompts: number
  tokens: number
  sessions: number
  buckets: Bucket[]
  dates: string
}
export type Report = {
  asOf: number
  periods: Record<'day' | 'week' | 'month', Usage> & Partial<Record<'year' | 'custom', Usage>>
  skipped: number
  found: boolean
}
export type WindowAction = 'minimize' | 'maximize' | 'close'
export type Bridge = {
  windowAction: (action: WindowAction) => void
  read: (history?: HistoryRequest) => Promise<Report>
  source: (key: 'paper') => Promise<void>
}
