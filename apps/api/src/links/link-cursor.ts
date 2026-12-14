import { BadRequestException } from '@nestjs/common';
import { z } from 'zod';

const cursorSchema = z.object({
  createdAt: z.iso.datetime({ offset: true }),
  id: z.uuid(),
});

export interface LinkCursor {
  createdAt: Date;
  id: string;
}

export function encodeLinkCursor(cursor: LinkCursor): string {
  return Buffer.from(
    JSON.stringify({
      createdAt: cursor.createdAt.toISOString(),
      id: cursor.id,
    }),
  ).toString('base64url');
}

export function decodeLinkCursor(value: string): LinkCursor {
  try {
    const decoded = cursorSchema.parse(
      JSON.parse(Buffer.from(value, 'base64url').toString('utf8')),
    );

    return {
      createdAt: new Date(decoded.createdAt),
      id: decoded.id,
    };
  } catch {
    throw new BadRequestException({
      code: 'INVALID_CURSOR',
      message: 'The pagination cursor is invalid',
    });
  }
}
