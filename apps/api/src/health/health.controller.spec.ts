import { Test, type TestingModule } from '@nestjs/testing';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { Response } from 'express';
import { DatabaseService } from '../database/database.service';
import { HealthController } from './health.controller';

function createResponse() {
  return {
    status: jest.fn().mockReturnThis(),
  };
}

describe('HealthController', () => {
  let controller: HealthController;
  const execute = jest.fn<() => Promise<unknown>>();

  beforeEach(async () => {
    execute.mockReset();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        {
          provide: DatabaseService,
          useValue: { db: { execute } },
        },
      ],
    }).compile();

    controller = module.get(HealthController);
  });

  it('reports liveness', () => {
    const result = controller.getHealth();

    expect(result.status).toBe('ok');
    expect(result.service).toBe('linkforge-api');
    expect(typeof result.timestamp).toBe('string');
  });

  it('reports orchestrator liveness', () => {
    expect(controller.getLiveness().status).toBe('ok');
  });

  it('reports readiness when the database responds', async () => {
    execute.mockResolvedValue([{ '?column?': 1 }]);
    const response = createResponse();

    const result = await controller.getReadiness(response as unknown as Response);

    expect(result.status).toBe('ready');
    expect(result.checks.database).toBe('ok');
    expect(response.status).not.toHaveBeenCalled();
  });

  it('reports 503 readiness when the database is unavailable', async () => {
    execute.mockRejectedValue(new Error('connection refused'));
    const response = createResponse();

    const result = await controller.getReadiness(response as unknown as Response);

    expect(result.status).toBe('not_ready');
    expect(result.checks.database).toBe('error');
    expect(response.status).toHaveBeenCalledWith(503);
  });
});
