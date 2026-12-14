import { Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createDatabaseClient, type Database, type DatabaseClient } from '@linkforge/database';

@Injectable()
export class DatabaseService implements OnApplicationShutdown {
  private readonly client: DatabaseClient;

  constructor(config: ConfigService) {
    this.client = createDatabaseClient({
      connectionString: config.getOrThrow<string>('DATABASE_URL'),
    });
  }

  get db(): Database {
    return this.client.db;
  }

  async onApplicationShutdown(): Promise<void> {
    await this.client.close();
  }
}
