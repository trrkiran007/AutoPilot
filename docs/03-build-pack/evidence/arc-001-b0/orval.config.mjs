// B0 trial: orval@8.53.0, zod output only, strict on for every part, coerce off, reusable component schemas.
const input = process.env.B0_INPUT;
const out = process.env.B0_OUT;
export default {
  b0: {
    input: { target: input },
    output: {
      client: 'zod',
      mode: 'single',
      target: `${out}/zod.gen.ts`,
      override: {
        zod: {
          version: 4,
          strict: { param: true, query: true, header: true, body: true, response: true },
          coerce: { param: false, query: false, header: false, body: false, response: false },
          generateReusableSchemas: true,
          dateTimeOptions: { offset: true },
        },
      },
    },
  },
};
