import optionTemplateModel from "../model/optionTemplateModel.js";
import { INITIAL_TEMPLATES } from "../constants/templates.js";

let seedPromise = null;

/**
 * Ensures built-in templates exist in MongoDB and keeps built-in thumbnail/metadata in sync.
 */
export async function ensureTemplatesSeeded() {
  if (seedPromise) return seedPromise;
  seedPromise = (async () => {
    try {
      const ops = INITIAL_TEMPLATES.map((tpl) => {
        const {
          slug,
          thumbnail,
          category,
          description,
          popular,
          recommended,
          ...rest
        } = tpl;
        return {
          updateOne: {
            filter: { slug },
            update: {
              $set: { thumbnail, category, description, popular, recommended },
              $setOnInsert: { slug, ...rest },
            },
            upsert: true,
          },
        };
      });
      if (ops.length > 0) {
        await optionTemplateModel.bulkWrite(ops, { ordered: false });
      }
    } catch (err) {
      console.error("Failed to seed templates:", err.message);
      seedPromise = null;
    }
  })();
  return seedPromise;
}

export async function listTemplates({ search = "", category = "All Categories", sort = "popular" } = {}) {
  await ensureTemplatesSeeded();

  const filter = {};
  if (category && category !== "All Categories") {
    filter.category = category;
  }
  if (search && search.trim()) {
    const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.$or = [{ name: regex }, { description: regex }, { category: regex }];
  }

  let sortStage = { popular: -1, recommended: -1, name: 1 };
  if (sort === "name_asc") sortStage = { name: 1 };
  else if (sort === "name_desc") sortStage = { name: -1 };
  else if (sort === "recommended") sortStage = { recommended: -1, popular: -1, name: 1 };
  else if (sort === "fields_desc") sortStage = { name: 1 };

  const docs = await optionTemplateModel.find(filter).sort(sortStage).lean();
  if (sort === "fields_desc") {
    docs.sort((a, b) => (b.fieldConfiguration?.length || 0) - (a.fieldConfiguration?.length || 0));
  }
  return docs;
}

export async function getTemplateCategoryCounts() {
  await ensureTemplatesSeeded();
  const docs = await optionTemplateModel.find({}).select("category").lean();
  const counts = { "All Categories": docs.length };
  for (const d of docs) {
    counts[d.category] = (counts[d.category] || 0) + 1;
  }
  return counts;
}

export async function getTemplateBySlug(slug) {
  await ensureTemplatesSeeded();
  return optionTemplateModel.findOne({ slug }).lean();
}
