// Node has no document origin, so `new Request('/api/v1/health')` throws "Invalid URL" (a browser resolves it against
// the page). openapi-fetch builds a Request, so tests resolve relative URLs against a fixed synthetic origin instead.
const NativeRequest = globalThis.Request;

class OriginRequest extends NativeRequest {
  constructor(input: RequestInfo | URL, init?: RequestInit) {
    super(
      typeof input === 'string' && input.startsWith('/') ? `http://localhost${input}` : input,
      init,
    );
  }
}

globalThis.Request = OriginRequest as typeof Request;
