import { Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { CORRELATION_HEADER } from './constants';
import { correlationIdOf } from './correlation';
import { notFound } from './errors';

interface Req {
  headers: Record<string, unknown>;
}
interface Res {
  headersSent: boolean;
  status(code: number): Res;
  setHeader(name: string, value: string): void;
  json(body: unknown): void;
}

/**
 * The last layer of the HTTP stack: any request no route answered, inside or outside `/api/v1`, any method, any raw
 * path (backslashes included), gets the `not_found` envelope with its correlation id. Express's default page, which
 * quotes the URL, is never sent (AC-27, AC-29). Appended after Nest has registered its routes and hooks.
 */
@Injectable()
export class UnmatchedRouteHandler implements OnApplicationBootstrap {
  constructor(private readonly adapterHost: HttpAdapterHost) {}

  onApplicationBootstrap(): void {
    const instance = this.adapterHost.httpAdapter?.getInstance?.() as
      { use?: (fn: (req: Req, res: Res) => void) => void } | undefined;
    if (typeof instance?.use !== 'function')
      throw new Error('Contract boundary: cannot install the unmatched-route handler');
    instance.use((req, res) => {
      const id = correlationIdOf(req);
      if (res.headersSent) return;
      res.setHeader(CORRELATION_HEADER, id);
      res.status(404).json(notFound(id));
    });
  }
}
