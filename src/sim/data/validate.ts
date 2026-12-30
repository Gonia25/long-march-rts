/** Strict runtime schema helpers for DataRegistry. */

export class DataValidationError extends Error {
  readonly issues: readonly string[];

  constructor(issues: readonly string[]) {
    super(`DataRegistry validation failed with ${issues.length} error(s):\n${issues.join("\n")}`);
    this.name = "DataValidationError";
    this.issues = issues;
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function pushIssue(issues: string[], path: string, message: string): void {
  issues.push(`${path}: ${message}`);
}

export function expectRecord(
  issues: string[],
  path: string,
  value: unknown,
): Record<string, unknown> | undefined {
  if (!isRecord(value)) {
    pushIssue(issues, path, "expected object");
    return undefined;
  }
  return value;
}

export function expectArray(issues: string[], path: string, value: unknown): unknown[] | undefined {
  if (!Array.isArray(value)) {
    pushIssue(issues, path, "expected array");
    return undefined;
  }
  return value;
}

export function expectString(issues: string[], path: string, value: unknown): string | undefined {
  if (typeof value !== "string" || value.length === 0) {
    pushIssue(issues, path, "expected non-empty string");
    return undefined;
  }
  return value;
}

export function expectBoolean(issues: string[], path: string, value: unknown): boolean | undefined {
  if (typeof value !== "boolean") {
    pushIssue(issues, path, "expected boolean");
    return undefined;
  }
  return value;
}

export function expectNumber(issues: string[], path: string, value: unknown): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    pushIssue(issues, path, "expected finite number");
    return undefined;
  }
  return value;
}

export function expectInt(issues: string[], path: string, value: unknown): number | undefined {
  const n = expectNumber(issues, path, value);
  if (n === undefined) return undefined;
  if (!Number.isInteger(n)) {
    pushIssue(issues, path, "expected integer");
    return undefined;
  }
  return n;
}

export function expectStringOrNull(
  issues: string[],
  path: string,
  value: unknown,
): string | null | undefined {
  if (value === null) return null;
  return expectString(issues, path, value);
}

export function expectStringArray(
  issues: string[],
  path: string,
  value: unknown,
): string[] | undefined {
  const arr = expectArray(issues, path, value);
  if (arr === undefined) return undefined;
  const out: string[] = [];
  for (let i = 0; i < arr.length; i++) {
    const item = expectString(issues, `${path}[${i}]`, arr[i]);
    if (item !== undefined) out.push(item);
  }
  return out;
}

export function expectCost(
  issues: string[],
  path: string,
  value: unknown,
  resourceIds: readonly string[],
): Record<string, number> | undefined {
  const rec = expectRecord(issues, path, value);
  if (rec === undefined) return undefined;
  const cost: Record<string, number> = {};
  for (const id of resourceIds) {
    const n = expectInt(issues, `${path}.${id}`, rec[id]);
    if (n !== undefined) {
      if (n < 0) pushIssue(issues, `${path}.${id}`, "cost cannot be negative");
      cost[id] = n;
    }
  }
  for (const key of Object.keys(rec)) {
    if (!resourceIds.includes(key)) {
      pushIssue(issues, `${path}.${key}`, "unknown resource key");
    }
  }
  return cost;
}

export function uniqueIds(issues: string[], path: string, ids: readonly string[]): void {
  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) pushIssue(issues, path, `duplicate id '${id}'`);
    seen.add(id);
  }
}
