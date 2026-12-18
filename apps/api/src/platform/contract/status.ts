import { RequestMethod } from '@nestjs/common';
import { HTTP_CODE_METADATA } from '@nestjs/common/constants.js';

/** The status a handler answers with: its `@HttpCode`, else 201 for POST and 200 for anything else. */
export function successStatusOf(handler: object, method: string): number {
  const declared: unknown = Reflect.getMetadata(HTTP_CODE_METADATA, handler);
  if (typeof declared === 'number') return declared;
  return method.toUpperCase() === RequestMethod[RequestMethod.POST] ? 201 : 200;
}
