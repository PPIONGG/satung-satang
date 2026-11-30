export const TEST_ENV = {
  DATABASE_URL:
    process.env.TEST_DATABASE_URL ?? 'postgresql://satung:satung-dev@localhost:5434/satung_test',
};
