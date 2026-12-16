import { attachDatabasePool } from '@vercel/functions';
import { createPool as createMysqlPool } from 'mysql2';
import type { Pool } from 'mysql2/promise';
import { config, type DbConfig } from './config.js';

const createPool = ({ caBase64, ...db }: DbConfig): Pool => {
  const pool = createMysqlPool({
    ...db,
    // Vercel advises against 1: an instance can serve concurrent requests, which would have to queue.
    // Connections are only opened as needed.
    connectionLimit: 5,
    // mysql2 only closes idle connections when maxIdle is below connectionLimit
    maxIdle: 0,
    idleTimeout: 5000,
    // mysql2 verifies the server cert chain against this CA (rejectUnauthorized defaults to true)
    // but skips the hostname check unless verifyIdentity is set, which suits Cloud SQL certs.
    ssl: caBase64 ? { ca: Buffer.from(caBase64, 'base64').toString('utf8') } : undefined,
  });

  // Keeps the function alive until idle connections have closed; does nothing outside Vercel.
  // It doesn't accept mysql2's promise pool, so attach the underlying one.
  attachDatabasePool(pool);

  return pool.promise();
};

/** Students and enrollments */
export const crmPool = createPool(config.crmDb);

/** Brochure requests; a separate server from the students database */
export const leadsPool = createPool(config.leadsDb);
