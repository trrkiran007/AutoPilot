/* eslint-disable @typescript-eslint/no-explicit-any */
export type J = any;
export interface Operation {
  id: string;
  method: string;
  path: string;
  op: J;
  pathItem: J;
  base: string;
}
export interface ParamInfo {
  name: string;
  in: 'path' | 'query' | 'header' | 'cookie';
  required: boolean;
  schema: J;
  schemaPtr: string;
}
export interface Visit {
  ptr: string;
  path: (string | number)[];
  schema: J;
}
export interface Root {
  id: string;
  op?: string;
  part: 'schema' | 'body' | 'response' | 'path' | 'query' | 'header';
  request: boolean;
  ptr: string;
  zodNames: string[];
  synthSchema?: J;
  baseSchema: J;
  params?: { name: string; schemaPtr: string }[];
}
export const SYNTH: {
  uuid: string;
  dateTime: string;
  date: string;
  email: string;
  uri: string;
  uriRef: string;
};
export class CorpusDefect extends Error {}
export const METHODS: readonly string[];
export function esc(s: string): string;
export function unesc(s: string): string;
export function getPtr(doc: J, ptr: string): J;
export function clone<T>(x: T): T;
export function Pascal(id: string): string;
export function operations(doc: J): Operation[];
export function deref(doc: J, node: J): J;
export function operationParams(doc: J, o: Operation): ParamInfo[];
export function jsonBodySchemaPtr(doc: J, o: Operation): string | undefined;
export function twoxxJson(doc: J, o: Operation): { code: string; ptr: string }[];
export function synth(
  doc: J,
  schema: J,
  ptr: string,
  path?: (string | number)[],
  visits?: Visit[],
  stack?: string[],
): J;
export function roots(doc: J): Root[];
