import mysql from 'mysql2/promise';
import { config } from './config.js';

const { caBase64, ...db } = config.db;

export const pool = mysql.createPool({
  ...db,
  connectionLimit: 5,
  // mysql2 verifies the server cert chain against this CA (rejectUnauthorized defaults to true)
  // but skips the hostname check unless verifyIdentity is set, which suits Cloud SQL certs.
  ssl: caBase64 ? { ca: Buffer.from(caBase64, 'base64').toString('utf8') } : undefined,
});
