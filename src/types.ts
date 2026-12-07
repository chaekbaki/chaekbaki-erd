export type TableKind = 'public' | 'external';
export type Domain = 'identity' | 'place' | 'catalog' | 'exchange' | 'journey' | 'chat' | 'notification';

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

export interface RpcErrorCode {
  sqlstate: string;
  meaning: string;
}

export interface RpcDefinition {
  id: string;
  name: string;
  label: string;
  signature: string;
  migrationFile: string;
  description: string;
  security: string[];
  preconditions: string[];
  transactionSteps: string[];
  errorCodes: RpcErrorCode[];
  notes: string[];
  risks: string[];
}

/** 원격 `schema_migrations`에서 확인한 최신 행. 컬럼·정책 단위 대사 결과가 아니다. */
export interface RemoteMigrationRecord {
  version: string;
  name: string;
  /** 확인한 날짜 (YYYY-MM-DD). */
  checkedAt: string;
  checkedBy: string;
}

/** 컬럼·정책·함수 권한까지 원격과 맞춰 본 1회 대사 기록. */
export interface ObjectReconciliation {
  verifiedAt: string;
  migrationRange: string;
  remoteMigrationVersion: string;
  sourceCommit: string;
}

export interface RemoteStatus {
  latestMigration: RemoteMigrationRecord;
  /** 현재 스냅샷(migrationRange)을 컬럼·정책 단위로 원격과 대사했는지 여부. */
  objectsReconciled: boolean;
  /** 마지막으로 컬럼·정책 단위 대사를 마친 기록. 현재 스냅샷보다 오래됐을 수 있다. */
  lastObjectReconciliation: ObjectReconciliation;
}

export interface SchemaSnapshot {
  title: string;
  migrationRange: string;
  sourcePath: string;
  generatedFrom: string[];
  /** 스냅샷을 옮겨 온 chaekbaki 저장소 커밋. */
  sourceCommit: string;
  remote: RemoteStatus;
  tables: TableDefinition[];
  relations: RelationDefinition[];
  rpcs: RpcDefinition[];
}

export interface Point {
  x: number;
  y: number;
}

export type Positions = Record<string, Point>;
