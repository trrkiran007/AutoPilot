import { SetMetadata } from '@nestjs/common';

export const PUBLIC_ROUTE_METADATA = 'bp:public-route';

/**
 * Marks a handler as reachable with no session (contract operations that declare `security: []`, such as getHealth).
 * Every other bound route requires a valid `bp_session` and runs in a tenant transaction: the default is closed.
 */
export const PublicRoute = (): MethodDecorator => SetMetadata(PUBLIC_ROUTE_METADATA, true);
