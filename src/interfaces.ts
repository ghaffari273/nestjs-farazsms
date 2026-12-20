/**
 * Faraz SMS web service types.
 * Base URL: https://api.iranpayamak.com — authentication via the `Api-Key` header.
 */

/** Digit format used when rendering the message. */
export type NumberFormat = 'english' | 'persian';

/** Minimal `fetch`-compatible function signature (global fetch in Node >= 18). */
export type FetchLike = (
  input: string,
  init?: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    signal?: AbortSignal;
  },
) => Promise<{
  ok: boolean;
  status: number;
  statusText: string;
  text(): Promise<string>;
}>;

/** Options accepted by {@link FarazSmsModule.forRoot}. */
export interface FarazSmsModuleOptions {
  /** API key created in the panel («خدمات و وب‌سرویس» → «لیست کلیدهای دسترسی»). */
  apiKey: string;
  /** Default sender line used when a call does not pass `lineNumber`. */
  lineNumber?: string;
  /** Default digit format. Defaults to `english`. */
  numberFormat?: NumberFormat;
  /** Override the API base URL. Defaults to `https://api.iranpayamak.com`. */
  baseUrl?: string;
  /** Request timeout in milliseconds. Defaults to 30000. */
  timeoutMs?: number;
  /** Register the module globally. Defaults to `false`. */
  isGlobal?: boolean;
  /** Custom fetch implementation (useful for testing or custom agents). */
  fetch?: FetchLike;
}

/** Factory that produces module options asynchronously. */
export interface FarazSmsOptionsFactory {
  createFarazSmsOptions(): Promise<FarazSmsModuleOptions> | FarazSmsModuleOptions;
}

/** Options accepted by {@link FarazSmsModule.forRootAsync}. */
export interface FarazSmsModuleAsyncOptions {
  imports?: any[];
  inject?: any[];
  useFactory?: (...args: any[]) => Promise<FarazSmsModuleOptions> | FarazSmsModuleOptions;
  useClass?: new (...args: any[]) => FarazSmsOptionsFactory;
  useExisting?: new (...args: any[]) => FarazSmsOptionsFactory;
  isGlobal?: boolean;
}

/** A phonebook selection for simple sends. */
export interface PhoneBookSelection {
  /** Phonebook id. */
  id: number;
  /** Optional offset. */
  offset?: number;
  /** Optional limit. */
  limit?: number;
}

/** Options common to send calls. */
export interface SendOptions {
  /** Sender line. Falls back to the module `lineNumber`. */
  lineNumber?: string;
  /** Digit format. Falls back to the module `numberFormat` (default `english`). */
  numberFormat?: NumberFormat;
  /** Schedule time, e.g. `2026-03-20T10:00:00Z`. */
  schedule?: string | null;
  /** Optional `Idempotency-Key` header (8–128 chars of letters, digits and `._:-`). */
  idempotencyKey?: string;
}

/**
 * Input for `POST /ws/v1/sms/simple`.
 * Provide exactly one of `recipients` or `selectedPhoneBooks`.
 */
export interface SendSimpleOptions extends SendOptions {
  /** Message text. */
  text: string;
  /** Direct recipients, each like `09120000000`. */
  recipients?: string[];
  /** Phonebooks to send to. */
  selectedPhoneBooks?: PhoneBookSelection[];
}

/** Input for `POST /ws/v1/sms/pattern`. */
export interface SendPatternOptions extends SendOptions {
  /** Pattern code (UID) created in the panel. */
  code: string;
  /** Single recipient, like `09120000000`. */
  recipient: string;
  /** Pattern variable values, e.g. `{ code: "12345" }`. */
  attributes?: Record<string, string | number>;
}

/** Filters for `GET /ws/v1/lines/accessible`. */
export interface GetLinesOptions {
  search?: string;
  isDedicated?: boolean;
}

/** Standard API envelope. */
export interface ApiResult<T = unknown> {
  status: 'success' | 'error' | string;
  data: T;
  message?: string | null;
  /** Optional warnings (e.g. service pattern sent from a non-service line). */
  warnings?: ApiWarning[];
}

export interface ApiWarning {
  code: string;
  message?: string;
  remedy?: string;
  suggested_lines?: string[];
}

/** Result of a send request (`ApiResultNumber`). */
export interface SendResult {
  /** Send request id. */
  id?: number;
  type?: string;
  status?: string;
  metadata?: Record<string, unknown> | null;
  schedule?: string | null;
  [key: string]: unknown;
}

export interface BalanceDetail {
  count: number;
  rate: number;
  amount: number;
}

/** Account balance data. Amounts are in Toman. */
export interface BalanceData {
  balanceAmount?: number;
  balanceCount?: number;
  details?: BalanceDetail[];
  [key: string]: unknown;
}

export type SendResponse = ApiResult<SendResult | number | null>;
export type BalanceResponse = ApiResult<BalanceData | number | null>;
export type LinesResponse = ApiResult<unknown>;
