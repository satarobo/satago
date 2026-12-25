import { DETECTORS } from '@/config/business';
import type { PageStats } from '../metrics';

export type Finding = { key: string; detector: string; subject: string; message: string; evidence: Record<string, unknown> };
export type DetectorInput = {
  current: Map<string, PageStats>; previous: Map<string, PageStats>;
  queries: { query: string; path: string; impressions: number }[];
  pages: { path: string; title: string; updatedAt: Date }[];
  agents: { code: string; runs: number; accepted: number; reviewed: number; cost: number }[];
  now: Date;
};
const pct = (n: number) => `${(n * 100).toFixed(1)}%`;

/** Hàm thuần: chỉ kết luận khi đủ mẫu tối thiểu trong config. */
export function detect(i: DetectorInput, t = DETECTORS): Finding[] {
  const out: Finding[] = [];
  const add = (detector: string, subject: string, message: string, evidence: Record<string, unknown>) => out.push({ key: `${detector}:${subject}`, detector, subject, message, evidence });
  for (const [path, s] of i.current) {
    const ctr = s.impressions ? s.clicks / s.impressions : 0;
    if (s.impressions >= t.lowCtr.minImpressions && ctr < t.lowCtr.maxCtr) add('low_ctr', path, `Hiển thị ${s.impressions} nhưng tỷ lệ nhấp chỉ ${pct(ctr)}.`, { impressions: s.impressions, ctr });
    if (s.position !== null && s.position >= t.nearPageOne.minPosition && s.position <= t.nearPageOne.maxPosition && s.impressions >= t.nearPageOne.minImpressions)
      add('near_page_one', path, `Vị trí trung bình ${s.position.toFixed(1)}, gần trang một.`, { position: s.position, impressions: s.impressions });
    const prev = i.previous.get(path);
    if (prev && prev.clicks >= t.trafficDrop.minPreviousClicks && s.clicks <= prev.clicks * (1 - t.trafficDrop.dropRatio))
      add('traffic_drop', path, `Lượt nhấp giảm từ ${prev.clicks} xuống ${s.clicks}.`, { before: prev.clicks, after: s.clicks });
  }
  for (const [path, s] of i.current) {
    if (s.leads >= t.highConverting.minLeads && s.views && s.leads / s.views >= t.highConverting.minRate) add('high_converting', path, `Chuyển đổi tốt: ${s.leads} khách trên ${s.views} lượt xem — nên mở rộng chủ đề này.`, { leads: s.leads, views: s.views });
    if (s.views >= t.noLeads.minViews && s.leads === 0) add('traffic_no_lead', path, `${s.views} lượt xem nhưng chưa có khách để lại thông tin.`, { views: s.views, ctaClicks: s.ctaClicks });
  }
  for (const p of i.pages) {
    const age = Math.floor((i.now.getTime() - p.updatedAt.getTime()) / 86400_000);
    if (age > t.outdatedDays) add('outdated', p.path, `“${p.title}” đã ${age} ngày chưa cập nhật.`, { ageDays: age });
  }
  const byQuery = new Map<string, { path: string; impressions: number }[]>();
  for (const q of i.queries) if (q.query && q.impressions >= t.cannibal.minImpressionsEach) byQuery.set(q.query, [...(byQuery.get(q.query) ?? []), q]);
  for (const [query, list] of byQuery) if (list.length > 1) add('cannibalization', query, `Truy vấn “${query}” đang chia cho ${list.length} trang.`, { pages: list.map((x) => x.path) });
  for (const a of i.agents) if (a.cost >= t.costlyAgent.minCostUsd && a.reviewed >= t.costlyAgent.minRuns && a.accepted / a.reviewed <= t.costlyAgent.maxAcceptance)
    add('costly_agent', a.code, `Agent ${a.code} tốn ${a.cost.toFixed(2)} USD nhưng chỉ ${a.accepted}/${a.reviewed} kết quả được chấp nhận.`, a);
  return out;
}

export const DETECTOR_LABELS: Record<string, string> = {
  low_ctr: 'Hiển thị cao, ít nhấp', near_page_one: 'Gần trang một', traffic_drop: 'Đang giảm truy cập', high_converting: 'Chuyển đổi tốt',
  traffic_no_lead: 'Có truy cập, không có khách', outdated: 'Nội dung cũ', cannibalization: 'Cạnh tranh từ khóa nội bộ', costly_agent: 'Agent tốn chi phí',
};
export const TESTABLE = ['low_ctr', 'near_page_one', 'traffic_no_lead'];
export const METRIC_LABELS: Record<string, string> = { ctr: 'Tỷ lệ nhấp', position: 'Vị trí trung bình', cta_rate: 'Tỷ lệ bấm nút' };

export type Decision = { verdict: 'kept' | 'rolled_back' | 'inconclusive'; lift: number | null; reason: string };
export function decide(metric: string, before: PageStats, after: PageStats, t: { minImpressions: number; minViews: number; keepLift: number; rollbackDrop: number }): Decision {
  const inconclusive = (reason: string) => ({ verdict: 'inconclusive' as const, lift: null, reason });
  const value = (s: PageStats) => metric === 'ctr' ? (s.impressions ? s.clicks / s.impressions : null) : metric === 'position' ? s.position : s.views ? s.ctaClicks / s.views : null;
  const sample = (s: PageStats) => (metric === 'cta_rate' ? s.views >= t.minViews : s.impressions >= t.minImpressions);
  if (!sample(before) || !sample(after)) return inconclusive('Chưa đủ mẫu để kết luận.');
  const a = value(before), b = value(after);
  if (a === null || b === null) return inconclusive('Thiếu số liệu.');
  if (a === 0) return b > 0 ? { verdict: 'kept', lift: 1, reason: 'Trước đó bằng 0, nay đã có.' } : inconclusive('Không thay đổi.');
  const lift = metric === 'position' ? (a - b) / a : (b - a) / a;
  if (lift >= t.keepLift) return { verdict: 'kept', lift, reason: `Cải thiện ${pct(lift)}.` };
  if (lift <= t.rollbackDrop) return { verdict: 'rolled_back', lift, reason: `Kém đi ${pct(-lift)}, khôi phục bản cũ.` };
  return { verdict: 'inconclusive', lift, reason: `Thay đổi ${pct(lift)}, chưa đủ khác biệt.` };
}
