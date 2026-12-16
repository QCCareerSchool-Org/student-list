import dotenv from 'dotenv';

dotenv.config({ path: '.env.local', quiet: true });

const required = (name: string): string => {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable ${name}`);
  }
  return value;
};

export interface DbConfig {
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
  caBase64: string | undefined;
}

const dbConfig = (prefix: string): DbConfig => ({
  host: required(`${prefix}_HOST`),
  port: Number(process.env[`${prefix}_PORT`] ?? 3306),
  database: required(`${prefix}_DATABASE`),
  user: required(`${prefix}_USERNAME`),
  password: required(`${prefix}_PASSWORD`),
  caBase64: process.env[`${prefix}_SERVER_CA_BASE64`],
});

export const config = {
  port: Number(process.env.PORT ?? 3000),
  crmDb: dbConfig('CRM_DB'),
  leadsDb: dbConfig('LEADS_DB'),
  auth: {
    username: required('AUTH_USERNAME'),
    password: required('AUTH_PASSWORD'),
  },
};
