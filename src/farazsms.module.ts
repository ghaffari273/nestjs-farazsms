import { DynamicModule, Module, Provider } from '@nestjs/common';
import { FARAZSMS_MODULE_OPTIONS } from './constants';
import { FarazSmsService } from './farazsms.service';
import type {
  FarazSmsModuleAsyncOptions,
  FarazSmsModuleOptions,
  FarazSmsOptionsFactory,
} from './interfaces';

/**
 * NestJS dynamic module for the official Faraz SMS web service.
 *
 * @example
 * ```ts
 * FarazSmsModule.forRoot({ apiKey: process.env.FARAZSMS_API_KEY!, lineNumber: '90008361' })
 * ```
 */
@Module({})
export class FarazSmsModule {
  /** Configure the module synchronously. */
  static forRoot(options: FarazSmsModuleOptions): DynamicModule {
    return {
      module: FarazSmsModule,
      global: options?.isGlobal ?? false,
      providers: [
        { provide: FARAZSMS_MODULE_OPTIONS, useValue: options },
        FarazSmsService,
      ],
      exports: [FarazSmsService],
    };
  }

  /** Configure the module asynchronously (e.g. from `@nestjs/config`). */
  static forRootAsync(options: FarazSmsModuleAsyncOptions): DynamicModule {
    return {
      module: FarazSmsModule,
      global: options?.isGlobal ?? false,
      imports: options.imports ?? [],
      providers: [...this.createAsyncProviders(options), FarazSmsService],
      exports: [FarazSmsService],
    };
  }

  private static createAsyncProviders(options: FarazSmsModuleAsyncOptions): Provider[] {
    if (options.useFactory) {
      return [
        {
          provide: FARAZSMS_MODULE_OPTIONS,
          useFactory: options.useFactory,
          inject: options.inject ?? [],
        },
      ];
    }
    const useClass = options.useClass ?? options.useExisting;
    if (!useClass) {
      throw new Error(
        'FarazSmsModule.forRootAsync requires one of "useFactory", "useClass" or "useExisting".',
      );
    }
    const providers: Provider[] = [
      {
        provide: FARAZSMS_MODULE_OPTIONS,
        useFactory: async (factory: FarazSmsOptionsFactory) => factory.createFarazSmsOptions(),
        inject: [useClass],
      },
    ];
    if (options.useClass) {
      providers.push({ provide: options.useClass, useClass: options.useClass });
    }
    return providers;
  }
}
