import mongoose from "mongoose";
import Product from "../models/Product.js";
import { generateTextEmbedding, cosineSimilarity } from "./embeddingService.js";

/**
 * Executes Hybrid Retrieval: combining semantic vector search with structured MongoDB filters.
 * For reference-based follow-ups, directly fetches the exact resolved ObjectIds from MongoDB
 * without executing a fresh vector search.
 */
export async function hybridProductSearch({ parsedCriteria, originalQuery, limit = 4 }) {
  // 1. Reference Query Handling: Fetch exact products by ObjectId (NO VECTOR SEARCH)
  if (parsedCriteria.isReferenceQuery) {
    if (parsedCriteria.historyUnavailable || !Array.isArray(parsedCriteria.resolvedProductIds) || parsedCriteria.resolvedProductIds.length === 0) {
      return {
        products: [],
        isReferenceQuery: true,
        historyUnavailable: true,
        isAlternative: false,
        parsedCriteria
      };
    }

    const validObjectIds = parsedCriteria.resolvedProductIds
      .filter(id => mongoose.Types.ObjectId.isValid(id))
      .map(id => new mongoose.Types.ObjectId(id));

    const exactDocs = await Product.find({ _id: { $in: validObjectIds } }).lean();

    // Preserve the exact order of resolvedProductIds
    const orderMap = new Map(validObjectIds.map((id, index) => [id.toString(), index]));
    exactDocs.sort((a, b) => (orderMap.get(a._id.toString()) ?? 999) - (orderMap.get(b._id.toString()) ?? 999));

    return {
      products: exactDocs,
      isReferenceQuery: true,
      historyUnavailable: false,
      isAlternative: false,
      parsedCriteria
    };
  }

  // 2. Fresh Search: Build structured MongoDB filter criteria
  const filterConditions = { inStock: true };

  if (parsedCriteria.maxPrice != null) {
    filterConditions.price = { $lte: parsedCriteria.maxPrice };
  }
  if (parsedCriteria.minPrice != null) {
    filterConditions.price = { ...filterConditions.price, $gte: parsedCriteria.minPrice };
  }

  // Handle skin types (single or multiple)
  const targetSkinTypes = Array.isArray(parsedCriteria.skinTypes) && parsedCriteria.skinTypes.length > 0
    ? parsedCriteria.skinTypes
    : (parsedCriteria.skinType ? [parsedCriteria.skinType] : []);

  if (targetSkinTypes.length > 0) {
    filterConditions.skinType = { $in: [...targetSkinTypes, "All"] };
  }

  if (parsedCriteria.fragranceFree === true) {
    filterConditions.fragranceFree = true;
  }

  if (parsedCriteria.category) {
    const cat = parsedCriteria.category;
    const catVariants = [cat, cat.toLowerCase(), cat.charAt(0).toUpperCase() + cat.slice(1).toLowerCase()];
    filterConditions.category = { $in: Array.from(new Set(catVariants)) };
  }

  if (Array.isArray(parsedCriteria.mustIncludeIngredients) && parsedCriteria.mustIncludeIngredients.length > 0) {
    filterConditions.ingredients = {
      $all: parsedCriteria.mustIncludeIngredients.map(ing => new RegExp(ing, "i"))
    };
  }

  // Generate query embedding
  let queryEmbedding = null;
  try {
    const textToEmbed = parsedCriteria.semanticQuery || originalQuery;
    queryEmbedding = await generateTextEmbedding(textToEmbed);
  } catch (embedErr) {
    console.warn("Query embedding generation failed, proceeding with filter-only retrieval:", embedErr.message);
  }

  let candidates = [];
  let usedVectorSearch = false;

  // 3. Attempt Atlas $vectorSearch with Pre-Filters
  if (queryEmbedding && Array.isArray(queryEmbedding) && queryEmbedding.length > 0) {
    try {
      const pipeline = [
        {
          $vectorSearch: {
            index: "vector_index",
            path: "embedding",
            queryVector: queryEmbedding,
            numCandidates: Math.max(limit * 8, 30),
            limit: limit * 2,
            filter: filterConditions
          }
        },
        {
          $project: {
            name: 1,
            brand: 1,
            category: 1,
            price: 1,
            image: 1,
            skinType: 1,
            ingredients: 1,
            benefits: 1,
            usage: 1,
            description: 1,
            fragranceFree: 1,
            inStock: 1,
            score: { $meta: "vectorSearchScore" }
          }
        }
      ];

      candidates = await Product.aggregate(pipeline);
      usedVectorSearch = candidates.length > 0;
    } catch (vectorErr) {
      console.info("Atlas $vectorSearch fallback engaged:", vectorErr.message);
    }
  }

  // 4. Fallback: Mongoose query + In-Memory Cosine Re-ranking
  if (!usedVectorSearch || candidates.length === 0) {
    let mongoQuery = Product.find(filterConditions).select("+embedding").limit(30);
    const dbProducts = await mongoQuery.lean();

    if (queryEmbedding && dbProducts.some(p => Array.isArray(p.embedding) && p.embedding.length > 0)) {
      candidates = dbProducts.map(p => {
        const similarity = p.embedding ? cosineSimilarity(queryEmbedding, p.embedding) : 0;
        const { embedding, ...rest } = p;
        return { ...rest, score: similarity };
      }).sort((a, b) => b.score - a.score);
    } else {
      candidates = dbProducts.map(p => ({ ...p, score: 0.5 }));
    }
  }

  // 5. Post-filter ingredient exclusions
  if (Array.isArray(parsedCriteria.mustExcludeIngredients) && parsedCriteria.mustExcludeIngredients.length > 0) {
    const exclusions = parsedCriteria.mustExcludeIngredients.map(ex => ex.toLowerCase());
    candidates = candidates.filter(product => {
      const ingList = (product.ingredients || []).map(i => i.toLowerCase());
      const hasExcluded = exclusions.some(ex => 
        ingList.some(i => i.includes(ex)) || (product.fragranceFree === false && ex === "fragrance")
      );
      return !hasExcluded;
    });
  }

  // 6. Handle Zero-Match Boundary: Relax constraints if strict filters yielded 0
  let isAlternative = false;
  if (candidates.length === 0 && (parsedCriteria.maxPrice || parsedCriteria.category)) {
    const relaxedFilters = { inStock: true };
    if (parsedCriteria.category) {
      relaxedFilters.category = { $in: [parsedCriteria.category] };
    }
    if (targetSkinTypes.length > 0) {
      relaxedFilters.skinType = { $in: [...targetSkinTypes, "All"] };
    }
    if (parsedCriteria.fragranceFree === true) {
      relaxedFilters.fragranceFree = true;
    }

    const relaxedProducts = await Product.find(relaxedFilters).limit(limit).lean();
    candidates = relaxedProducts.map(p => ({ ...p, isAlternative: true, score: 0.4 }));
    isAlternative = true;
  }

  const finalSlice = candidates.slice(0, limit);

  // 7. Preserve distinction between explicitly recommended items and extra displayed items
  const requestedCount = parsedCriteria.requestedCount || (finalSlice.length > 3 ? 3 : finalSlice.length);
  const productsWithRecommendationStatus = finalSlice.map((prod, idx) => ({
    ...prod,
    isRecommended: idx < requestedCount
  }));

  return {
    products: productsWithRecommendationStatus,
    isAlternative,
    isReferenceQuery: false,
    historyUnavailable: false,
    parsedCriteria
  };
}
