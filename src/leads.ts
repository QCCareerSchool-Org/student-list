import type { RowDataPacket } from 'mysql2';
import { leadsPool } from './db.js';
import type { LeadRequest } from './qualifiedLeads.js';

interface LeadRequestRow extends LeadRequest, RowDataPacket {}

/**
 * Every brochure request, oldest first, from people who made more than one to the given school.
 */
export const getLeadRequestsBySchool = async (schoolName: string): Promise<LeadRequest[]> => {
  // leadId is stored with its time fields swapped, hence the 1 passed to BIN_TO_UUID.
  // created is Toronto local time, so it's read as text to stop mysql2 applying a time zone.
  const [rows] = await leadsPool.execute<LeadRequestRow[]>(
    `SELECT
       BIN_TO_UUID(l.leadId, 1) AS leadId,
       l.emailAddress AS email,
       l.telephoneNumber AS phone,
       l.countryCode,
       l.gclid,
       l.gbraid,
       l.wbraid,
       INET6_NTOA(l.ipAddress) AS ipAddress,
       l.userAgent,
       l.sessionAttributes,
       DATE_FORMAT(l.created, '%Y-%m-%dT%H:%i:%s') AS created
     FROM leads.leads l
     JOIN (
       SELECT emailAddress
       FROM leads.leads
       WHERE schoolName = ?
       GROUP BY emailAddress
       HAVING COUNT(*) > 1
     ) repeats ON repeats.emailAddress = l.emailAddress
     WHERE l.schoolName = ?
     ORDER BY l.created, l.leadId`,
    [schoolName, schoolName],
  );
  return rows;
};

/**
 * Every brochure request to the given school from roughly the last `days` days, oldest first.
 * A day's margin is added since created is Toronto local time and the server's may differ,
 * so callers should apply the exact cutoff themselves.
 */
export const getRecentLeadRequestsBySchool = async (schoolName: string, days: number): Promise<LeadRequest[]> => {
  const [rows] = await leadsPool.execute<LeadRequestRow[]>(
    `SELECT
       BIN_TO_UUID(l.leadId, 1) AS leadId,
       l.emailAddress AS email,
       l.telephoneNumber AS phone,
       l.countryCode,
       l.gclid,
       l.gbraid,
       l.wbraid,
       INET6_NTOA(l.ipAddress) AS ipAddress,
       l.userAgent,
       l.sessionAttributes,
       DATE_FORMAT(l.created, '%Y-%m-%dT%H:%i:%s') AS created
     FROM leads.leads l
     WHERE l.schoolName = ?
       AND l.created >= NOW() - INTERVAL ? DAY
     ORDER BY l.created, l.leadId`,
    [schoolName, days + 1],
  );
  return rows;
};
