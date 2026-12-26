import { sql } from 'drizzle-orm';
import { boolean, date, doublePrecision, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';

const id = () => uuid('id').primaryKey().defaultRandom();
const at = (name: string) => timestamp(name, { withTimezone: true });
const created = () => at('created_at').notNull().defaultNow();
/** real = dữ liệu thật; test = dữ liệu thử nghiệm; hai loại không bao giờ cộng chung. */
const origin = () => text('data_origin').notNull().default('real');

export const users = pgTable('users', {
  id: id(), email: text('email').notNull().unique(), name: text('name').notNull(),
  passwordHash: text('password_hash').notNull(), role: text('role').notNull(), active: boolean('active').notNull().default(true), createdAt: created(),
});
export const sessions = pgTable('sessions', {
  tokenHash: text('token_hash').primaryKey(), userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }), expiresAt: at('expires_at').notNull(),
});

/** Mọi nội dung và sản phẩm: một bản ghi ổn định + nhiều phiên bản bất biến. */
export const entries = pgTable('entries', {
  id: id(), kind: text('kind').notNull(), namespace: text('namespace').notNull(), slug: text('slug').notNull(),
  origin: origin(), archived: boolean('archived').notNull().default(false),
  latestRevisionId: uuid('latest_revision_id'), publishedRevisionId: uuid('published_revision_id'),
  searchText: text('search_text').notNull().default(''), publishedAt: at('published_at'), updatedAt: at('updated_at').notNull().defaultNow(), createdAt: created(),
}, (t) => [uniqueIndex('entries_slug').on(t.namespace, t.slug), index('entries_kind').on(t.kind)]);

export const revisions = pgTable('revisions', {
  id: id(), entryId: uuid('entry_id').notNull().references(() => entries.id, { onDelete: 'cascade' }), version: integer('version').notNull(),
  data: jsonb('data').$type<Record<string, any>>().notNull(), status: text('status').notNull().default('draft'), note: text('note'),
  authorId: uuid('author_id'), approvedBy: uuid('approved_by'), approvedAt: at('approved_at'), scheduledAt: at('scheduled_at'), createdAt: created(),
}, (t) => [uniqueIndex('revisions_version').on(t.entryId, t.version)]);

export const redirects = pgTable('redirects', { id: id(), fromPath: text('from_path').notNull().unique(), toPath: text('to_path').notNull(), code: integer('code').notNull().default(301), createdAt: created() });

export const assets = pgTable('assets', {
  id: id(), fileName: text('file_name').notNull(), mime: text('mime').notNull(), size: integer('size').notNull(), alt: text('alt').notNull(),
  rightsStatus: text('rights_status').notNull().default('unknown'), licenseNote: text('license_note'), uploadedBy: uuid('uploaded_by'), createdAt: created(),
});
/** Nội dung ảnh (base64, tối đa 3 MB). Để ở bảng riêng cho danh sách ảnh nhẹ. */
export const assetFiles = pgTable('asset_files', { assetId: uuid('asset_id').primaryKey().references(() => assets.id, { onDelete: 'cascade' }), base64: text('base64').notNull() });
export const rateLimits = pgTable('rate_limits', { key: text('key').primaryKey(), windowStart: at('window_start').notNull(), hits: integer('hits').notNull() });

export const leads = pgTable('leads', {
  id: id(), ref: text('ref').notNull().unique(), role: text('role').notNull(), name: text('name').notNull(), organization: text('organization'),
  emailEnc: text('email_enc'), phoneEnc: text('phone_enc'), contactHash: text('contact_hash').notNull(), preferredChannel: text('preferred_channel'),
  region: text('region'), gradeBand: text('grade_band'), groupSize: integer('group_size'), desiredTime: text('desired_time'), need: text('need').notNull(),
  programSlug: text('program_slug'), destinationSlug: text('destination_slug'), status: text('status').notNull().default('NEW'), lostReason: text('lost_reason'),
  assigneeId: uuid('assignee_id'), firstTouch: jsonb('first_touch').$type<Record<string, string>>(), lastTouch: jsonb('last_touch').$type<Record<string, string>>(),
  idempotencyKey: text('idempotency_key').notNull().unique(), bodyHash: text('body_hash').notNull(), origin: origin(), createdAt: created(),
});
export const consentEvents = pgTable('consent_events', { id: id(), leadId: uuid('lead_id').notNull().references(() => leads.id, { onDelete: 'cascade' }), kind: text('kind').notNull(), granted: boolean('granted').notNull(), policyVersion: text('policy_version').notNull(), createdAt: created() });
export const leadActivities = pgTable('lead_activities', { id: id(), leadId: uuid('lead_id').notNull().references(() => leads.id, { onDelete: 'cascade' }), actorId: uuid('actor_id'), type: text('type').notNull(), note: text('note'), createdAt: created() });
export const privacyRequests = pgTable('privacy_requests', { id: id(), leadId: uuid('lead_id').notNull().references(() => leads.id, { onDelete: 'cascade' }), type: text('type').notNull(), status: text('status').notNull().default('open'), note: text('note'), createdAt: created(), closedAt: at('closed_at') });

export const events = pgTable('events', {
  id: id(), name: text('name').notNull(), path: text('path').notNull(), sessionId: text('session_id').notNull().default(''), channel: text('channel').notNull().default('unknown'),
  props: jsonb('props').$type<Record<string, string | number>>().notNull().default({}), dedupeKey: text('dedupe_key').unique(), origin: origin(), createdAt: created(),
}, (t) => [index('events_name_time').on(t.name, t.createdAt)]);

/** Số liệu tìm kiếm nhập từ Google Search Console (CSV/API) hoặc dữ liệu thử nghiệm. */
export const searchMetrics = pgTable('search_metrics', {
  day: date('day').notNull(), path: text('path').notNull(), query: text('query').notNull().default(''), origin: origin(), source: text('source').notNull(),
  impressions: integer('impressions').notNull(), clicks: integer('clicks').notNull(), position: doublePrecision('position').notNull(),
}, (t) => [primaryKey({ columns: [t.day, t.path, t.query, t.origin] })]);

export const keywords = pgTable('keywords', {
  id: id(), term: text('term').notNull(), normalized: text('normalized').notNull(), locale: text('locale').notNull().default('vi-VN'), intent: text('intent').notNull().default(''),
  group: text('grp').notNull().default(''), channel: text('channel').notNull().default(''), targetUrl: text('target_url').notNull().default(''), priority: text('priority').notNull().default('P3'),
  volume: integer('volume'), difficulty: integer('difficulty'), cluster: text('cluster'), status: text('status').notNull().default('NEEDS_DATA'),
  sources: jsonb('sources').$type<string[]>().notNull().default([]), factors: jsonb('factors').$type<Partial<Record<'relevance' | 'intent' | 'gap' | 'demand' | 'trend', number>>>().notNull().default({}),
  plannedFor: date('planned_for'), origin: origin(), createdAt: created(),
}, (t) => [uniqueIndex('keywords_unique').on(t.normalized, t.locale, t.intent)]);

export const settings = pgTable('settings', { key: text('key').primaryKey(), value: jsonb('value').$type<unknown>().notNull() });

export const agentConfigs = pgTable('agent_configs', {
  code: text('code').primaryKey(), name: text('name').notNull(), enabled: boolean('enabled').notNull().default(true), scheduleEnabled: boolean('schedule_enabled').notNull().default(false),
  everyHours: integer('every_hours').notNull().default(24), lastScheduledAt: at('last_scheduled_at'), monthlyBudgetUsd: doublePrecision('monthly_budget_usd').notNull(),
  maxAttempts: integer('max_attempts').notNull().default(3), model: text('model').notNull(), activePromptId: uuid('active_prompt_id'),
});
export const promptVersions = pgTable('prompt_versions', {
  id: id(), agentCode: text('agent_code').notNull(), version: integer('version').notNull(), prompt: text('prompt').notNull(), hash: text('hash').notNull(),
  notes: text('notes'), createdAt: created(),
}, (t) => [uniqueIndex('prompt_version').on(t.agentCode, t.version)]);

export const jobs = pgTable('jobs', {
  id: id(), type: text('type').notNull(), agentCode: text('agent_code'), payload: jsonb('payload').$type<Record<string, any>>().notNull().default({}),
  status: text('status').notNull().default('queued'), attempts: integer('attempts').notNull().default(0), maxAttempts: integer('max_attempts').notNull().default(3),
  runAfter: at('run_after').notNull().defaultNow(), idempotencyKey: text('idempotency_key').unique(), error: text('error'), origin: origin(),
  createdBy: uuid('created_by'), createdAt: created(), startedAt: at('started_at'), finishedAt: at('finished_at'),
}, (t) => [index('jobs_queue').on(t.status, t.runAfter)]);

export const agentRuns = pgTable('agent_runs', {
  id: id(), jobId: uuid('job_id'), agentCode: text('agent_code').notNull(), promptVersionId: uuid('prompt_version_id'), provider: text('provider').notNull(), model: text('model').notNull(),
  input: jsonb('input').$type<Record<string, any>>().notNull(), output: jsonb('output').$type<Record<string, any>>(), status: text('status').notNull(), error: text('error'),
  inputTokens: integer('input_tokens').notNull().default(0), outputTokens: integer('output_tokens').notNull().default(0), costUsd: doublePrecision('cost_usd').notNull().default(0),
  durationMs: integer('duration_ms').notNull().default(0), reviewStatus: text('review_status').notNull().default('pending'), origin: origin(), createdAt: created(),
});

export const kbChunks = pgTable('kb_chunks', {
  id: id(), source: text('source').notNull(), locator: text('locator').notNull(), content: text('content').notNull(), normalized: text('normalized').notNull(), createdAt: created(),
}, (t) => [index('kb_fts').using('gin', sql`to_tsvector('simple', ${t.normalized})`)]);

export const findings = pgTable('findings', {
  id: id(), key: text('key').notNull(), detector: text('detector').notNull(), subject: text('subject').notNull(), message: text('message').notNull(),
  evidence: jsonb('evidence').$type<Record<string, unknown>>().notNull(), status: text('status').notNull().default('open'), origin: origin(), createdAt: created(),
}, (t) => [uniqueIndex('findings_key').on(t.key, t.origin)]);

export const experiments = pgTable('experiments', {
  id: id(), findingId: uuid('finding_id'), path: text('path').notNull(), entryId: uuid('entry_id'), hypothesis: text('hypothesis').notNull(), metric: text('metric').notNull(),
  changes: jsonb('changes').$type<Record<string, any>>().notNull(), baseline: jsonb('baseline').$type<Record<string, number>>().notNull(), result: jsonb('result').$type<Record<string, number>>(),
  status: text('status').notNull().default('proposed'), baseRevisionId: uuid('base_revision_id'), newRevisionId: uuid('new_revision_id'), origin: origin(),
  startedOn: date('started_on'), measuredAt: at('measured_at'), createdBy: uuid('created_by'), approvedBy: uuid('approved_by'), createdAt: created(),
});
export const lessons = pgTable('lessons', { id: id(), experimentId: uuid('experiment_id'), outcome: text('outcome').notNull(), text: text('text').notNull(), origin: origin(), createdAt: created() });

export const proposals = pgTable('proposals', {
  id: id(), kind: text('kind').notNull(), title: text('title').notNull(), rationale: text('rationale').notNull(), agentCode: text('agent_code'),
  payload: jsonb('payload').$type<Record<string, any>>().notNull().default({}), status: text('status').notNull().default('proposed'),
  report: jsonb('report').$type<Record<string, any>>(), decidedBy: uuid('decided_by'), createdAt: created(),
});

export const auditLogs = pgTable('audit_logs', { id: id(), actorId: uuid('actor_id'), actor: text('actor').notNull(), action: text('action').notNull(), target: text('target').notNull(), detail: jsonb('detail').$type<Record<string, unknown>>(), createdAt: created() });

/** Lịch bài hằng ngày của agent viết. */
export const contentPlan = pgTable('content_plan', {
  id: id(), day: date('day').notNull(), slot: text('slot').notNull(), keyword: text('keyword').notNull(), status: text('status').notNull().default('planned'),
  entryId: uuid('entry_id'), title: text('title'), score: integer('score'), notes: jsonb('notes').$type<string[]>().notNull().default([]), similarity: doublePrecision('similarity'),
  publishAt: at('publish_at'), origin: origin(), createdAt: created(),
}, (t) => [index('content_plan_day').on(t.day, t.status)]);
export const competitors = pgTable('competitors', { id: id(), domain: text('domain').notNull().unique(), active: boolean('active').notNull().default(true), addedBy: text('added_by').notNull().default('người dùng'), checkedAt: at('checked_at'), createdAt: created() });
export const competitorPages = pgTable('competitor_pages', { url: text('url').primaryKey(), competitorId: uuid('competitor_id').notNull().references(() => competitors.id, { onDelete: 'cascade' }), lastmod: text('lastmod'), baseline: boolean('baseline').notNull().default(false), firstSeen: created(), changedAt: at('changed_at') });
