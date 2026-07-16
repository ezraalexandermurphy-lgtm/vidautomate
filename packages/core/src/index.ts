// ──────────────────────────────────────────────
// VidAutomate Core — Package Entry Point
// ──────────────────────────────────────────────

export * from './types.js';
export { getDb, query, execute, batch } from './db/client.js';
export { CREATE_TABLES_SQL, DEFAULT_CONFIG, SCHEMA_VERSION } from './db/schema.js';
export { runWorkflow, getWorkflowMetrics } from './workflow.js';
export { startScheduler, stopScheduler, schedulerTick, getNextScheduledJob } from './scheduler.js';
export type { WorkflowJob, WorkflowOptions } from './workflow.js';
export type { SchedulerConfig } from './scheduler.js';