import type { SubmissionError, SubmissionFieldErrors } from "./submissionError";
import {
  AmaCustomEvent,
  AmaCustomEventDef,
} from "../definitions/AmaCustomEvent";
import { AmaEvent, AmaEventDef } from "../definitions/AmaEvent";
import { BaseDef } from "../definitions/Base";
import type {
  ArrayFieldDefinition,
  AssetFieldDefinition,
  CollectionDefinition,
  DocumentDefinition,
  Definition,
  EnumFieldDefinition,
  EventDefinition,
  FieldBase,
  FieldDefinition,
  FileDefinition,
  ObjectFieldDefinition,
  ReferenceFieldDefinition,
  ScalarFieldDefinition,
  SchemaDocument,
} from "@atmyapp/structure";
import type { AmaContent } from "../definitions/AmaContent";
import type { AmaFile } from "../definitions/AmaFile";
import type { AmaImage } from "../definitions/AmaImage";
import type { SystemConfigClient } from "./systemConfig";

export type CanonicalSchemaInput =
  | SchemaDocument
  | { definitions: Record<string, Definition> }
  | Record<string, Definition>;

type IsOptionalField<TField extends FieldBase> = TField extends {
  optional: true;
}
  ? true
  : TField extends { required: false }
    ? true
    : false;

type OptionalFieldKeys<TFields extends Record<string, FieldDefinition>> = {
  [K in keyof TFields]-?: IsOptionalField<TFields[K]> extends true ? K : never;
}[keyof TFields];

type RequiredFieldKeys<TFields extends Record<string, FieldDefinition>> =
  Exclude<keyof TFields, OptionalFieldKeys<TFields>>;

type StructuredObjectValue<TFields extends Record<string, FieldDefinition>> = {
  [K in RequiredFieldKeys<TFields>]: CanonicalFieldValue<TFields[K]>;
} & {
  [K in OptionalFieldKeys<TFields>]?: CanonicalFieldValue<TFields[K]>;
};

type ScalarValue<TField extends ScalarFieldDefinition> =
  TField["scalar"] extends "string"
    ? string
    : TField["scalar"] extends "number"
      ? number
      : TField["scalar"] extends "boolean"
        ? boolean
        : TField["scalar"] extends "null"
          ? null
          : string;

type EnumValue<TField extends EnumFieldDefinition> = TField["values"][number];

type FileAssetValue = {
  url: string;
  name?: string;
  mimeType?: string;
};

type ImageAssetValue = FileAssetValue & {
  alt?: string;
};

type SubmissionBinaryValue = Blob | File;

type SubmissionAssetValue<TField extends AssetFieldDefinition> =
  TField["assetKind"] extends "gallery"
    ? Array<
        | SubmissionBinaryValue
        | {
            file: SubmissionBinaryValue;
            name?: string;
            mimeType?: string;
            alt?: string;
          }
      >
    : TField["multiple"] extends true
      ? Array<
          | SubmissionBinaryValue
          | {
              file: SubmissionBinaryValue;
              name?: string;
              mimeType?: string;
              alt?: TField["assetKind"] extends "image" ? string : never;
            }
        >
      : | SubmissionBinaryValue
        | {
            file: SubmissionBinaryValue;
            name?: string;
            mimeType?: string;
            alt?: TField["assetKind"] extends "image" ? string : never;
          };

type AssetValue<TField extends AssetFieldDefinition> =
  TField["assetKind"] extends "gallery"
    ? ImageAssetValue[]
    : TField["multiple"] extends true
      ? (TField["assetKind"] extends "image"
          ? ImageAssetValue
          : FileAssetValue)[]
      : TField["assetKind"] extends "image"
        ? ImageAssetValue
        : FileAssetValue;

type ReferenceValue<TField extends ReferenceFieldDefinition> =
  TField["multiple"] extends true ? string[] : string;

type GeneratedSystemFields<
  TDefinition extends CollectionDefinition | DocumentDefinition,
> = TDefinition extends { systemFields?: { slug?: infer TSlug } }
  ? TSlug extends false | undefined | null
    ? {}
    : TSlug extends { enabled: false }
      ? {}
      : { slug: string }
  : {};

/**
 * One list item. Object items carry the stable `_key` AtMyApp gives each item
 * (useful as a render key), unless the list names its own identity field.
 */
type ListItemValue<TField extends ArrayFieldDefinition> =
  CanonicalFieldValue<TField["items"]> extends infer TItem
    ? TItem extends object
      ? TField["items"] extends ObjectFieldDefinition | { kind: "union" }
        ? TItem & (TField extends { identityField: string } ? {} : { _key?: string })
        : TItem
      : TItem
    : never;

type CanonicalFieldValue<TField extends FieldDefinition> = TField extends {
  kind: "order";
}
  ? number
  : TField extends ScalarFieldDefinition
    ? ScalarValue<TField>
    : TField extends EnumFieldDefinition
      ? EnumValue<TField>
      : TField extends ObjectFieldDefinition
        ? StructuredObjectValue<TField["fields"]>
        : TField extends ArrayFieldDefinition
          ? ListItemValue<TField>[]
          : TField extends AssetFieldDefinition
            ? AssetValue<TField>
            : TField extends ReferenceFieldDefinition
              ? ReferenceValue<TField>
              : TField extends {
                    kind: "union";
                    variants: infer TVariants extends FieldDefinition[];
                  }
                ? CanonicalFieldValue<TVariants[number]>
                : string;

type SubmissionFieldValue<TField extends FieldDefinition> = TField extends {
  kind: "order";
}
  ? number
  : TField extends ScalarFieldDefinition
    ? ScalarValue<TField>
    : TField extends EnumFieldDefinition
      ? EnumValue<TField>
      : TField extends ObjectFieldDefinition
        ? StructuredSubmissionObjectValue<TField["fields"]>
        : TField extends ArrayFieldDefinition
          ? SubmissionFieldValue<TField["items"]>[]
          : TField extends AssetFieldDefinition
            ? SubmissionAssetValue<TField>
            : TField extends ReferenceFieldDefinition
              ? ReferenceValue<TField>
              : TField extends {
                    kind: "union";
                    variants: infer TVariants extends FieldDefinition[];
                  }
                ? SubmissionFieldValue<TVariants[number]>
                : string;

type StructuredSubmissionObjectValue<
  TFields extends Record<string, FieldDefinition>,
> = {
  [K in RequiredFieldKeys<TFields>]: SubmissionFieldValue<TFields[K]>;
} & {
  [K in OptionalFieldKeys<TFields>]?: SubmissionFieldValue<TFields[K]>;
};

type CanonicalEntryType<
  TDefinition extends CollectionDefinition | DocumentDefinition,
> = StructuredObjectValue<TDefinition["fields"]> &
  GeneratedSystemFields<TDefinition>;

type ExtractDefinitions<TSchema> = TSchema extends {
  definitions: infer TDefinitions;
}
  ? TDefinitions extends Record<string, Definition>
    ? TDefinitions
    : {}
  : TSchema extends Record<string, Definition>
    ? TSchema
    : {};

type ExtractEvents<TSchema> = TSchema extends { events: infer TEvents }
  ? TEvents extends Record<string, EventDefinition>
    ? TEvents
    : {}
  : {};

type ExtractSubmissions<TSchema> = TSchema extends {
  submissions: infer TSubmissions;
}
  ? TSubmissions extends Record<
      string,
      { fields?: Record<string, FieldDefinition> }
    >
    ? TSubmissions
    : {}
  : {};

type ExtractSubmissionFields<
  TSchema,
  TName extends SubmissionName<TSchema>,
> = ExtractSubmissions<TSchema>[TName] extends {
  fields: infer TFields;
}
  ? TFields extends Record<string, FieldDefinition>
    ? TFields
    : {}
  : {};

type SubmissionPayload<
  TSchema,
  TName extends SubmissionName<TSchema>,
> = StructuredSubmissionObjectValue<ExtractSubmissionFields<TSchema, TName>>;

type CollectionDefinitions<TSchema> = {
  [
    K in keyof ExtractDefinitions<TSchema> as ExtractDefinitions<TSchema>[K] extends {
      kind: "collection";
    }
      ? K
      : never
  ]: ExtractDefinitions<TSchema>[K];
};

type CollectionName<TSchema> = keyof CollectionDefinitions<TSchema> & string;

type CollectionRow<
  TSchema,
  TName extends CollectionName<TSchema>,
> = CanonicalEntryType<
  Extract<CollectionDefinitions<TSchema>[TName], CollectionDefinition>
>;

type EventName<TSchema> = keyof ExtractEvents<TSchema> & string;
type SubmissionName<TSchema> = keyof ExtractSubmissions<TSchema> & string;

/** Field names of one submission, for typed `error.fields`. */
type SubmissionFieldName<TSchema, TName extends SubmissionName<TSchema>> =
  keyof ExtractSubmissionFields<TSchema, TName> & string;

type EventColumns<
  TSchema,
  TName extends EventName<TSchema>,
> = ExtractEvents<TSchema>[TName] extends {
  columns: infer TColumns extends string[];
}
  ? TColumns[number]
  : never;

export type AtMyAppClient<
  TSchema = unknown,
  THasRuntimeSchema extends boolean = false,
> = {
  diagnostics: ReturnType<
    typeof import("./diagnostics").createDiagnosticsClient
  >;
  storage: StorageClient<TSchema, THasRuntimeSchema>;
  analytics: AnalyticsClient<TSchema>;
  collections: CollectionsClient<TSchema>;
  submissions: SubmissionsClient<TSchema>;
  systemConfig: SystemConfigClient;
  localization: LocalizationClient;
};

export type StorageGetOptions = {
  previewKey?: string;
  locale?: string;
};

type StorageDefinition = DocumentDefinition | FileDefinition;

type StorageDefinitions<TSchema> = {
  [
    K in keyof ExtractDefinitions<TSchema> as ExtractDefinitions<TSchema>[K] extends {
      kind: "document" | "file" | "image";
    }
      ? K
      : never
  ]: ExtractDefinitions<TSchema>[K];
};

type TrimLeadingSlash<T extends string> = T extends `/${infer Rest}`
  ? TrimLeadingSlash<Rest>
  : T;

type TrimTrailingSlash<T extends string> = T extends `${infer Rest}/`
  ? TrimTrailingSlash<Rest>
  : T;

type NormalizeStoragePath<T extends string> = TrimTrailingSlash<
  TrimLeadingSlash<T>
>;

type StripExtension<T extends string> = T extends `${infer Base}.${string}`
  ? Base
  : T;

type EnsureDocumentPath<T extends string> = T extends
  `${string}.json` | `${string}.jsonx` | `${string}.md`
  ? T
  : `${T}.json`;

type DocumentStoragePath<
  TName extends string,
  TDefinition extends DocumentDefinition,
> = TDefinition["path"] extends string
  ? EnsureDocumentPath<NormalizeStoragePath<TDefinition["path"]>>
  : EnsureDocumentPath<NormalizeStoragePath<TName>>;

type FileStoragePath<TDefinition extends FileDefinition> = NormalizeStoragePath<
  TDefinition["path"]
>;

type StorageDefinitionAliases<
  TName extends string,
  TDefinition extends StorageDefinition,
> = TDefinition extends DocumentDefinition
  ? | NormalizeStoragePath<TName>
    | StripExtension<NormalizeStoragePath<TName>>
    | DocumentStoragePath<TName, TDefinition>
    | StripExtension<DocumentStoragePath<TName, TDefinition>>
  : TDefinition extends FileDefinition
    ? | NormalizeStoragePath<TName>
      | StripExtension<NormalizeStoragePath<TName>>
      | FileStoragePath<TDefinition>
      | StripExtension<FileStoragePath<TDefinition>>
    : never;

type StorageDefinitionDescriptor<
  TName extends string,
  TDefinition extends StorageDefinition,
> =
  StorageDefinitionAliases<TName, TDefinition> extends infer TAlias
    ? TAlias extends string
      ? {
          key: TAlias;
          name: TName;
          definition: TDefinition;
        }
      : never
    : never;

type StorageDefinitionDescriptors<TSchema> = {
  [
    K in keyof StorageDefinitions<TSchema> & string
  ]: StorageDefinitionDescriptor<
    K,
    Extract<StorageDefinitions<TSchema>[K], StorageDefinition>
  >;
}[keyof StorageDefinitions<TSchema> & string];

export type SchemaStorageKey<TSchema> =
  StorageDefinitionDescriptors<TSchema>["key"] & string;

type StorageDefinitionForKey<
  TSchema,
  TKey extends SchemaStorageKey<TSchema>,
> = Extract<StorageDefinitionDescriptors<TSchema>, { key: TKey }>["definition"];

export type StorageAssetValue = {
  url: string;
};

type StorageWrapperValueForDefinition<TDefinition extends StorageDefinition> =
  TDefinition extends DocumentDefinition
    ? AmaContent<CanonicalEntryType<TDefinition>, any>
    : TDefinition extends { kind: "image" }
      ? AmaImage<any>
      : AmaFile<any>;

type StorageRawValueForDefinition<TDefinition extends StorageDefinition> =
  TDefinition extends DocumentDefinition
    ? CanonicalEntryType<TDefinition>
    : StorageAssetValue;

type LegacyStorageClient = {
  getFromPath: (path: string, options?: StorageGetOptions) => Promise<unknown>;
  get<Ref extends BaseDef<string, unknown, string>>(
    path: Ref["path"],
    mode: Ref["type"],
    options?: StorageGetOptions,
  ): Promise<Ref["returnType"]>;
  getStaticUrl: (path: string, options?: StorageGetOptions) => Promise<string>;
};

type SchemaAwareStorageClient<TSchema> = {
  getFromPath: (path: string, options?: StorageGetOptions) => Promise<unknown>;
  get<TKey extends SchemaStorageKey<TSchema>>(
    key: TKey,
    options?: StorageGetOptions,
  ): Promise<
    StorageWrapperValueForDefinition<StorageDefinitionForKey<TSchema, TKey>>
  >;
  get<Ref extends BaseDef<string, unknown, string>>(
    path: Ref["path"],
    mode: Ref["type"],
    options?: StorageGetOptions,
  ): Promise<Ref["returnType"]>;
  getValue<TKey extends SchemaStorageKey<TSchema>>(
    key: TKey,
    options?: StorageGetOptions,
  ): Promise<
    StorageRawValueForDefinition<StorageDefinitionForKey<TSchema, TKey>>
  >;
  getStaticUrl: (path: string, options?: StorageGetOptions) => Promise<string>;
};

export type StorageClient<
  TSchema = unknown,
  THasRuntimeSchema extends boolean = false,
> = THasRuntimeSchema extends true
  ? SchemaAwareStorageClient<TSchema>
  : LegacyStorageClient;

export type ClientErrorPolicy = "quiet-empty" | "throw";

/**
 * Client mode determines how the client fetches data:
 * - 'online': Always fetch from the API (default)
 * - 'with-fallback': Try API first, fall back to the published local copy on failure
 * - 'local': Only read the local copy, including a space's drafts (offline mode)
 *
 * The ATMYAPP_CLIENT_MODE environment variable overrides the option, so a dev
 * server can switch to local content without a code change.
 */
export type ClientMode = "online" | "with-fallback" | "local";

/**
 * Configuration for local storage fallback
 */
export type LocalStorageOptions = {
  /**
   * Local content directory, relative to process.cwd(). `atmyapp content pull`
   * writes `.ama/content`, which is used when present; older snapshots from
   * `atmyapp snapshot download` live in `.ama/local`.
   * @default '.ama/content', then '.ama/local'
   */
  path?: string;
  /**
   * Space whose drafts local mode shows over the published copy.
   * @default ATMYAPP_SPACE, then .ama/content/.current, then "default"
   */
  space?: string;
  /**
   * Timeout in milliseconds before falling back to local storage (only used in 'with-fallback' mode)
   * @default 5000
   */
  timeoutMs?: number;
};

export type LocalDataSourceEntry = {
  id: string | number;
  data: Record<string, unknown>;
  createdAt?: string;
  updatedAt?: string;
};

/** What a local read is for: a translation, and whether drafts may be shown. */
export type LocalDataSourceContext = {
  locale?: string;
  /** True in with-fallback mode: return published content only. */
  publishedOnly?: boolean;
};

export type LocalDataSource = {
  readFile: (
    path: string,
    context?: LocalDataSourceContext,
  ) => Promise<string | ArrayBuffer | Record<string, unknown> | null>;
  readJson: (path: string, context?: LocalDataSourceContext) => Promise<unknown | null>;
  listCollection: (name: string, context?: LocalDataSourceContext) => Promise<LocalDataSourceEntry[]>;
  getStaticUrl?: (path: string, context?: LocalDataSourceContext) => Promise<string | null>;
};

export type AtMyAppClientOptions = {
  apiKey: string;
  baseUrl: string;
  schema?: CanonicalSchemaInput;
  customFetch?: typeof fetch;
  previewKey?: string;
  locale?: string;
  plugins?: string[];
  /**
   * Controls how collection and storage reads behave when a request fails or data is missing.
   * @default "quiet-empty"
   */
  errorPolicy?: ClientErrorPolicy;
  /**
   * 'client' for client-side requests with cache, 'priority' for requests to server without cache (mainly for server-side rendering, higher usage cost)
   */
  mode?: "client" | "priority";
  /**
   * Client mode for data fetching strategy
   * @default 'online'
   */
  clientMode?: ClientMode;
  /**
   * Local storage configuration for fallback/local modes
   */
  localStorage?: LocalStorageOptions;
  /**
   * Optional browser-friendly local data adapter used by local/with-fallback modes.
   */
  localDataSource?: LocalDataSource;
  /**
   * Called when a staged preview could not evaluate a collection query exactly.
   * Defaults to a console warning. `dataWithMeta` results also carry
   * `previewApproximate`.
   */
  onPreviewApproximate?: (info: { collection: string; method: string }) => void;
  /**
   * Treat an approximate preview as a failed request, following `errorPolicy`.
   * @default false
   */
  strictPreview?: boolean;
};

export type AnalyticsClient<TSchema = unknown> = {
  trackCustomEvent<Name extends EventName<TSchema>>(
    eventId: Name,
    data: Record<EventColumns<TSchema, Name>, any> | string[],
  ): Promise<boolean>;
  trackCustomEvent<Event extends AmaCustomEventDef<string, string[]>>(
    eventId: Event["id"],
    data: Record<Event["columns"][number], any> | string[],
  ): Promise<boolean>;

  trackEvent<Name extends EventName<TSchema>>(eventId: Name): Promise<boolean>;
  trackEvent<Event extends AmaEventDef<string>>(
    eventId: Event["id"],
  ): Promise<boolean>;
};

export type SubmissionFormEncType =
  "application/x-www-form-urlencoded" | "multipart/form-data";

export type SubmissionFormParams = {
  action: string;
  method: "POST";
  encType: SubmissionFormEncType;
};

export type SubmissionFormOptions = {
  returnTo?: string;
};

export type SubmissionUploadProgress = {
  loaded: number;
  total: number;
  /** 0–1. */
  fraction: number;
};

export type SubmissionSubmitOptions = {
  signal?: AbortSignal;
  /**
   * Sending again with the same key never stores the submission twice.
   * Generated per call when omitted; pass your own to make retries you do
   * yourself (e.g. a "Try again" button) safe too.
   */
  idempotencyKey?: string;
  /**
   * Automatic retries after a lost connection or a brief outage (default 2).
   * Refusals such as validation errors are never retried.
   */
  retry?: number | false;
  /**
   * Check the values against the schema before sending (default true when
   * the client has a schema). Problems come back without a request.
   */
  validate?: boolean;
  /** Upload progress for submissions with files (browsers; uses XMLHttpRequest). */
  onUploadProgress?: (progress: SubmissionUploadProgress) => void;
  /**
   * Token from a captcha widget you render yourself. Forms that post the
   * provider's own field (e.g. `cf-turnstile-response`) don't need this.
   */
  captchaToken?: string;
  /**
   * Test mode: runs every check and stores the submission as a test (kept for
   * 24 hours, no notifications or Actions). The result includes a step report.
   */
  test?: boolean;
};

export type SubmissionReportStep = {
  step: "resolve" | "guard" | "parse" | "protect" | "validate" | "store";
  ok: boolean;
  detail: string;
  data?: Record<string, unknown>;
};

export type SubmissionReport = { steps: SubmissionReportStep[] };

/** A stored submission. */
export type SubmissionSubmitResult = {
  submissionId: string;
  /** The same submission was already received (idempotency key replay). */
  duplicate?: boolean;
  /** Present in test mode. */
  report?: SubmissionReport;
};

/**
 * What `submit` resolves to. Every failure a visitor can hit (invalid
 * fields, captcha, rate limits, a lost connection) is a value; only
 * programming mistakes throw.
 */
export type SubmissionResult<Fields extends string = string> =
  | ({ ok: true } & SubmissionSubmitResult)
  | { ok: false; error: SubmissionError<Fields>; report?: SubmissionReport };

export type SubmissionValidationResult<Fields extends string = string> =
  /** `checked` is false when the client has no schema for this submission. */
  | { ok: true; checked: boolean }
  | { ok: false; checked: true; fields: SubmissionFieldErrors<Fields> };

export type SubmissionCaptchaProvider = "turnstile" | "recaptcha" | "hcaptcha";

export type SubmissionCaptcha = {
  provider: SubmissionCaptchaProvider;
  siteKey: string;
  /** reCAPTCHA only: v2 shows a checkbox, v3 is invisible. */
  version?: "v2" | "v3";
};

/** Everything needed to render a captcha widget in any framework. */
export type SubmissionCaptchaWidget = SubmissionCaptcha & {
  scriptSrc: string;
  /** Class the provider's script turns into a widget (visible widgets only). */
  className: string;
  /** Form field the provider writes its token to. */
  tokenField: string;
  /**
   * reCAPTCHA v3: nothing is rendered; call
   * `grecaptcha.execute(siteKey, { action: "submit" })` on submit and put the
   * token in `tokenField`.
   */
  invisible: boolean;
};

export type SubmissionTypeStatus = {
  type: string;
  acceptingResponses: boolean;
  requiresCaptcha: boolean;
  captchaProvider: SubmissionCaptchaProvider | null;
  /** Public widget settings when a captcha is configured. */
  captcha: SubmissionCaptcha | null;
  /** Render the hidden spam-trap field (`_ama_hp`). */
  honeypot: boolean;
  formUrl: string | null;
};

export type SubmissionsClient<TSchema = unknown> = {
  submit<Name extends SubmissionName<TSchema>>(
    submission: Name,
    data: SubmissionPayload<TSchema, Name> | FormData,
    options?: SubmissionSubmitOptions,
  ): Promise<SubmissionResult<SubmissionFieldName<TSchema, Name>>>;
  submit(
    submission: SubmissionName<TSchema> extends never ? string : never,
    data: Record<string, unknown> | FormData,
    options?: SubmissionSubmitOptions,
  ): Promise<SubmissionResult>;
  /** The schema's field checks without sending anything, e.g. on blur. */
  validate<Name extends SubmissionName<TSchema>>(
    submission: Name,
    data: Partial<SubmissionPayload<TSchema, Name>> | FormData,
  ): SubmissionValidationResult<SubmissionFieldName<TSchema, Name>>;
  validate(
    submission: SubmissionName<TSchema> extends never ? string : never,
    data: Record<string, unknown> | FormData,
  ): SubmissionValidationResult;
  getFormUrl<Name extends SubmissionName<TSchema>>(
    submission: Name,
    options?: SubmissionFormOptions,
  ): Promise<string>;
  getFormUrl(
    submission: SubmissionName<TSchema> extends never ? string : never,
    options?: SubmissionFormOptions,
  ): Promise<string>;
  getFormParams<Name extends SubmissionName<TSchema>>(
    submission: Name,
    options?: SubmissionFormOptions,
  ): Promise<SubmissionFormParams>;
  getFormParams(
    submission: SubmissionName<TSchema> extends never ? string : never,
    options?: SubmissionFormOptions,
  ): Promise<SubmissionFormParams>;
  isAcceptingResponses<Name extends SubmissionName<TSchema>>(
    submission: Name,
  ): Promise<boolean>;
  isAcceptingResponses(
    submission: SubmissionName<TSchema> extends never ? string : never,
  ): Promise<boolean>;
  getTypeStatus<Name extends SubmissionName<TSchema>>(
    submission: Name,
  ): Promise<SubmissionTypeStatus | null>;
  getTypeStatus(
    submission: SubmissionName<TSchema> extends never ? string : never,
  ): Promise<SubmissionTypeStatus | null>;
};

// Collections types
export type CollectionsOrderDirection = "asc" | "desc";
export type CollectionsComparisonOp = "eq" | "lt" | "lte" | "gt" | "gte" | "in";
export type CollectionsPrimitive = string | number | boolean | Date;

export type CollectionsListWithMeta<Row> = {
  rows: Row[];
  total: number;
  /** True when a staged preview could not evaluate the query exactly. */
  previewApproximate?: boolean;
};

export type CollectionsSingleWithMeta<Row> = {
  row: Row | null;
  total: number;
  /** True when a staged preview could not evaluate the query exactly. */
  previewApproximate?: boolean;
};

export type CollectionsFormat = "raw" | "data" | "dictionary" | "dataWithMeta";

export type CollectionsRawEntry<Row = any> = {
  id: string | number;
  data: Row;
  [key: string]: unknown;
};

export type CollectionsListResult<
  Row,
  Format extends CollectionsFormat = "data",
> = Format extends "raw"
  ? CollectionsRawEntry<Row>[]
  : Format extends "dictionary"
    ? Record<string, Row>
    : Format extends "dataWithMeta"
      ? CollectionsListWithMeta<Row>
      : Row[];

export type CollectionsSingleResult<
  Row,
  Format extends CollectionsFormat = "data",
> = Format extends "raw"
  ? CollectionsRawEntry<Row> | null
  : Format extends "dictionary"
    ? Record<string, Row> | null
    : Format extends "dataWithMeta"
      ? CollectionsSingleWithMeta<Row>
      : Row | null;

export type CollectionsFilterExpr =
  | {
      type: "comparison";
      field: string;
      op: CollectionsComparisonOp;
      value: CollectionsPrimitive | CollectionsPrimitive[];
    }
  | { type: "and"; conditions: CollectionsFilterExpr[] }
  | { type: "or"; conditions: CollectionsFilterExpr[] }
  | { type: "not"; condition: CollectionsFilterExpr };

export type CollectionsListOptions<Format extends CollectionsFormat = "data"> =
  {
    select?:
      | "id"
      | "data"
      | "created"
      | "updated"
      | Array<"id" | "data" | "created" | "updated">;
    /** `id`, `created`, `updated` or a top-level field, with `.asc` or `.desc`. */
    order?:
      | `${"id" | "created" | "updated"}${"" | ".asc" | ".desc"}`
      | `${string}.${"asc" | "desc"}`
      | (string & {});
    range?: [number, number];
    limit?: number;
    offset?: number;
    filter?: CollectionsFilterExpr;
    previewKey?: string;
    plugins?: string[];
    locale?: string;
    format?: Format;
    /** Overrides the client's `strictPreview` for this request. */
    strictPreview?: boolean;
  };

export type CollectionsResponse<Row = any> = {
  success: boolean;
  data?: Row[];
  error?: string;
};

export type LocaleStatus = "missing" | "incomplete" | "current" | "outdated";

export type LocalizationStatus = {
  locale: string;
  status: LocaleStatus;
  missingPathCount: number;
  outdatedPathCount: number;
};

export type CollectionLocalizationSummary = {
  locale: string;
  total: number;
  incomplete: number;
  current: number;
  outdated: number;
};

export type LocalizationDiscovery<T> = {
  defaultLocale: string | null;
  locales: T[];
};

export type LocalizationClient = {
  getStorageLocales(
    path: string,
  ): Promise<LocalizationDiscovery<LocalizationStatus>>;
  getCollectionLocales(
    collection: string,
  ): Promise<LocalizationDiscovery<CollectionLocalizationSummary>>;
  getCollectionEntryLocales(
    collection: string,
    entryId: string | number,
  ): Promise<LocalizationDiscovery<LocalizationStatus>>;
};

export type CollectionsResponseRaw<Row = any> = {
  success: boolean;
  data?: {
    entries: Row[];
    total: number;
    /**
     * Set by a staged preview it could not evaluate exactly (OR filters,
     * nested fields, very large collections). Staged versions of the returned
     * entries are shown, but membership, order and total may differ from what
     * publishing would give.
     */
    previewApproximate?: boolean;
  };
  error?: string;
};

export type CollectionsClient<TSchema = unknown> = {
  // listRaw overloads (typed via AmaCollectionDef or generic Row)
  listRaw<Name extends CollectionName<TSchema>>(
    collection: Name,
    options?: CollectionsListOptions,
  ): Promise<CollectionsResponseRaw<CollectionRow<TSchema, Name>>>;
  listRaw<
    Def extends import("../definitions/AmaCollection").AmaCollectionDef<
      string,
      any,
      any
    >,
  >(
    collection: string,
    options?: CollectionsListOptions,
  ): Promise<CollectionsResponseRaw<Def["structure"]["__rowType"]>>;
  listRaw<Row = any>(
    collection: string,
    options?: CollectionsListOptions,
  ): Promise<CollectionsResponseRaw<Row>>;

  // list overloads (typed via AmaCollectionDef or generic Row)
  list<
    Name extends CollectionName<TSchema>,
    Format extends CollectionsFormat = "data",
  >(
    collection: Name,
    options?: CollectionsListOptions<Format>,
  ): Promise<CollectionsListResult<CollectionRow<TSchema, Name>, Format>>;
  list<
    Def extends import("../definitions/AmaCollection").AmaCollectionDef<
      string,
      any,
      any
    >,
    Format extends CollectionsFormat = "data",
  >(
    collection: string,
    options?: CollectionsListOptions<Format>,
  ): Promise<CollectionsListResult<Def["structure"]["__rowType"], Format>>;
  list<Row = any, Format extends CollectionsFormat = "data">(
    collection: string,
    options?: CollectionsListOptions<Format>,
  ): Promise<CollectionsListResult<Row, Format>>;

  // getById overloads (typed via AmaCollectionDef or generic Row)
  getById<
    Name extends CollectionName<TSchema>,
    Format extends CollectionsFormat = "data",
  >(
    collection: Name,
    id: string | number,
    options?: CollectionsListOptions<Format>,
  ): Promise<CollectionsSingleResult<CollectionRow<TSchema, Name>, Format>>;
  getById<
    Def extends import("../definitions/AmaCollection").AmaCollectionDef<
      string,
      any,
      any
    >,
    Format extends CollectionsFormat = "data",
  >(
    collection: string,
    id: string | number,
    options?: CollectionsListOptions<Format>,
  ): Promise<CollectionsSingleResult<Def["structure"]["__rowType"], Format>>;
  getById<Row = any, Format extends CollectionsFormat = "data">(
    collection: string,
    id: string | number,
    options?: CollectionsListOptions<Format>,
  ): Promise<CollectionsSingleResult<Row, Format>>;

  // Add: first helper
  first<
    Name extends CollectionName<TSchema>,
    Format extends CollectionsFormat = "data",
  >(
    collection: Name,
    options?: CollectionsListOptions<Format>,
  ): Promise<CollectionsSingleResult<CollectionRow<TSchema, Name>, Format>>;
  first<
    Def extends import("../definitions/AmaCollection").AmaCollectionDef<
      string,
      any,
      any
    >,
    Format extends CollectionsFormat = "data",
  >(
    collection: string,
    options?: CollectionsListOptions<Format>,
  ): Promise<CollectionsSingleResult<Def["structure"]["__rowType"], Format>>;
  first<Row = any, Format extends CollectionsFormat = "data">(
    collection: string,
    options?: CollectionsListOptions<Format>,
  ): Promise<CollectionsSingleResult<Row, Format>>;

  // Add: getManyByIds helper
  getManyByIds<
    Name extends CollectionName<TSchema>,
    Format extends CollectionsFormat = "data",
  >(
    collection: Name,
    ids: Array<string | number>,
    options?: CollectionsListOptions<Format>,
  ): Promise<CollectionsListResult<CollectionRow<TSchema, Name>, Format>>;
  getManyByIds<
    Def extends import("../definitions/AmaCollection").AmaCollectionDef<
      string,
      any,
      any
    >,
    Format extends CollectionsFormat = "data",
  >(
    collection: string,
    ids: Array<string | number>,
    options?: CollectionsListOptions<Format>,
  ): Promise<CollectionsListResult<Def["structure"]["__rowType"], Format>>;
  getManyByIds<Row = any, Format extends CollectionsFormat = "data">(
    collection: string,
    ids: Array<string | number>,
    options?: CollectionsListOptions<Format>,
  ): Promise<CollectionsListResult<Row, Format>>;
};

export type {
  CollectionName as CanonicalCollectionName,
  CollectionRow as CanonicalCollectionRow,
  EventName as CanonicalEventName,
  EventColumns as CanonicalEventColumns,
  ExtractDefinitions as CanonicalSchemaDefinitions,
  ExtractEvents as CanonicalSchemaEvents,
};
