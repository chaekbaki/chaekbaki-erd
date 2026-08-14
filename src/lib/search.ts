import type { ColumnDefinition, TableDefinition } from '../types';

export interface SearchMatch {
  table: TableDefinition;
  columns: ColumnDefinition[];
  tableMatched: boolean;
}

function includes(value: string | undefined, query: string): boolean {
  return value?.toLocaleLowerCase('ko-KR').includes(query) ?? false;
}

export function searchTables(tables: TableDefinition[], rawQuery: string): SearchMatch[] {
  const query = rawQuery.trim().toLocaleLowerCase('ko-KR');
  if (!query) {
    return tables.map((table) => ({ table, columns: [], tableMatched: true }));
  }

  return tables.flatMap((table) => {
    const tableMatched = [
      table.id,
      table.name,
      table.logicalName,
      table.description,
      table.domain,
    ].some((value) => includes(value, query));

    const columns = table.columns.filter((column) =>
      [
        column.name,
        column.type,
        column.description,
        column.defaultValue,
        ...(column.checks ?? []),
      ].some((value) => includes(value, query)),
    );

    return tableMatched || columns.length > 0 ? [{ table, columns, tableMatched }] : [];
  });
}

export function tableMatchesQuery(table: TableDefinition, rawQuery: string): boolean {
  return searchTables([table], rawQuery).length > 0;
}

export function columnMatchesQuery(column: ColumnDefinition, rawQuery: string): boolean {
  const query = rawQuery.trim().toLocaleLowerCase('ko-KR');
  if (!query) return false;
  return [
    column.name,
    column.type,
    column.description,
    column.defaultValue,
    ...(column.checks ?? []),
  ].some((value) => includes(value, query));
}
