export const FARAZSMS_MODULE_OPTIONS = 'FARAZSMS_MODULE_OPTIONS';
export const FARAZSMS_DEFAULT_BASE_URL = 'https://api.iranpayamak.com';
export const FARAZSMS_DEFAULT_TIMEOUT_MS = 30000;

export const FARAZSMS_ENDPOINTS = {
  simple: '/ws/v1/sms/simple',
  pattern: '/ws/v1/sms/pattern',
  balance: '/ws/v1/account/balance',
  lines: '/ws/v1/lines/accessible',
} as const;
