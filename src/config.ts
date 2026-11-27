import dotenv from 'dotenv';

dotenv.config({ path: '.env.local', quiet: true });

const required = (name: string): string => {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable ${name}`);
  }
  return value;
};

export const config = {
  port: Number(process.env.PORT ?? 3000),
  db: {
    host: required('DB_HOST'),
    port: Number(process.env.DB_PORT ?? 3306),
    database: required('DB_DATABASE'),
    user: required('DB_USERNAME'),
    password: required('DB_PASSWORD'),
    caBase64: process.env.DB_SERVER_CA_BASE64,
  },
  auth: {
    username: required('AUTH_USERNAME'),
    password: required('AUTH_PASSWORD'),
  },
};
