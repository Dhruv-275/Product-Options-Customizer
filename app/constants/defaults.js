export const DEFAULT_DESIGN_SETTINGS = {
  layout: {
    mode: "vertical", // vertical | horizontal | grid
    columns: 2,
    fieldSpacing: 16,
    sectionSpacing: 24,
    fieldWidth: "100%",
    accordion: false,
    mobileSpacing: 12,
  },
  typography: {
    fontFamily: "inherit",
    fontSize: 14,
    fontWeight: "500",
    labelSize: 14,
    descriptionSize: 12,
  },
  colors: {
    primary: "#111827",
    secondary: "#6b7280",
    background: "#ffffff",
    border: "#d1d5db",
    text: "#111827",
    error: "#dc2626",
    selected: "#2563eb",
  },
  borders: {
    radius: 8,
    width: 1,
    style: "solid",
    inputHeight: 40,
  },
  swatches: {
    shape: "circle", // circle | square | rounded
    size: 36,
  },
  buttons: {
    backgroundColor: "#111827",
    textColor: "#ffffff",
    hoverColor: "#1f2937",
    borderRadius: 8,
  },
  display: {
    requiredIndicator: "*",
    showTooltips: true,
    showDescriptions: true,
    customCss: "",
  },
};

export const DEFAULT_PERSONALIZATION_SETTINGS = {
  enabled: false,
  allowTextPersonalization: true,
  allowCustomerName: true,
  allowCustomMessage: true,
  allowEngraving: false,
  allowFontSelection: true,
  defaultFont: "Inter, Arial, sans-serif",
  defaultAlignment: "center", // left | center | right
  maxCharacters: 60,
  allowImagePersonalization: false,
  instructions: "Preview your personalization live before adding to cart.",
  showLivePreviewOverlay: true,
};

export const DEFAULT_CALCULATION_SETTINGS = {
  enabled: true,
  currencyCode: "USD",
  decimalPrecision: 2,
  roundingMode: "round", // round | ceil | floor | none
  minPriceLimit: null,
  maxPriceLimit: null,
  pricingMode: "estimate", // estimate | linked_variant
  linkedAddonVariantId: "",
  linkedAddonProductId: "",
  linkedAddonUnitPrice: 1,
  showPriceBreakdown: true,
  formula: "",
  formulaEnabled: false,
  conditionalRules: [],
};

export const DEFAULT_TRANSLATIONS = {
  defaultLanguage: "en",
  supportedLanguages: ["en"],
  labels: {
    en: {
      requiredFieldError: "This field is required.",
      addOnEstimateLabel: "Estimated customization total",
      addOnAppliedLabel: "Customization add-on (applied in cart)",
      totalEstimateLabel: "Estimated product + customization total",
      uploadButtonLabel: "Choose file",
      uploadingLabel: "Uploading...",
      removeFileLabel: "Remove",
      selectPlaceholder: "Select an option",
    },
  },
  fields: {}, // { [locale]: { [fieldKey]: { label, placeholder, description, helpText, errorMessage, options: { [optValue]: label } } } }
};

export const DEFAULT_STORE_SETTINGS = {
  general: {
    appDisplayName: "Product & Collection Customization",
    defaultLanguage: "en",
    defaultCurrencyDisplay: "symbol", // symbol | code | both
    timezone: "UTC",
  },
  storefront: {
    enabled: true,
    defaultDesign: DEFAULT_DESIGN_SETTINGS,
    lazyLoadAssets: true,
  },
  cart: {
    showCustomizationProperties: true,
    propertyPrefix: "",
    priceDisplayMode: "estimate_with_note", // estimate_with_note | linked_variant | hide_zero
    cartCompatibilityMode: "standard", // standard | ajax_drawer | form_submit
    addonProductId: "",
    addonVariantId: "",
    addonVariantTitle: "Customization Add-On",
  },
  advanced: {
    debugMode: false,
    dataRetentionDays: 365,
    cacheTtlSeconds: 60,
  },
  privacy: {
    anonymizeAnalyticsIp: true,
    retainCustomerUploadsDays: 90,
    cleanupOnUninstall: true,
  },
};
