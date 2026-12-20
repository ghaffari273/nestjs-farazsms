# nestjs-farazsms

Official **NestJS** module for the [Faraz SMS](https://farazsms.com) web service.

- Simple SMS, pattern (OTP) SMS, account balance and sender lines
- `FarazSmsModule.forRoot()` / `FarazSmsModule.forRootAsync()` + injectable `FarazSmsService`
- TypeScript types, typed errors, request timeout, optional `Idempotency-Key`
- No HTTP dependency — uses the built-in `fetch` (Node.js 18+)

The module talks to the official Faraz SMS REST API at `https://api.iranpayamak.com`
using the `Api-Key: <YOUR_API_KEY>` header and JSON bodies.

## Installation

```bash
npm install nestjs-farazsms
```

Peer dependencies: `@nestjs/common` and `@nestjs/core` ^10 or ^11.

## Get an API key

Sign in to your Faraz SMS panel and create a key under **«خدمات و وب‌سرویس» → «لیست کلیدهای دسترسی»**.
Keep the key on the server only (e.g. in an environment variable).

## Quickstart

```ts
import { Module } from '@nestjs/common';
import { FarazSmsModule } from 'nestjs-farazsms';

@Module({
  imports: [
    FarazSmsModule.forRoot({
      apiKey: process.env.FARAZSMS_API_KEY!,
      lineNumber: '90008361', // default sender line (optional per call)
      isGlobal: true,
    }),
  ],
})
export class AppModule {}
```

```ts
import { Injectable } from '@nestjs/common';
import { FarazSmsService } from 'nestjs-farazsms';

@Injectable()
export class OtpService {
  constructor(private readonly sms: FarazSmsService) {}

  async sendOtp(mobile: string, code: string) {
    // Pattern sending is the fastest and most reliable method.
    return this.sms.sendPattern({
      code: 'YOUR_PATTERN_CODE',
      recipient: mobile, // 09120000000
      attributes: { code },
    });
  }

  async notify(mobiles: string[]) {
    return this.sms.sendSimple({ text: 'سفارش شما ثبت شد', recipients: mobiles });
  }
}
```

## Async configuration (with `@nestjs/config`)

```ts
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { FarazSmsModule } from 'nestjs-farazsms';

@Module({
  imports: [
    ConfigModule.forRoot(),
    FarazSmsModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        apiKey: config.getOrThrow<string>('FARAZSMS_API_KEY'),
        lineNumber: config.get<string>('FARAZSMS_LINE_NUMBER'),
      }),
    }),
  ],
})
export class AppModule {}
```

`useClass` and `useExisting` are also supported via a class implementing `FarazSmsOptionsFactory`:

```ts
@Injectable()
export class FarazSmsConfig implements FarazSmsOptionsFactory {
  createFarazSmsOptions(): FarazSmsModuleOptions {
    return { apiKey: process.env.FARAZSMS_API_KEY! };
  }
}

FarazSmsModule.forRootAsync({ useClass: FarazSmsConfig });
```

## Module options

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `apiKey` | `string` | — | **Required.** API key sent as the `Api-Key` header. |
| `lineNumber` | `string` | — | Default sender line when a call omits `lineNumber`. |
| `numberFormat` | `'english' \| 'persian'` | `'english'` | Default digit format. |
| `baseUrl` | `string` | `https://api.iranpayamak.com` | Override the API base URL. |
| `timeoutMs` | `number` | `30000` | Request timeout in milliseconds. |
| `isGlobal` | `boolean` | `false` | Register the module globally. |
| `fetch` | `FetchLike` | global `fetch` | Custom fetch implementation. |

## API

### `sendSimple(options)` — `POST /ws/v1/sms/simple`

Provide exactly one of `recipients` or `selectedPhoneBooks`.

```ts
await sms.sendSimple({
  text: 'متن پیام شما',
  recipients: ['09120000000', '09120000002'],
  lineNumber: '90008361',
  numberFormat: 'english',
  schedule: null,
});

await sms.sendSimple({
  text: 'متن پیام شما',
  selectedPhoneBooks: [{ id: 123 }, { id: 456, offset: 0, limit: 1000 }],
});
```

### `sendPattern(options)` — `POST /ws/v1/sms/pattern`

```ts
const res = await sms.sendPattern({
  code: 'SJ3FgPrE0C',
  recipient: '09120000000',
  attributes: { var1: '1', var2: '2' },
  lineNumber: '50002178584000',
  numberFormat: 'english',
  idempotencyKey: crypto.randomUUID(), // optional retry safety
});

if (res.warnings?.length) {
  // e.g. a service/OTP pattern was sent from a non-service line
  console.warn(res.warnings);
}
```

For OTP / service patterns use a service line so the message reaches recipients who blocked advertising SMS.

### `getBalance()` — `GET /ws/v1/account/balance`

```ts
const { data } = await sms.getBalance();
// data: { balanceAmount, balanceCount, details: [{ count, rate, amount }] }  (amounts in Toman)
```

### `getLines(options?)` — `GET /ws/v1/lines/accessible`

```ts
await sms.getLines();
await sms.getLines({ search: '9000', isDedicated: true });
```

### `request(method, path, body?, idempotencyKey?)`

Low-level helper for any other Faraz SMS endpoint.

## Responses

All responses use the envelope `{ status: 'success' | 'error', data, message }`. Send calls return
`data` with the send request (`{ id, type, status, metadata, schedule }`).

## Errors

| Error | When |
| --- | --- |
| `FarazSmsConfigurationError` | Missing `apiKey`, missing line number, or invalid call input. |
| `FarazSmsApiError` | Non-2xx HTTP response or `status: "error"` (e.g. `401 Unauthorized`). Has `statusCode` and `response`. |
| `FarazSmsNetworkError` | Network failure or timeout. |

```ts
import { FarazSmsApiError } from 'nestjs-farazsms';

try {
  await sms.getBalance();
} catch (err) {
  if (err instanceof FarazSmsApiError) {
    console.error(err.statusCode, err.message);
  }
}
```

## Development

```bash
npm install
npm run build
npm test
```

## Links

- Website: <https://farazsms.com>
- Documentation: <https://docs.farazsms.com>
- Web service reference: <https://panel.iranpayamak.com/web-service/docs>

## License

MIT © Faraz SMS
