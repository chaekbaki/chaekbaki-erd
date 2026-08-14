export type TableKind = 'public' | 'external';
export type Domain = 'identity' | 'place' | 'catalog' | 'exchange' | 'journey';

export interface ForeignKeyDefinition {
  table: string;
  column: string;
  onDelete: 'CASCADE' | 'SET NULL' | 'RESTRICT' | 'NO ACTION';
  /** PostgreSQL NOT VALID: 기존 행은 미검증, 이후 쓰기에는 제약이 적용된다. */
  validated?: boolean;
}

export interface ColumnDefinition {
  name: string;
  type: string;
  nullable: boolean;
  primaryKey?: boolean;
  unique?: boolean;
  defaultValue?: string;
  foreignKey?: ForeignKeyDefinition;
  checks?: string[];
  description: string;
}

export interface TableDefinition {
  id: string;
  schema: 'public' | 'auth';
  name: string;
  logicalName: string;
  kind: TableKind;
  domain: Domain;
  description: string;
  migrationFiles: string[];
  columns: ColumnDefinition[];
  checks?: string[];
  indexes?: string[];
  access: string[];
}

export interface RelationDefinition {
  id: string;
  source: string;
  target: string;
  sourceColumn: string;
  targetColumn: string;
  nullable: boolean;
  onDelete: ForeignKeyDefinition['onDelete'];
  validated: boolean;
}

export interface RpcDefinition {
  id: string;
  signature: string;
  migrationFile: string;
  description: string;
  security: string[];
  preconditions: string[];
  transactionSteps: string[];
  notes: string[];
  risks: string[];
}

export interface SchemaSnapshot {
  title: string;
  migrationRange: string;
  sourcePath: string;
  generatedFrom: string[];
  remoteVerified: true;
  /** 원격 Production main과 1회 대사한 날짜 (YYYY-MM-DD). 실시간 introspection이 아니다. */
  remoteVerifiedAt: string;
  /** 대사 시점 원격 `schema_migrations`의 최신 version. */
  remoteMigrationVersion: string;
  /** 대사에 사용한 저장소 커밋. */
  sourceCommit: string;
  tables: TableDefinition[];
  relations: RelationDefinition[];
  rpcs: RpcDefinition[];
}

export interface Point {
  x: number;
  y: number;
}

export type Positions = Record<string, Point>;
