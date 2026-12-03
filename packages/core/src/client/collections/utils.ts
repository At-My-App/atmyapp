import { CollectionsListOptions } from "../clientTypes";

export const MAX_LIMIT = 250;
export const ORDERABLE_COLUMNS = new Set(["id", "created", "updated"]);
/** A top-level content field the server can order by. */
export const ORDERABLE_FIELD = /^[A-Za-z_][A-Za-z0-9_-]*$/;
export const SELECTABLE_COLUMNS = new Set(["id", "data", "created", "updated"]);
export const FIELD_NAME_REGEX = /^[A-Za-z0-9_]+$/;

/**
 * Checks if a field name is valid.
 * @param field The field name to check.
 * @returns True if the field name is valid, false otherwise.
 */
export function isValidFieldName(field: string): boolean {
  return FIELD_NAME_REGEX.test(field);
}

/**
 * Serializes a primitive value to a string.
 * @param value The value to serialize.
 * @returns The serialized value.
 */
export function serializePrimitive(value: any): string {
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

/** Text the server would read as a number, boolean or null rather than a string. */
const TYPED_TEXT = /^\s*(-?\d+(\.\d+)?([eE][+-]?\d+)?|true|false|null)\s*$/i;

/**
 * A filter value the server reads back exactly: strings that would be read as
 * another type, or that contain list syntax (`,` `(` `)` `"`), are quoted.
 */
export function serializeFilterValue(value: any): string {
  if (typeof value === "string" && (TYPED_TEXT.test(value) || /[,()"]/.test(value) || value !== value.trim()))
    return JSON.stringify(value);
  return serializePrimitive(value);
}

/**
 * Normalizes the select option to a string.
 * @param select The select option to normalize.
 * @returns The normalized select option.
 */
export function normalizeSelect(select?: CollectionsListOptions["select"]): string | undefined {
  if (!select) return undefined;
  if (typeof select === "string") {
    if (!select) return undefined;
    return select;
  }
  const allowed = select.filter((c) => SELECTABLE_COLUMNS.has(c));
  if (allowed.length === 0) return undefined;
  return allowed.join(",");
}

/**
 * Normalizes the order option to a string.
 * @param order The order option to normalize.
 * @returns The normalized order option.
 */
export function normalizeOrder(order?: CollectionsListOptions["order"]): string | undefined {
  if (!order) return undefined;
  const [col, dir] = order.split(".");
  // id, created, updated, or a top-level field of the entries.
  if (!ORDERABLE_COLUMNS.has(col) && !ORDERABLE_FIELD.test(col))
    throw new Error(`AtMyApp collections: cannot order by "${order}". Use a top-level field name, or id, created or updated.`);
  if (!dir) return col;
  if (dir !== "asc" && dir !== "desc") return col; // default asc if omitted
  return `${col}.${dir}`;
}