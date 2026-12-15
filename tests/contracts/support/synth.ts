// Re-export of the shared corpus builder (plain CommonJS in lib.cjs so apps/api can use it too).
export { SYNTH, CorpusDefect, synth, roots } from './lib.cjs';
export type { Root, Visit, Operation } from './lib.cjs';
