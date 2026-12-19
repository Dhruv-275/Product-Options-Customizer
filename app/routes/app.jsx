import { Outlet, useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { AppProvider } from "@shopify/shopify-app-react-router/react";
import { authenticate } from "../shopify.server";
import { getEnvConfig } from "../config.server";
import adminStylesHref from "../styles/admin.css?url";

export const links = () => [{ rel: "stylesheet", href: adminStylesHref }];

export const loader = async ({ request }) => {
  await authenticate.admin(request);

  return { apiKey: getEnvConfig().shopifyApiKey };
};

export default function App() {
  const { apiKey } = useLoaderData();

  return (
    <AppProvider apiKey={apiKey}>
      <s-app-nav>
        <s-link href="/app" rel="home">Home</s-link>
        <s-link href="/app/option-sets">Option Sets</s-link>
        <s-link href="/app/settings">Settings</s-link>
        <s-link href="/app/analytics">Analytics</s-link>
        <s-link href="/app/contact">Contact Us</s-link>
      </s-app-nav>
      <Outlet />
    </AppProvider>
  );
}

// Shopify needs React Router to catch some thrown responses, so that their headers are included in the response.
export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers = (headersArgs) => {
  return boundary.headers(headersArgs);
};
