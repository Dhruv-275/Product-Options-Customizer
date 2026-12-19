import "@testing-library/jest-dom/vitest";
import { vi } from "vitest";

// Mock App Bridge hook cleanly for component tests
vi.mock("@shopify/app-bridge-react", () => ({
  useAppBridge: () => ({
    toast: { show: vi.fn() },
    resourcePicker: vi.fn().mockResolvedValue([]),
  }),
}));
