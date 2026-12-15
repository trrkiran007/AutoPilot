/* eslint-disable @typescript-eslint/no-require-imports */
'use strict';
// Independent conformance oracle (spec §2.2 "Conformance oracle", §4 "Oracle"): the contract is read with the
// `yaml` package and validated with Ajv 2020-12. It never imports a generated file, so a generator bug cannot hide
// itself. Plain CommonJS so both Vitest packages (tests/contracts and apps/api) can load it.
const fs = require('node:fs');
const Ajv2020 = require('ajv/dist/2020').default;
const addFormats = require('ajv-formats').default;
const YAML = require('yaml');

// Owner ruling on V9-V12 (D-3 closure, 2026-12-15): "Tighten Ajv in the QA differential harness. No Zod or
// generator change." These are the RFC 3339 section 5.6 date-time production and the RFC 4122 section 3 uuid
// string syntax. They are applied ON TOP of ajv-formats' own checks (calendar, hour/minute/second ranges).
const DATE_TIME_ABNF =
  /^\d{4}-\d{2}-\d{2}[Tt]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:[Zz]|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/;
const UUID_SYNTAX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function makeAjv({ tightened = true } = {}) {
  const ajv = new Ajv2020({ strict: false, allErrors: false, validateFormats: true });
  addFormats(ajv);
  if (tightened) {
    const baseDateTime = ajv.formats['date-time'];
    const baseFn = typeof baseDateTime === 'function' ? baseDateTime : baseDateTime.validate;
    ajv.addFormat('date-time', {
      type: 'string',
      validate: (s) => DATE_TIME_ABNF.test(s) && baseFn(s),
    });
    ajv.addFormat('uuid', { type: 'string', validate: (s) => UUID_SYNTAX.test(s) });
  }
  return ajv;
}

function loadContract(file) {
  return YAML.parse(fs.readFileSync(file, 'utf8'));
}

const SCHEMA_ID = 'urn:bp-qa:contract';

// Returns { doc, ajv, validatorAt(pointer), check(pointer, instance) -> boolean }.
// `pointer` is a JSON Pointer fragment into the contract, e.g. '#/components/schemas/Job'.
function oracleFor(file, opts) {
  const doc = loadContract(file);
  const ajv = makeAjv(opts);
  ajv.addSchema(doc, SCHEMA_ID);
  const cache = new Map();
  const validatorAt = (pointer) => {
    if (!cache.has(pointer)) {
      const v = ajv.getSchema(`${SCHEMA_ID}${pointer}`);
      if (!v) throw new Error(`oracle: no schema at ${pointer}`);
      cache.set(pointer, v);
    }
    return cache.get(pointer);
  };
  // Compile a QA-built schema (for example a parameter object) whose local $refs point into the contract.
  const compileLocal = (schema) => {
    const rewrite = (n) => {
      if (Array.isArray(n)) return n.map(rewrite);
      if (n && typeof n === 'object') {
        return Object.fromEntries(
          Object.entries(n).map(([k, v]) => [
            k,
            k === '$ref' && typeof v === 'string' && v.startsWith('#') ? SCHEMA_ID + v : rewrite(v),
          ]),
        );
      }
      return n;
    };
    return ajv.compile(rewrite(schema));
  };
  return {
    doc,
    ajv,
    validatorAt,
    compileLocal,
    check: (pointer, instance) => validatorAt(pointer)(instance) === true,
  };
}

module.exports = { makeAjv, loadContract, oracleFor, DATE_TIME_ABNF, UUID_SYNTAX, SCHEMA_ID };
