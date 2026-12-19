const MAX_RETRIES = 3;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Executes an Admin GraphQL query/mutation with automatic throttling retry and structured error handling.
 */
export async function executeGraphql(admin, query, variables = {}) {
  let attempt = 0;
  while (attempt <= MAX_RETRIES) {
    const response = await admin.graphql(query, { variables });
    const json = await response.json();

    const errors = json?.errors || [];
    const throttled = errors.some(
      (e) =>
        e?.extensions?.code === "THROTTLED" ||
        String(e?.message || "").toLowerCase().includes("throttled"),
    );

    if (throttled && attempt < MAX_RETRIES) {
      attempt++;
      await sleep(500 * attempt);
      continue;
    }

    if (errors.length > 0) {
      const firstMsg = errors.map((e) => e.message).join("; ");
      const err = new Error(`Shopify GraphQL error: ${firstMsg}`);
      err.graphqlErrors = errors;
      throw err;
    }

    return json.data;
  }
  throw new Error("Shopify GraphQL request exceeded retry limit due to throttling.");
}

export async function fetchStoreSummary(admin) {
  try {
    const data = await executeGraphql(
      admin,
      `#graphql
      query StoreSummary {
        shop {
          name
          myshopifyDomain
          primaryDomain {
            url
            host
          }
          email
          shopOwnerName
          currencyCode
          ianaTimezone
          checkoutApiSupported
        }
      }`,
    );
    return data?.shop || null;
  } catch (err) {
    console.error("fetchStoreSummary failed:", err.message);
    return null;
  }
}

export async function fetchProducts(admin, { query = "", first = 20, after = null } = {}) {
  const data = await executeGraphql(
    admin,
    `#graphql
    query ListProducts($first: Int!, $after: String, $query: String) {
      products(first: $first, after: $after, query: $query, sortKey: UPDATED_AT, reverse: true) {
        pageInfo {
          hasNextPage
          endCursor
        }
        edges {
          node {
            id
            title
            handle
            status
            featuredImage {
              url
              altText
            }
            priceRangeV2 {
              minVariantPrice {
                amount
                currencyCode
              }
            }
            variants(first: 10) {
              edges {
                node {
                  id
                  title
                  price
                  sku
                }
              }
            }
            collections(first: 10) {
              edges {
                node {
                  id
                  title
                }
              }
            }
          }
        }
      }
    }`,
    { first, after, query: query || null },
  );

  const conn = data?.products;
  return {
    pageInfo: conn?.pageInfo || { hasNextPage: false, endCursor: null },
    items: (conn?.edges || []).map(({ node }) => ({
      id: node.id,
      title: node.title,
      handle: node.handle,
      status: node.status,
      imageUrl: node.featuredImage?.url || "",
      price: Number(node.priceRangeV2?.minVariantPrice?.amount || 0),
      currencyCode: node.priceRangeV2?.minVariantPrice?.currencyCode || "USD",
      variants: (node.variants?.edges || []).map((v) => ({
        id: v.node.id,
        title: v.node.title,
        price: Number(v.node.price || 0),
        sku: v.node.sku || "",
      })),
      collections: (node.collections?.edges || []).map((c) => ({
        id: c.node.id,
        title: c.node.title,
      })),
    })),
  };
}

export async function fetchCollections(admin, { query = "", first = 20, after = null } = {}) {
  const data = await executeGraphql(
    admin,
    `#graphql
    query ListCollections($first: Int!, $after: String, $query: String) {
      collections(first: $first, after: $after, query: $query, sortKey: UPDATED_AT, reverse: true) {
        pageInfo {
          hasNextPage
          endCursor
        }
        edges {
          node {
            id
            title
            handle
            image {
              url
              altText
            }
            productsCount {
              count
            }
          }
        }
      }
    }`,
    { first, after, query: query || null },
  );

  const conn = data?.collections;
  return {
    pageInfo: conn?.pageInfo || { hasNextPage: false, endCursor: null },
    items: (conn?.edges || []).map(({ node }) => ({
      id: node.id,
      title: node.title,
      handle: node.handle,
      imageUrl: node.image?.url || "",
      productsCount: node.productsCount?.count || 0,
    })),
  };
}

export async function fetchThemesStatus(admin) {
  try {
    const data = await executeGraphql(
      admin,
      `#graphql
      query ListThemes {
        themes(first: 10) {
          edges {
            node {
              id
              name
              role
            }
          }
        }
      }`,
    );
    const themes = (data?.themes?.edges || []).map((e) => e.node);
    const mainTheme = themes.find((t) => t.role === "MAIN") || themes[0] || null;
    return { scopeAvailable: true, mainTheme, themes };
  } catch (err) {
    // Gracefully degrade if read_themes scope has not been granted
    return {
      scopeAvailable: false,
      mainTheme: null,
      themes: [],
      note: err.message,
    };
  }
}

/**
 * Creates a real Shopify add-on product with a $1.00 (or custom unit) variant
 * so customization surcharges can be charged accurately in Cart & Checkout.
 */
export async function createLinkedAddonProduct(admin, { title = "Product Customization Add-On", unitPrice = "1.00" } = {}) {
  const createData = await executeGraphql(
    admin,
    `#graphql
    mutation CreateAddonProduct($product: ProductCreateInput!) {
      productCreate(product: $product) {
        product {
          id
          title
          handle
          status
          variants(first: 1) {
            edges {
              node {
                id
                price
                title
              }
            }
          }
        }
        userErrors {
          field
          message
        }
      }
    }`,
    {
      product: {
        title,
        productType: "Customization Add-On",
        vendor: "Product Customization App",
        status: "ACTIVE",
        tags: ["customizer-addon", "hidden-from-catalog"],
      },
    },
  );

  const userErrors = createData?.productCreate?.userErrors || [];
  if (userErrors.length > 0) {
    throw new Error(userErrors.map((e) => e.message).join("; "));
  }

  const product = createData?.productCreate?.product;
  const variantId = product?.variants?.edges?.[0]?.node?.id;
  if (!product?.id || !variantId) {
    throw new Error("Created add-on product did not return a variant ID.");
  }

  const updateData = await executeGraphql(
    admin,
    `#graphql
    mutation UpdateAddonVariant($productId: ID!, $variants: [ProductVariantsBulkInput!]!) {
      productVariantsBulkUpdate(productId: $productId, variants: $variants) {
        productVariants {
          id
          price
        }
        userErrors {
          field
          message
        }
      }
    }`,
    {
      productId: product.id,
      variants: [
        {
          id: variantId,
          price: String(Number(unitPrice || 1).toFixed(2)),
          inventoryPolicy: "CONTINUE",
          taxable: true,
        },
      ],
    },
  );

  const variantErrors = updateData?.productVariantsBulkUpdate?.userErrors || [];
  if (variantErrors.length > 0) {
    throw new Error(variantErrors.map((e) => e.message).join("; "));
  }

  return {
    productId: product.id,
    variantId,
    title: product.title,
    unitPrice: String(Number(unitPrice || 1).toFixed(2)),
  };
}

/**
 * Syncs published option-set summaries and storefront settings to a Shop-level $app metafield
 * so the Theme App Extension can render immediately in Liquid without external latency.
 */
export async function syncPublishedPayloadToShopMetafield(admin, payload) {
  try {
    const shopData = await executeGraphql(
      admin,
      `#graphql
      query ShopId {
        shop {
          id
        }
      }`,
    );
    const shopId = shopData?.shop?.id;
    if (!shopId) return { synced: false, reason: "Missing shop ID" };

    const serialized = JSON.stringify(payload);
    // Keep within metafield 2MB limit comfortably; trim heavy fields if oversized
    const safeValue = serialized.length > 1800000
      ? JSON.stringify({ ...payload, truncated: true, optionSets: (payload.optionSets || []).slice(0, 25) })
      : serialized;

    const res = await executeGraphql(
      admin,
      `#graphql
      mutation SetCustomizerMetafield($metafields: [MetafieldsSetInput!]!) {
        metafieldsSet(metafields: $metafields) {
          metafields {
            id
            namespace
            key
            updatedAt
          }
          userErrors {
            field
            message
          }
        }
      }`,
      {
        metafields: [
          {
            ownerId: shopId,
            namespace: "$app",
            key: "customizer_config",
            type: "json",
            value: safeValue,
          },
        ],
      },
    );

    const userErrors = res?.metafieldsSet?.userErrors || [];
    if (userErrors.length > 0) {
      return { synced: false, reason: userErrors.map((e) => e.message).join("; ") };
    }
    return { synced: true, updatedAt: new Date().toISOString() };
  } catch (err) {
    console.warn("syncPublishedPayloadToShopMetafield warning:", err.message);
    return { synced: false, reason: err.message };
  }
}
