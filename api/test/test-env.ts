/** Environment for the API under test. CI points TEST_DATABASE_URL at its own PostgreSQL. */
export const TEST_ENV = {
  DATABASE_URL:
    process.env.TEST_DATABASE_URL ?? 'postgresql://satung:satung-dev@localhost:5434/satung_test',
};
