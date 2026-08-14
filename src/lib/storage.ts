import type { Positions } from '../types';

// Keep the original key while node ids/topology remain compatible so existing
// personal coordinates survive schema metadata-only updates.
export const LOCAL_LAYOUT_KEY = 'chaekbaki-erd:layout:0001-0009:v1';

function isFinitePoint(value: unknown): value is { x: number; y: number } {
  if (!value || typeof value !== 'object') return false;
  const point = value as { x?: unknown; y?: unknown };
  return (
    typeof point.x === 'number' &&
    Number.isFinite(point.x) &&
    typeof point.y === 'number' &&
    Number.isFinite(point.y)
  );
}

export function readPersonalLayout(validTableIds: ReadonlySet<string>): Positions | null {
  try {
    const raw = window.localStorage.getItem(LOCAL_LAYOUT_KEY);
    if (!raw) return null;

    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;

    const validEntries = Object.entries(parsed).filter(
      ([id, point]) => validTableIds.has(id) && isFinitePoint(point),
    );

    return validEntries.length > 0 ? Object.fromEntries(validEntries) : null;
  } catch {
    return null;
  }
}
export function writePersonalLayout(positions: Positions): void {
  try {
    window.localStorage.setItem(LOCAL_LAYOUT_KEY, JSON.stringify(positions));
  } catch {
    // 사생활 보호 모드나 저장 공간 제한에서도 ERD 조회 자체는 계속 동작한다.
  }
}

export function clearPersonalLayout(): void {
  try {
    window.localStorage.removeItem(LOCAL_LAYOUT_KEY);
  } catch {
    // localStorage 사용이 차단된 환경에서는 현재 세션의 자동 배치만 적용한다.
  }
}
