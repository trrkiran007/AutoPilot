// B0 trial: @hey-api/openapi-ts@0.99.0, zod plugin only, date-time offsets allowed.
export default {
  input: process.env.B0_INPUT,
  output: { path: process.env.B0_OUT },
  plugins: [{ name: 'zod', dates: { offset: true } }],
};
