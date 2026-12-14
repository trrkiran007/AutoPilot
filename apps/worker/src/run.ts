// Placeholder entry. Queues, job claiming and the database arrive with the worker stories (ADR-0002).
export function run(log: (message: string) => void = console.log): number {
  log('worker started');
  return 0;
}
