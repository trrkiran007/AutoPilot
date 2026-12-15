/* eslint-disable @typescript-eslint/no-explicit-any */
import type Ajv from 'ajv/dist/2020';
import type { ValidateFunction } from 'ajv';

export interface Oracle {
  doc: any;
  ajv: Ajv;
  validatorAt(pointer: string): ValidateFunction;
  compileLocal(schema: unknown): ValidateFunction;
  check(pointer: string, instance: unknown): boolean;
}
export function makeAjv(opts?: { tightened?: boolean }): Ajv;
export function loadContract(file: string): any;
export function oracleFor(file: string, opts?: { tightened?: boolean }): Oracle;
export const DATE_TIME_ABNF: RegExp;
export const UUID_SYNTAX: RegExp;
export const SCHEMA_ID: string;
