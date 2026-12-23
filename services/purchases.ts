import { Platform } from 'react-native';

export const LOG_LEVEL = {
  DEBUG: 'DEBUG',
  INFO: 'INFO',
  WARN: 'WARN',
  ERROR: 'ERROR',
  VERBOSE: 'VERBOSE',
} as const;

export interface CustomerInfo {
  entitlements: {
    active: Record<string, unknown>;
    all: Record<string, unknown>;
  };
}

export interface PurchasesPackage {
  identifier: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

export interface PurchasesOfferings {
  current: {
    identifier: string;
    monthly: PurchasesPackage | null;
    availablePackages: PurchasesPackage[];
  } | null;
}

const webStub = {
  setLogLevel: (_level: unknown) => {
    __DEV__ && console.log('[purchases-web] setLogLevel (no-op on web)');
  },
  configure: ({ apiKey }: { apiKey: string }) => {
    __DEV__ && console.log('[purchases-web] configure (no-op on web), key provided:', !!apiKey);
  },
  getCustomerInfo: async (): Promise<CustomerInfo> => {
    __DEV__ && console.log('[purchases-web] getCustomerInfo — returning empty entitlements');
    return { entitlements: { active: {}, all: {} } };
  },
  getOfferings: async (): Promise<PurchasesOfferings> => {
    __DEV__ && console.log('[purchases-web] getOfferings — returning null');
    return { current: null };
  },
  /** Apple's answer on whether this person can still get the free trial (RevenueCat status number). */
  getTrialEligibility: async (_productId: string): Promise<number | undefined> => undefined,
  purchasePackage: async (_pkg: PurchasesPackage): Promise<{ customerInfo: CustomerInfo }> => {
    __DEV__ && console.warn('[purchases-web] purchasePackage — not available on web');
    throw new Error('In-app purchases are not available in the web preview.');
  },
  restorePurchases: async (): Promise<CustomerInfo> => {
    __DEV__ && console.warn('[purchases-web] restorePurchases — not available on web');
    return { entitlements: { active: {}, all: {} } };
  },
};

let RCPurchases: typeof webStub = webStub;

if (Platform.OS !== 'web') {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const RC = require('react-native-purchases').default;

    RCPurchases = {
      setLogLevel: (level: unknown) => {
        try {
          // eslint-disable-next-line @typescript-eslint/no-var-requires
          const { LOG_LEVEL: RCLogLevel } = require('react-native-purchases');
          const map: Record<string, unknown> = {
            DEBUG: RCLogLevel.DEBUG,
            INFO: RCLogLevel.INFO,
            WARN: RCLogLevel.WARN,
            ERROR: RCLogLevel.ERROR,
            VERBOSE: RCLogLevel.VERBOSE,
          };
          RC.setLogLevel(map[String(level)] ?? RCLogLevel.ERROR);
          __DEV__ && console.log('[purchases-rc] setLogLevel:', level);
        } catch (e) {
          __DEV__ && console.warn('[purchases-rc] setLogLevel failed:', e);
        }
      },

      configure: ({ apiKey }: { apiKey: string }) => {
        __DEV__ && console.log('[purchases-rc] configure, key provided:', !!apiKey);
        RC.configure({ apiKey });
      },

      getCustomerInfo: async (): Promise<CustomerInfo> => {
        __DEV__ && console.log('[purchases-rc] getCustomerInfo');
        const info = await RC.getCustomerInfo();
        __DEV__ && console.log('[purchases-rc] active entitlements:', Object.keys(info.entitlements.active));
        return info as CustomerInfo;
      },

      getOfferings: async (): Promise<PurchasesOfferings> => {
        __DEV__ && console.log('[purchases-rc] getOfferings');
        const offerings = await RC.getOfferings();
        __DEV__ && console.log('[purchases-rc] current offering:', offerings?.current?.identifier ?? 'none');
        return offerings as PurchasesOfferings;
      },

      getTrialEligibility: async (productId: string): Promise<number | undefined> => {
        const answer = await RC.checkTrialOrIntroductoryPriceEligibility([productId]);
        __DEV__ && console.log('[purchases-rc] trial eligibility:', answer?.[productId]?.status);
        return answer?.[productId]?.status;
      },

      purchasePackage: async (pkg: PurchasesPackage): Promise<{ customerInfo: CustomerInfo }> => {
        __DEV__ && console.log('[purchases-rc] purchasePackage:', pkg.identifier);
        const result = await RC.purchasePackage(pkg);
        __DEV__ && console.log('[purchases-rc] purchase success, active entitlements:', Object.keys(result.customerInfo.entitlements.active));
        return result as { customerInfo: CustomerInfo };
      },

      restorePurchases: async (): Promise<CustomerInfo> => {
        __DEV__ && console.log('[purchases-rc] restorePurchases');
        const info = await RC.restorePurchases();
        __DEV__ && console.log('[purchases-rc] restore done, active entitlements:', Object.keys(info.entitlements.active));
        return info as CustomerInfo;
      },
    };

    __DEV__ && console.log('[purchases-rc] react-native-purchases loaded successfully');
  } catch (e) {
    console.error('[purchases-rc] Failed to load react-native-purchases, falling back to stub:', e);
  }
}

export default RCPurchases;
