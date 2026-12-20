import { Inject, Injectable } from '@nestjs/common';
import {
  FARAZSMS_DEFAULT_BASE_URL,
  FARAZSMS_DEFAULT_TIMEOUT_MS,
  FARAZSMS_ENDPOINTS,
  FARAZSMS_MODULE_OPTIONS,
} from './constants';
import {
  FarazSmsApiError,
  FarazSmsConfigurationError,
  FarazSmsNetworkError,
} from './errors';
import type {
  ApiResult,
  BalanceResponse,
  FarazSmsModuleOptions,
  FetchLike,
  GetLinesOptions,
  LinesResponse,
  NumberFormat,
  SendPatternOptions,
  SendResponse,
  SendSimpleOptions,
} from './interfaces';

/**
 * Injectable client for the official Faraz SMS REST API.
 *
 * Every request is sent to `https://api.iranpayamak.com` with the
 * `Api-Key: <YOUR_API_KEY>` header and a JSON body.
 */
@Injectable()
export class FarazSmsService {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly lineNumber?: string;
  private readonly numberFormat: NumberFormat;
  private readonly timeoutMs: number;
  private readonly fetchFn: FetchLike;

  constructor(
    @Inject(FARAZSMS_MODULE_OPTIONS) options: FarazSmsModuleOptions,
  ) {
    if (!options || typeof options.apiKey !== 'string' || !options.apiKey.trim()) {
      throw new FarazSmsConfigurationError(
        'FarazSmsModule: "apiKey" is required. Create an API key in the Faraz SMS panel.',
      );
    }
    this.apiKey = options.apiKey.trim();
    this.baseUrl = (options.baseUrl || FARAZSMS_DEFAULT_BASE_URL).replace(/\/+$/, '');
    this.lineNumber = options.lineNumber;
    this.numberFormat = options.numberFormat ?? 'english';
    this.timeoutMs = options.timeoutMs ?? FARAZSMS_DEFAULT_TIMEOUT_MS;
    const f = options.fetch ?? ((globalThis as any).fetch as FetchLike | undefined);
    if (!f) {
      throw new FarazSmsConfigurationError(
        'FarazSmsModule: global fetch is not available. Use Node.js 18+ or provide a "fetch" implementation.',
      );
    }
    this.fetchFn = f;
  }

  /**
   * Send a simple (plain text) SMS — `POST /ws/v1/sms/simple`.
   * Provide exactly one of `recipients` or `selectedPhoneBooks`.
   */
  async sendSimple(options: SendSimpleOptions): Promise<SendResponse> {
    if (!options || typeof options.text !== 'string' || options.text.length === 0) {
      throw new FarazSmsConfigurationError('sendSimple: "text" is required.');
    }
    const hasRecipients = Array.isArray(options.recipients) && options.recipients.length > 0;
    const hasPhoneBooks =
      Array.isArray(options.selectedPhoneBooks) && options.selectedPhoneBooks.length > 0;
    if (!hasRecipients && !hasPhoneBooks) {
      throw new FarazSmsConfigurationError(
        'sendSimple: provide "recipients" or "selectedPhoneBooks".',
      );
    }
    const body: Record<string, unknown> = {
      text: options.text,
      line_number: this.resolveLine(options.lineNumber, 'sendSimple'),
      number_format: options.numberFormat ?? this.numberFormat,
    };
    if (hasRecipients) body.recipients = options.recipients;
    if (hasPhoneBooks) body.selectedPhoneBooks = options.selectedPhoneBooks;
    if (options.schedule !== undefined) body.schedule = options.schedule;
    return this.request<SendResponse>('POST', FARAZSMS_ENDPOINTS.simple, body, options.idempotencyKey);
  }

  /**
   * Send a pattern-based SMS (e.g. OTP) — `POST /ws/v1/sms/pattern`.
   * Pattern sending is the fastest and most reliable method.
   */
  async sendPattern(options: SendPatternOptions): Promise<SendResponse> {
    if (!options || typeof options.code !== 'string' || !options.code) {
      throw new FarazSmsConfigurationError('sendPattern: "code" is required.');
    }
    if (typeof options.recipient !== 'string' || !options.recipient) {
      throw new FarazSmsConfigurationError('sendPattern: "recipient" is required.');
    }
    const attributes: Record<string, string> = {};
    for (const [k, v] of Object.entries(options.attributes ?? {})) {
      attributes[k] = String(v);
    }
    const body: Record<string, unknown> = {
      code: options.code,
      recipient: options.recipient,
      attributes,
      line_number: this.resolveLine(options.lineNumber, 'sendPattern'),
      number_format: options.numberFormat ?? this.numberFormat,
    };
    if (options.schedule !== undefined) body.schedule = options.schedule;
    return this.request<SendResponse>('POST', FARAZSMS_ENDPOINTS.pattern, body, options.idempotencyKey);
  }

  /** Get the account balance — `GET /ws/v1/account/balance`. */
  async getBalance(): Promise<BalanceResponse> {
    return this.request<BalanceResponse>('GET', FARAZSMS_ENDPOINTS.balance);
  }

  /** List accessible sender lines — `GET /ws/v1/lines/accessible`. */
  async getLines(options: GetLinesOptions = {}): Promise<LinesResponse> {
    const params = new URLSearchParams();
    if (options.search !== undefined) params.set('search', options.search);
    if (options.isDedicated !== undefined) params.set('is_dedicated', options.isDedicated ? '1' : '0');
    const qs = params.toString();
    return this.request<LinesResponse>('GET', FARAZSMS_ENDPOINTS.lines + (qs ? `?${qs}` : ''));
  }

  /** Low-level request helper for any Faraz SMS endpoint. */
  async request<T extends ApiResult<unknown> = ApiResult<unknown>>(
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    path: string,
    body?: unknown,
    idempotencyKey?: string,
  ): Promise<T> {
    const headers: Record<string, string> = {
      'Api-Key': this.apiKey,
      Accept: 'application/json',
    };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
    const timer = controller ? setTimeout(() => controller.abort(), this.timeoutMs) : undefined;
    const url = this.baseUrl + (path.startsWith('/') ? path : `/${path}`);

    let res: Awaited<ReturnType<FetchLike>>;
    try {
      res = await this.fetchFn(url, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: controller?.signal,
      });
    } catch (err) {
      const aborted = (err as any)?.name === 'AbortError';
      throw new FarazSmsNetworkError(
        aborted
          ? `Faraz SMS request timed out after ${this.timeoutMs} ms`
          : `Faraz SMS request failed: ${(err as Error)?.message ?? String(err)}`,
        err,
      );
    } finally {
      if (timer) clearTimeout(timer);
    }

    const raw = await res.text();
    let parsed: any = null;
    if (raw) {
      try {
        parsed = JSON.parse(raw);
      } catch {
        parsed = raw;
      }
    }

    const apiStatus = parsed && typeof parsed === 'object' ? parsed.status : undefined;
    if (!res.ok || apiStatus === 'error') {
      const message =
        (parsed && typeof parsed === 'object' && typeof parsed.message === 'string' && parsed.message) ||
        `Faraz SMS API error (HTTP ${res.status}${res.statusText ? ' ' + res.statusText : ''})`;
      throw new FarazSmsApiError(message, res.status, parsed);
    }
    return parsed as T;
  }

  private resolveLine(line: string | undefined, method: string): string {
    const resolved = line ?? this.lineNumber;
    if (!resolved) {
      throw new FarazSmsConfigurationError(
        `${method}: "lineNumber" is required (pass it per call or set "lineNumber" in FarazSmsModule options).`,
      );
    }
    return resolved;
  }
}
