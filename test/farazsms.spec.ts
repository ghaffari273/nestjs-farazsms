import 'reflect-metadata';
import { Injectable, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  FarazSmsApiError,
  FarazSmsConfigurationError,
  FarazSmsModule,
  FarazSmsNetworkError,
  FarazSmsOptionsFactory,
  FarazSmsService,
} from '../src';

type Call = { url: string; init: any };

function mockFetch(status = 200, body: unknown = { status: 'success', data: { id: 42 }, message: '' }) {
  const calls: Call[] = [];
  const fn = jest.fn(async (url: string, init: any) => {
    calls.push({ url, init });
    return {
      ok: status >= 200 && status < 300,
      status,
      statusText: status === 200 ? 'OK' : 'Error',
      text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
    };
  });
  return { fn, calls };
}

async function createService(opts: Record<string, unknown> = {}) {
  const moduleRef = await Test.createTestingModule({
    imports: [FarazSmsModule.forRoot({ apiKey: 'test-key', lineNumber: '90008361', ...opts } as any)],
  }).compile();
  return moduleRef.get(FarazSmsService);
}

describe('FarazSmsModule.forRoot', () => {
  it('provides FarazSmsService', async () => {
    const svc = await createService({ fetch: mockFetch().fn });
    expect(svc).toBeInstanceOf(FarazSmsService);
  });

  it('throws when apiKey is missing', async () => {
    await expect(
      Test.createTestingModule({
        imports: [FarazSmsModule.forRoot({ apiKey: '' } as any)],
      }).compile(),
    ).rejects.toThrow(FarazSmsConfigurationError);
  });

  it('is not global by default and global when requested', () => {
    expect(FarazSmsModule.forRoot({ apiKey: 'k' }).global).toBe(false);
    expect(FarazSmsModule.forRoot({ apiKey: 'k', isGlobal: true }).global).toBe(true);
    expect(FarazSmsModule.forRootAsync({ useFactory: () => ({ apiKey: 'k' }), isGlobal: true }).global).toBe(true);
  });
});

describe('FarazSmsModule.forRootAsync', () => {
  it('supports useFactory with inject', async () => {
    const { fn } = mockFetch();
    @Module({
      providers: [{ provide: 'CFG', useValue: { key: 'async-key', line: '3000505' } }],
      exports: ['CFG'],
    })
    class CfgModule {}

    const moduleRef = await Test.createTestingModule({
      imports: [
        FarazSmsModule.forRootAsync({
          imports: [CfgModule],
          inject: ['CFG'],
          useFactory: (cfg: any) => ({ apiKey: cfg.key, lineNumber: cfg.line, fetch: fn }),
        }),
      ],
    }).compile();
    const svc = moduleRef.get(FarazSmsService);
    await svc.sendPattern({ code: 'abc', recipient: '09120000000', attributes: { code: 1 } });
    const [, init] = fn.mock.calls[0] as any;
    expect(init.headers['Api-Key']).toBe('async-key');
    expect(JSON.parse(init.body).line_number).toBe('3000505');
  });

  it('supports useClass', async () => {
    const { fn, calls } = mockFetch();
    @Injectable()
    class OptionsFactory implements FarazSmsOptionsFactory {
      createFarazSmsOptions() {
        return { apiKey: 'class-key', fetch: fn as any };
      }
    }
    const moduleRef = await Test.createTestingModule({
      imports: [FarazSmsModule.forRootAsync({ useClass: OptionsFactory })],
    }).compile();
    await moduleRef.get(FarazSmsService).getBalance();
    expect(calls[0].init.headers['Api-Key']).toBe('class-key');
  });

  it('supports useExisting', async () => {
    const { fn, calls } = mockFetch();
    @Injectable()
    class OptionsFactory implements FarazSmsOptionsFactory {
      createFarazSmsOptions() {
        return { apiKey: 'existing-key', fetch: fn as any };
      }
    }
    @Module({ providers: [OptionsFactory], exports: [OptionsFactory] })
    class OptionsModule {}

    const moduleRef = await Test.createTestingModule({
      imports: [
        FarazSmsModule.forRootAsync({ imports: [OptionsModule], useExisting: OptionsFactory }),
      ],
    }).compile();
    await moduleRef.get(FarazSmsService).getBalance();
    expect(calls[0].init.headers['Api-Key']).toBe('existing-key');
  });

  it('rejects async options without a factory', () => {
    expect(() => FarazSmsModule.forRootAsync({})).toThrow(/useFactory/);
  });
});

describe('FarazSmsService.sendSimple', () => {
  it('posts to /ws/v1/sms/simple with Api-Key header and JSON body', async () => {
    const { fn, calls } = mockFetch(200, { status: 'success', data: { id: 7 }, message: '' });
    const svc = await createService({ fetch: fn });
    const res = await svc.sendSimple({ text: 'hello', recipients: ['09120000000', '09120000002'] });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('https://api.iranpayamak.com/ws/v1/sms/simple');
    expect(calls[0].init.method).toBe('POST');
    expect(calls[0].init.headers['Api-Key']).toBe('test-key');
    expect(calls[0].init.headers['Content-Type']).toBe('application/json');
    expect(calls[0].init.headers.Accept).toBe('application/json');
    expect(JSON.parse(calls[0].init.body)).toEqual({
      text: 'hello',
      recipients: ['09120000000', '09120000002'],
      line_number: '90008361',
      number_format: 'english',
    });
    expect(res.status).toBe('success');
    expect((res.data as any).id).toBe(7);
  });

  it('supports phonebooks, schedule, per-call line, number format and idempotency key', async () => {
    const { fn, calls } = mockFetch();
    const svc = await createService({ fetch: fn });
    await svc.sendSimple({
      text: 'hi',
      selectedPhoneBooks: [{ id: 1, offset: 0, limit: 10 }],
      lineNumber: '50002178584000',
      numberFormat: 'persian',
      schedule: '2026-03-20T10:00:00Z',
      idempotencyKey: 'a1b2c3d4-0000',
    });
    expect(JSON.parse(calls[0].init.body)).toEqual({
      text: 'hi',
      selectedPhoneBooks: [{ id: 1, offset: 0, limit: 10 }],
      line_number: '50002178584000',
      number_format: 'persian',
      schedule: '2026-03-20T10:00:00Z',
    });
    expect(calls[0].init.headers['Idempotency-Key']).toBe('a1b2c3d4-0000');
  });

  it('validates text and recipients', async () => {
    const svc = await createService({ fetch: mockFetch().fn });
    await expect(svc.sendSimple({ text: '', recipients: ['09120000000'] })).rejects.toThrow(/text/);
    await expect(svc.sendSimple({ text: 'x' })).rejects.toThrow(/recipients/);
  });

  it('requires a line number', async () => {
    const svc = await createService({ fetch: mockFetch().fn, lineNumber: undefined });
    await expect(svc.sendSimple({ text: 'x', recipients: ['09120000000'] })).rejects.toThrow(
      FarazSmsConfigurationError,
    );
  });
});

describe('FarazSmsService.sendPattern', () => {
  it('posts to /ws/v1/sms/pattern with stringified attributes', async () => {
    const { fn, calls } = mockFetch();
    const svc = await createService({ fetch: fn, numberFormat: 'persian' });
    await svc.sendPattern({ code: 'SJ3FgPrE0C', recipient: '09120000000', attributes: { var1: 1, var2: 'b' } });
    expect(calls[0].url).toBe('https://api.iranpayamak.com/ws/v1/sms/pattern');
    expect(JSON.parse(calls[0].init.body)).toEqual({
      code: 'SJ3FgPrE0C',
      recipient: '09120000000',
      attributes: { var1: '1', var2: 'b' },
      line_number: '90008361',
      number_format: 'persian',
    });
  });

  it('returns optional warnings without failing', async () => {
    const { fn } = mockFetch(200, {
      status: 'success',
      data: { id: 1 },
      message: '',
      warnings: [{ code: 'service_pattern_on_non_service_line', suggested_lines: ['3000505'] }],
    });
    const svc = await createService({ fetch: fn });
    const res = await svc.sendPattern({ code: 'c', recipient: '09120000000' });
    expect(res.warnings?.[0].code).toBe('service_pattern_on_non_service_line');
  });

  it('validates code and recipient', async () => {
    const svc = await createService({ fetch: mockFetch().fn });
    await expect(svc.sendPattern({ code: '', recipient: '09120000000' })).rejects.toThrow(/code/);
    await expect(svc.sendPattern({ code: 'c', recipient: '' })).rejects.toThrow(/recipient/);
  });
});

describe('FarazSmsService.getBalance / getLines', () => {
  it('gets balance without a body', async () => {
    const { fn, calls } = mockFetch(200, {
      status: 'success',
      message: null,
      data: { balanceAmount: 5000, balanceCount: 25, details: [{ count: 25, rate: 200, amount: 5000 }] },
    });
    const svc = await createService({ fetch: fn });
    const res = await svc.getBalance();
    expect(calls[0].url).toBe('https://api.iranpayamak.com/ws/v1/account/balance');
    expect(calls[0].init.method).toBe('GET');
    expect(calls[0].init.body).toBeUndefined();
    expect(calls[0].init.headers['Content-Type']).toBeUndefined();
    expect((res.data as any).balanceAmount).toBe(5000);
  });

  it('gets lines with query filters', async () => {
    const { fn, calls } = mockFetch(200, { status: 'success', data: [], message: '' });
    const svc = await createService({ fetch: fn });
    await svc.getLines();
    await svc.getLines({ search: '021 000', isDedicated: true });
    expect(calls[0].url).toBe('https://api.iranpayamak.com/ws/v1/lines/accessible');
    expect(calls[1].url).toBe('https://api.iranpayamak.com/ws/v1/lines/accessible?search=021+000&is_dedicated=1');
  });

  it('respects a custom baseUrl', async () => {
    const { fn, calls } = mockFetch();
    const svc = await createService({ fetch: fn, baseUrl: 'https://example.test/' });
    await svc.getBalance();
    expect(calls[0].url).toBe('https://example.test/ws/v1/account/balance');
  });
});

describe('error handling', () => {
  it('throws FarazSmsApiError on HTTP 401', async () => {
    const { fn } = mockFetch(401, { status: 'error', data: null, message: 'Unauthorized' });
    const svc = await createService({ fetch: fn });
    const err = await svc.getBalance().catch((e) => e);
    expect(err).toBeInstanceOf(FarazSmsApiError);
    expect(err.statusCode).toBe(401);
    expect(err.message).toBe('Unauthorized');
    expect(err.response).toEqual({ status: 'error', data: null, message: 'Unauthorized' });
  });

  it('throws FarazSmsApiError when status is error on HTTP 200', async () => {
    const { fn } = mockFetch(200, { status: 'error', data: null, message: 'Invalid line' });
    const svc = await createService({ fetch: fn });
    await expect(svc.sendSimple({ text: 'x', recipients: ['09120000000'] })).rejects.toThrow('Invalid line');
  });

  it('throws FarazSmsApiError with fallback message for non-JSON errors', async () => {
    const { fn } = mockFetch(502, 'Bad Gateway');
    const svc = await createService({ fetch: fn });
    await expect(svc.getBalance()).rejects.toThrow(/HTTP 502/);
  });

  it('wraps network failures in FarazSmsNetworkError', async () => {
    const fn = jest.fn(async () => {
      throw new TypeError('fetch failed');
    });
    const svc = await createService({ fetch: fn });
    await expect(svc.getBalance()).rejects.toThrow(FarazSmsNetworkError);
  });

  it('reports timeouts', async () => {
    const fn = jest.fn(async () => {
      const e: any = new Error('aborted');
      e.name = 'AbortError';
      throw e;
    });
    const svc = await createService({ fetch: fn, timeoutMs: 5 });
    await expect(svc.getBalance()).rejects.toThrow(/timed out/);
  });
});

describe('built package', () => {
  it('can be required from dist', () => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const pkg = require('../dist');
    expect(typeof pkg.FarazSmsModule.forRoot).toBe('function');
    expect(pkg.FARAZSMS_DEFAULT_BASE_URL).toBe('https://api.iranpayamak.com');
  });
});
