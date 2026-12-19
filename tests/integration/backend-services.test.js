import { beforeEach, describe, expect, it, vi } from "vitest";
import fs from "fs/promises";
import path from "path";

// In-memory store backing Mongoose models for deterministic integration tests without requiring a live Mongo daemon
const memDb = {
  optionSets: [],
  templates: [],
  settings: [],
  analytics: [],
  tickets: [],
  uploads: [],
};

let idSeq = 1;
const nextId = () => String(idSeq++).padStart(24, "0");

function matchesFilter(doc, filter = {}) {
  for (const [k, v] of Object.entries(filter)) {
    if (k === "$or") {
      if (!v.some((sub) => matchesFilter(doc, sub))) return false;
      continue;
    }
    if (k === "$and") {
      if (!v.every((sub) => matchesFilter(doc, sub))) return false;
      continue;
    }
    if (v && typeof v === "object" && !Array.isArray(v) && !(v instanceof RegExp)) {
      if ("$ne" in v && doc[k] === v.$ne) return false;
      if ("$in" in v && !v.$in.includes(String(doc[k]))) return false;
      if ("$gte" in v && new Date(doc[k]) < new Date(v.$gte)) return false;
      if ("$lte" in v && new Date(doc[k]) > new Date(v.$lte)) return false;
      continue;
    }
    if (v instanceof RegExp) {
      if (!v.test(String(doc[k] || ""))) return false;
      continue;
    }
    if (String(doc[k]) !== String(v)) return false;
  }
  return true;
}

function wrapDoc(collection, raw) {
  const doc = {
    ...raw,
    toObject() {
      return JSON.parse(JSON.stringify(this));
    },
    async save() {
      const idx = collection.findIndex((d) => String(d._id) === String(this._id));
      this.updatedAt = new Date();
      if (idx >= 0) collection[idx] = { ...this };
      return this;
    },
  };
  return doc;
}

vi.mock("../../app/model/optionSetModel.js", () => ({
  default: {
    find(filter) {
      const list = memDb.optionSets.filter((d) => matchesFilter(d, filter));
      const chain = {
        sort() { return chain; },
        skip(n) { chain._skip = n; return chain; },
        limit(n) { chain._limit = n; return chain; },
        select() { return chain; },
        async lean() {
          const s = chain._skip || 0;
          const l = chain._limit || list.length;
          return list.slice(s, s + l).map((d) => JSON.parse(JSON.stringify(d)));
        },
      };
      return chain;
    },
    async countDocuments(filter) {
      return memDb.optionSets.filter((d) => matchesFilter(d, filter)).length;
    },
    async aggregate() {
      return [];
    },
    findOne(filter) {
      const found = memDb.optionSets.find((d) => matchesFilter(d, filter));
      const doc = found ? wrapDoc(memDb.optionSets, found) : null;
      return {
        lean: async () => (doc ? doc.toObject() : null),
        then: (resolve) => resolve(doc),
      };
    },
    async create(data) {
      const doc = {
        _id: nextId(),
        createdAt: new Date(),
        updatedAt: new Date(),
        versionHistory: [],
        publishedSnapshot: null,
        ...JSON.parse(JSON.stringify(data)),
      };
      memDb.optionSets.push(doc);
      return wrapDoc(memDb.optionSets, doc);
    },
    async findOneAndUpdate(filter, update) {
      const found = memDb.optionSets.find((d) => matchesFilter(d, filter));
      if (!found) return null;
      Object.assign(found, update.$set || {});
      found.updatedAt = new Date();
      return wrapDoc(memDb.optionSets, found);
    },
    async findOneAndDelete(filter) {
      const idx = memDb.optionSets.findIndex((d) => matchesFilter(d, filter));
      if (idx < 0) return null;
      const [removed] = memDb.optionSets.splice(idx, 1);
      return removed;
    },
    async deleteMany(filter) {
      const before = memDb.optionSets.length;
      memDb.optionSets = memDb.optionSets.filter((d) => !matchesFilter(d, filter));
      return { deletedCount: before - memDb.optionSets.length };
    },
    async updateMany(filter, update) {
      let modifiedCount = 0;
      for (const d of memDb.optionSets) {
        if (matchesFilter(d, filter)) {
          Object.assign(d, update.$set || {});
          modifiedCount++;
        }
      }
      return { modifiedCount };
    },
  },
}));

vi.mock("../../app/model/optionTemplateModel.js", () => ({
  default: {
    async bulkWrite(ops) {
      for (const op of ops) {
        const tpl = {
          ...(op.updateOne.update.$setOnInsert || {}),
          ...(op.updateOne.update.$set || {}),
        };
        if (!memDb.templates.some((t) => t.slug === tpl.slug)) {
          memDb.templates.push(JSON.parse(JSON.stringify(tpl)));
        }
      }
    },
    find(filter = {}) {
      const list = memDb.templates.filter((d) => matchesFilter(d, filter));
      return {
        sort() { return this; },
        lean: async () => JSON.parse(JSON.stringify(list)),
      };
    },
    findOne(filter = {}) {
      const found = memDb.templates.find((d) => matchesFilter(d, filter));
      return { lean: async () => (found ? JSON.parse(JSON.stringify(found)) : null) };
    },
  },
}));

vi.mock("../../app/model/storeSettingsModel.js", () => ({
  default: {
    findOne(filter) {
      const found = memDb.settings.find((d) => matchesFilter(d, filter));
      const doc = found ? wrapDoc(memDb.settings, found) : null;
      return {
        lean: async () => (doc ? doc.toObject() : null),
        then: (resolve) => resolve(doc),
      };
    },
    findOneAndUpdate(filter, update) {
      let found = memDb.settings.find((d) => matchesFilter(d, filter));
      if (!found) {
        found = { _id: nextId(), shop: filter.shop, ...(update.$set || {}) };
        memDb.settings.push(found);
      } else {
        Object.assign(found, update.$set || {});
      }
      return { lean: async () => JSON.parse(JSON.stringify(found)) };
    },
  },
}));

vi.mock("../../app/model/merchantInfoModel.js", () => ({
  default: {
    findOne() {
      return { lean: async () => ({ shop: "shop-a.myshopify.com", currencyCode: "USD" }) };
    },
  },
}));

vi.mock("../../app/model/analyticsEventModel.js", () => ({
  default: {
    findOne(filter) {
      const found = memDb.analytics.find((d) => matchesFilter(d, filter));
      return { lean: async () => found || null };
    },
    async create(data) {
      const row = { _id: nextId(), ...data };
      memDb.analytics.push(row);
      return row;
    },
    async aggregate() {
      return [];
    },
  },
}));

const sendMailMock = vi.fn().mockResolvedValue({ messageId: "msg-1" });
vi.mock("nodemailer", () => ({
  default: {
    createTransport: vi.fn(() => ({
      sendMail: sendMailMock,
    })),
  },
}));

vi.mock("../../app/model/uploadModel.js", () => ({
  default: {
    findOne(filter) {
      const found = memDb.uploads.find((d) => matchesFilter(d, filter));
      const doc = found ? wrapDoc(memDb.uploads, found) : null;
      return {
        lean: async () => (doc ? doc.toObject() : null),
        then: (resolve) => resolve(doc),
      };
    },
    async create(data) {
      const doc = { _id: nextId(), ...data };
      memDb.uploads.push(doc);
      return wrapDoc(memDb.uploads, doc);
    },
  },
}));

import {
  createOptionSetFromTemplate,
  deleteOptionSet,
  duplicateOptionSet,
  getOptionSetById,
  publishOptionSet,
  resolvePublishedForStorefront,
  rollbackOptionSet,
  updateOptionSet,
} from "../../app/services/optionSetService.server.js";
import { getTemplateBySlug } from "../../app/services/templateService.server.js";
import { getStoreSettings, updateStoreSettings } from "../../app/services/settingsService.server.js";
import { recordAnalyticsEvent } from "../../app/services/analyticsService.server.js";
import { __resetSupportRateLimitForTests, sendSupportEmail } from "../../app/services/supportService.server.js";
import { getAuthorizedUploadStream, saveUploadedFile } from "../../app/services/uploadService.server.js";

describe("Backend Services Integration", () => {
  beforeEach(() => {
    process.env.SHOPIFY_API_SECRET = "test-secret-key";
    memDb.optionSets = [];
    memDb.settings = [];
    memDb.analytics = [];
    memDb.uploads = [];
    sendMailMock.mockClear();
    __resetSupportRateLimitForTests();
  });

  it("creates editable copy from template without mutating the original template, isolates draft vs published, and supports rollback", async () => {
    const shop = "shop-a.myshopify.com";
    const created = await createOptionSetFromTemplate(shop, "custom-t-shirt");
    expect(created.status).toBe("draft");
    expect(created.fields.length).toBeGreaterThan(0);

    // Assign product & publish v1
    await updateOptionSet(shop, created.id, {
      productAssignments: [{ id: "gid://shopify/Product/555", title: "Basic Tee" }],
    });
    const pub1 = await publishOptionSet(shop, created.id, null);
    expect(pub1.optionSet.status).toBe("active");
    expect(pub1.optionSet.publishedVersion).toBe(1);

    // Edit draft without publishing — live storefront must still see v1!
    await updateOptionSet(shop, created.id, { name: "Draft Renamed Tee" });
    const live = await resolvePublishedForStorefront(shop, "555", []);
    expect(live.optionSets[0].name).toBe("Custom T-shirt");

    // Publish v2, then rollback to v1
    await publishOptionSet(shop, created.id, null);
    const rolled = await rollbackOptionSet(shop, created.id, 1, null);
    expect(rolled.name).toBe("Custom T-shirt");

    // Original template remains unchanged
    const originalTpl = await getTemplateBySlug("custom-t-shirt");
    expect(originalTpl.name).toBe("Custom T-shirt");
  });

  it("enforces strict store isolation across option sets", async () => {
    const shopA = "shop-a.myshopify.com";
    const shopB = "shop-b.myshopify.com";
    const osA = await createOptionSetFromTemplate(shopA, "personalized-mug");

    expect(await getOptionSetById(shopB, osA.id)).toBeNull();
    await expect(updateOptionSet(shopB, osA.id, { name: "Hijacked" })).rejects.toThrow();
    await expect(deleteOptionSet(shopB, osA.id)).rejects.toThrow();
    await expect(duplicateOptionSet(shopB, osA.id)).rejects.toThrow();
  });

  it("persists store settings, deduplicates analytics, and validates/rate-limits support tickets", async () => {
    const shop = "shop-a.myshopify.com";
    await updateStoreSettings(shop, { general: { defaultLanguage: "fr" } });
    const loaded = await getStoreSettings(shop);
    expect(loaded.settings.general.defaultLanguage).toBe("fr");

    const e1 = await recordAnalyticsEvent({
      shop,
      optionSetId: "os1",
      productId: "p1",
      eventType: "impression",
      sessionIdentifier: "sess-xyz",
    });
    const e2 = await recordAnalyticsEvent({
      shop,
      optionSetId: "os1",
      productId: "p1",
      eventType: "impression",
      sessionIdentifier: "sess-xyz",
    });
    expect(e1.recorded).toBe(true);
    expect(e2.deduplicated).toBe(true);

    process.env.SUPPORT_TEAM_EMAIL = "support@profitablemetrics.app";
    process.env.SMTP_HOST = "smtp.example.com";
    process.env.SMTP_USER = "mailer@example.com";
    process.env.SMTP_PASS = "secret";

    const sent = await sendSupportEmail({
      shop,
      name: "Alice",
      email: "alice@example.com",
      subject: "Need theme help",
      category: "theme_integration",
      message: "How do I move the customizer above the buy buttons?",
    });
    expect(sent.sent).toBe(true);
    expect(sendMailMock).toHaveBeenCalledTimes(1);
    const mailArgs = sendMailMock.mock.calls[0][0];
    expect(mailArgs.to).toBe("support@profitablemetrics.app");
    expect(mailArgs.replyTo).toBe("alice@example.com");
    expect(mailArgs.text).toContain(shop);
    expect(mailArgs.text).toContain("Alice");
    expect(mailArgs.text).toContain("Need theme help");
    expect(mailArgs.text).toContain("theme_integration");

    await expect(
      sendSupportEmail({
        shop,
        name: "Bot",
        email: "bot@example.com",
        subject: "Spam",
        category: "other",
        message: "Buy stuff now",
        honeypot: "http://spam.example.com",
      }),
    ).rejects.toThrow(/Spam/);
  });

  it("stores validated uploads safely on disk and blocks unauthorized access", async () => {
    process.env.SHOPIFY_API_SECRET = "test-secret-key";
    const shop = "shop-upload-test.myshopify.com";
    const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);

    const saved = await saveUploadedFile({
      shop,
      optionSetId: "os1",
      fieldId: "art",
      fileName: "logo.png",
      mimeType: "image/png",
      buffer: pngBytes,
      allowedTypes: ["image/png"],
      maxFileSizeMb: 5,
    });
    expect(saved.accessUrl).toContain(`/api/uploads/${saved.id}`);

    const url = new URL(`https://app.test${saved.accessUrl}`);
    const token = url.searchParams.get("token");

    const authorized = await getAuthorizedUploadStream({ uploadId: saved.id, shop, token });
    expect(authorized?.data.equals(pngBytes)).toBe(true);

    await expect(
      getAuthorizedUploadStream({ uploadId: saved.id, shop, token: "bad-token" }),
    ).rejects.toThrow(/Unauthorized/);

    // Clean up test upload folder
    await fs.rm(path.resolve(process.cwd(), "storage", "uploads", "shop-upload-test.myshopify.com"), {
      recursive: true,
      force: true,
    });
  });
});
