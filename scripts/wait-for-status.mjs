export function waitForStatus({ read, expected, attempts, pause }) {
  let status = read();
  for (let attempt = 1; attempt < attempts && status !== expected; attempt++) {
    pause();
    status = read();
  }
  return status;
}
