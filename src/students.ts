import type { RowDataPacket } from 'mysql2';
import { crmPool } from './db.js';

export interface CustomerRow extends RowDataPacket {
  email: string | null;
  phone: string | null;
  firstName: string;
  lastName: string;
  country: string;
  zip: string | null;
}

/** One row per student with at least one valid enrollment in a course at the given school. */
export const getCustomersBySchool = async (schoolId: number): Promise<CustomerRow[]> => {
  const [rows] = await crmPool.execute<CustomerRow[]>(
    `SELECT
       s.email_address AS email,
       s.E164 AS phone,
       s.first_name AS firstName,
       s.last_name AS lastName,
       c.code AS country,
       s.postal_code AS zip
     FROM students s
     JOIN countries c ON c.id = s.country_id
     WHERE EXISTS (
       SELECT 1
       FROM enrollments e
       JOIN courses co ON co.id = e.course_id
       WHERE e.student_id = s.id
         AND co.school_id = ?
         -- exclude withdrawn (W), on hold (H), and transferred (T); NULL means active
         AND (e.status IS NULL OR e.status NOT IN ('W', 'H', 'T'))
     )
     ORDER BY s.id`,
    [schoolId],
  );
  return rows;
};
