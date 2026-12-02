export const TEST_ENV = {
  DATABASE_URL:
    process.env.TEST_DATABASE_URL ?? 'postgresql://satung:satung-dev@127.0.0.1:5434/satung_test',
};
