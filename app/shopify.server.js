import "@shopify/shopify-app-react-router/adapters/node";
import {
  ApiVersion,
  AppDistribution,
  shopifyApp,
  DeliveryMethod,
} from "@shopify/shopify-app-react-router/server";
import connectDatabase from "./db.server";
import { MongoDBSessionStorage } from "@shopify/shopify-app-session-storage-mongodb";
import merchantInfoModel from "./model/merchantInfoModel";
import sessionModel from "./model/sessionModel";
import { getEnvConfig } from "./config.server";

const envConfig = getEnvConfig();
if (!envConfig.mongoUri) {
  throw new Error("Missing required environment variable: MONGO_URI");
}
connectDatabase(envConfig.mongoUri);

const shopify = shopifyApp({
  apiKey: envConfig.shopifyApiKey,
  apiSecretKey: envConfig.shopifyApiSecret,
  apiVersion: ApiVersion.July26,
  scopes: envConfig.shopifyScopes,
  appUrl: envConfig.shopifyAppUrl,
  authPathPrefix: envConfig.authPathPrefix,
  sessionStorage: new MongoDBSessionStorage(
    envConfig.mongoUri,
    envConfig.mongoDbName,
    { allowInsecureConnection: envConfig.mongoAllowInsecureConnection },
  ),
  distribution: AppDistribution.AppStore,
  future: {
    expiringOfflineAccessTokens: true,
  },
  hooks: {
    afterAuth: async ({ session, admin }) => {
      try {
        shopify.registerWebhooks({ session });
        console.log("Session afterAuth:", session);
        const { shop } = session;

        const shopDetailsResponse = await admin.graphql(`
        query {
          shop {
            myshopifyDomain
            email
            currencyCode
            shopOwnerName
            ianaTimezone
            checkoutApiSupported
          }
        }
      `);

        const shopDetails = await shopDetailsResponse.json();
        const storeInfo = {
          shop,
          email: shopDetails.data.shop.email,
          shopOwnerName: shopDetails.data.shop.shopOwnerName,
          ianaTimezone: shopDetails.data.shop.ianaTimezone,
          checkout_api_supported: shopDetails.data.shop.checkoutApiSupported,
          currencyCode: shopDetails.data.shop.currencyCode,
        };

        const sessionCredentials = await sessionModel.findOneAndUpdate(
          { shop },
          {
            shop: session.shop,
            accessToken: session.accessToken,
            refreshToken: session.refreshToken,
            expires: session.expires,
            refreshTokenExpires: session.refreshTokenExpires,
            scope: session.scope,
          },
          { upsert: true, new: true },
        );
        console.log("Session updated:", sessionCredentials);

        const merchantData = await merchantInfoModel.findOneAndUpdate(
          { shop },
          storeInfo,
          { upsert: true, new: true },
        );
        console.log("Merchant data updated:", merchantData);

        console.log("✅ Installed Successfully!!");
      } catch (error) {
        console.log("Error in Installing", error);
        throw error;
      }
    },
  },
  webhooks: {
    APP_UNINSTALLED: {
      callbackUrl: "/webhooks",
      deliveryMethod: DeliveryMethod.Http,
    },
    CUSTOMER_PAYMENT_METHODS_UPDATE: {
      callbackUrl: "/webhooks",
      deliveryMethod: DeliveryMethod.Http,
    },
    CUSTOMERS_UPDATE: {
      callbackUrl: "/webhooks",
      deliveryMethod: DeliveryMethod.Http,
    },
    PRODUCTS_DELETE: {
      callbackUrl: "/webhooks",
      deliveryMethod: DeliveryMethod.Http,
    },
    PRODUCTS_UPDATE: {
      callbackUrl: "/webhooks",
      deliveryMethod: DeliveryMethod.Http,
    },
    COLLECTIONS_DELETE: {
      callbackUrl: "/webhooks",
      deliveryMethod: DeliveryMethod.Http,
    },
    COLLECTIONS_UPDATE: {
      callbackUrl: "/webhooks",
      deliveryMethod: DeliveryMethod.Http,
    },
  },
  ...(envConfig.shopCustomDomain
    ? { customShopDomains: [envConfig.shopCustomDomain] }
    : {}),
});

export default shopify;
export const apiVersion = ApiVersion.July26;
export const addDocumentResponseHeaders = shopify.addDocumentResponseHeaders;
export const authenticate = shopify.authenticate;
export const unauthenticated = shopify.unauthenticated;
export const login = shopify.login;
export const registerWebhooks = shopify.registerWebhooks;
export const sessionStorage = shopify.sessionStorage;
