import type { MigrationInterface, QueryRunner } from 'typeorm';
import { INITIAL_SCHEMA_STATEMENTS } from '../schema/initial-schema.generated.js';

/**
 * Creates all 82 tables from docs/erd/schema.sql (copied by scripts/sync-schema.mjs).
 * DDL auto-commits in MySQL/MariaDB, so this migration runs without a transaction.
 */
export class InitialSchema1764633600000 implements MigrationInterface {
  name = 'InitialSchema1764633600000';
  transaction = false;

  async up(queryRunner: QueryRunner): Promise<void> {
    // FOREIGN_KEY_CHECKS is per session: every statement must use this one connection.
    await queryRunner.connect();
    try {
      for (const statement of INITIAL_SCHEMA_STATEMENTS) {
        await queryRunner.query(statement);
      }
    } finally {
      await queryRunner.query('SET FOREIGN_KEY_CHECKS = 1');
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    const tables = INITIAL_SCHEMA_STATEMENTS.map((s) => /^CREATE TABLE (\w+)/.exec(s)?.[1]).filter(Boolean);
    await queryRunner.query('SET FOREIGN_KEY_CHECKS = 0');
    for (const table of tables.reverse()) await queryRunner.query(`DROP TABLE IF EXISTS \`${table}\``);
    await queryRunner.query('SET FOREIGN_KEY_CHECKS = 1');
  }
}
