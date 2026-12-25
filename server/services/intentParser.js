import { GoogleGenerativeAI } from "@google/generative-ai";
import dotenv from "dotenv";
import mongoose from "mongoose";
import Product from "../models/Product.js";

dotenv.config();

const apiKey = process.env.GEMINI_API_KEY;
const genAI = new GoogleGenerativeAI(apiKey);

/**
 * Detects reference-based queries and resolves target product IDs directly from conversation history.
 */
export async function detectAndResolveReferences(userQuery, history = []) {
  const queryLower = (userQuery || "").toLowerCase();

  // Pattern detection for reference-based follow-ups
  const referencePatterns = [
    /(?:immediately\s+)?preceding\s+(?:answer|response|turn|message|recommendation)/i,
    /(?:previous|prior)\s+(?:answer|response|turn|message|recommendation)/i,
    /(?:products|items|moisturizers|serums|cleansers)\s+(?:you\s+)?(?:just\s+)?recommended/i,
    /(?:those|these)\s+(?:products|items|recommendations|three|four|two|ones)/i,
    /which\s+of\s+(?:those|these|the)\s+(?:products|items)/i,
    /(?:their|the)\s+(?:names|prices|ingredients|ids|mongodb\s+ids)/i,
    /(?:do\s+not|don't|no)\s+(?:perform\s+)?(?:a\s+)?(?:new\s+)?(?:product\s+)?search/i,
    /recommended\s+in\s+your/i,
    /exact\s+mongodb\s+(?:product\s+)?ids/i
  ];

  const isReferenceQuery = referencePatterns.some(pattern => pattern.test(queryLower));

  if (!isReferenceQuery) {
    return { isReferenceQuery: false };
  }

  // If conversation history is missing or empty
  if (!Array.isArray(history) || history.length === 0) {
    return {
      isReferenceQuery: true,
      historyUnavailable: true,
      resolvedProductIds: []
    };
  }

  // Find the immediately preceding assistant turn
  const prevAssistant = [...history].reverse().find(m => 
    m.role === "assistant" || m.isAdmin === true || m.sender === "AI"
  );

  if (!prevAssistant) {
    return {
      isReferenceQuery: true,
      historyUnavailable: true,
      resolvedProductIds: []
    };
  }

  // Extract count if user specified (e.g. "three products", "the 3 products", "two products")
  let requestedCount = null;
  const countMatch = queryLower.match(/\b(three|four|two|five|3|4|2|5)\s+(?:products|items|recommendations)\b/i) ||
                     queryLower.match(/\bthe\s+(three|four|two|five|3|4|2|5)\b/i);
  if (countMatch) {
    const word = countMatch[1].toLowerCase();
    const map = { "two": 2, "2": 2, "three": 3, "3": 3, "four": 4, "4": 4, "five": 5, "5": 5 };
    requestedCount = map[word] || null;
  }

  let resolvedProductIds = [];

  // 1. Try structured recommendations array on assistant message
  if (Array.isArray(prevAssistant.recommendations) && prevAssistant.recommendations.length > 0) {
    const recs = prevAssistant.recommendations;
    // Check if distinction between recommended vs displayed extra exists
    const explicitlyRecommended = recs.filter(r => r.isRecommended !== false);

    if (requestedCount && requestedCount > 0) {
      if (explicitlyRecommended.length >= requestedCount) {
        resolvedProductIds = explicitlyRecommended.slice(0, requestedCount).map(r => (r.id || r._id).toString());
      } else {
        resolvedProductIds = recs.slice(0, requestedCount).map(r => (r.id || r._id).toString());
      }
    } else {
      // If no specific count, default to explicitly recommended or all displayed
      resolvedProductIds = (explicitlyRecommended.length > 0 ? explicitlyRecommended : recs)
        .map(r => (r.id || r._id).toString());
    }
  }

  // 2. Try meta.recommendedIds if present
  if (resolvedProductIds.length === 0 && prevAssistant.meta && Array.isArray(prevAssistant.meta.recommendedIds)) {
    if (requestedCount && requestedCount > 0) {
      resolvedProductIds = prevAssistant.meta.recommendedIds.slice(0, requestedCount);
    } else {
      resolvedProductIds = prevAssistant.meta.recommendedIds;
    }
  }

  // 3. Fallback: Parse MongoDB IDs or product names directly from assistant text
  if (resolvedProductIds.length === 0) {
    const text = prevAssistant.content || prevAssistant.message || "";
    
    // Check for MongoDB ObjectIds in text
    const idMatches = text.match(/\b[0-9a-fA-F]{24}\b/g);
    if (idMatches) {
      const uniqueIds = Array.from(new Set(idMatches));
      resolvedProductIds = requestedCount ? uniqueIds.slice(0, requestedCount) : uniqueIds;
    }

    // Check for bold product names: **Product Name**
    if (resolvedProductIds.length === 0) {
      const boldMatches = text.match(/\*\*([^*]+)\*\*/g);
      if (boldMatches) {
        const potentialNames = boldMatches
          .map(b => b.replace(/\*\*/g, "").trim())
          .filter(name => name.length > 5 && !name.includes("Price") && !name.includes("Based on"));
        
        if (potentialNames.length > 0) {
          try {
            const matchedDocs = await Product.find({
              name: { $in: potentialNames.map(n => new RegExp(n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), "i")) }
            }).select("_id").lean();

            const foundIds = matchedDocs.map(d => d._id.toString());
            resolvedProductIds = requestedCount ? foundIds.slice(0, requestedCount) : foundIds;
          } catch (e) {
            console.warn("Failed resolving names to IDs in fallback:", e.message);
          }
        }
      }
    }
  }

  if (resolvedProductIds.length === 0) {
    return {
      isReferenceQuery: true,
      historyUnavailable: true,
      resolvedProductIds: []
    };
  }

  return {
    isReferenceQuery: true,
    historyUnavailable: false,
    resolvedProductIds,
    requestedCount
  };
}

/**
 * Parses user query into structured search criteria.
 * For reference queries, directly incorporates resolved product IDs.
 */
export async function parseUserQuery(userQuery, history = []) {
  if (!userQuery || typeof userQuery !== "string") {
    return getFallbackParsedQuery(userQuery || "", history);
  }

  // Step 1: Detect reference follow-up queries first
  const referenceResolution = await detectAndResolveReferences(userQuery, history);
  if (referenceResolution.isReferenceQuery) {
    return {
      semanticQuery: userQuery,
      category: null,
      maxPrice: null,
      minPrice: null,
      skinType: null,
      fragranceFree: null,
      mustIncludeIngredients: [],
      mustExcludeIngredients: [],
      isReferenceQuery: true,
      historyUnavailable: referenceResolution.historyUnavailable || false,
      resolvedProductIds: referenceResolution.resolvedProductIds || [],
      requestedCount: referenceResolution.requestedCount || null
    };
  }

  // Step 2: Fresh query - extract parameters using Gemini or Fallback
  const prompt = `
You are a luxury skincare e-commerce query parser. Extract structured database filters and semantic intent from the customer query.
Customer query: "${userQuery}"

Return JSON matching this exact structure:
{
  "semanticQuery": "refined search query focusing on product properties, texture, benefits, and category",
  "category": "Moisturizer" | "Cleanser" | "Serum" | "Sunscreen" | "Toner" | "Treatment" | null,
  "maxPrice": number or null,
  "minPrice": number or null,
  "skinType": "Oily" | "Dry" | "Combination" | "Sensitive" | "Normal" | null,
  "skinTypes": string[],
  "fragranceFree": boolean or null,
  "requestedCount": number or null,
  "mustIncludeIngredients": string[],
  "mustExcludeIngredients": string[]
}

Rules:
- For price queries like "under 700", "below ₹700", set maxPrice to 700.
- For queries stating "fragrance-free", "no fragrance", "without perfume", "scent free", set fragranceFree to true.
- If multiple skin types are requested (e.g. "oily and sensitive skin"), put ["Oily", "Sensitive"] into skinTypes.
- If a specific number of items is requested (e.g. "three skincare products", "3 products"), set requestedCount to 3.
`;

  const baseline = getFallbackParsedQuery(userQuery, history);

  try {
    const timeoutPromise = new Promise((_, reject) => 
      setTimeout(() => reject(new Error("Query parser timeout")), 3500)
    );

    const model = genAI.getGenerativeModel({
      model: "gemini-3.8-flash",
      generationConfig: { responseMimeType: "application/json" }
    });

    const geminiPromise = model.generateContent(prompt).then(res => JSON.parse(res.response.text().trim()));

    const parsed = await Promise.race([geminiPromise, timeoutPromise]);
    return {
      ...baseline,
      ...parsed,
      requestedCount: parsed.requestedCount || baseline.requestedCount,
      maxPrice: parsed.maxPrice !== undefined && parsed.maxPrice !== null ? parsed.maxPrice : baseline.maxPrice,
      skinTypes: (parsed.skinTypes && parsed.skinTypes.length > 0) ? parsed.skinTypes : baseline.skinTypes,
      fragranceFree: parsed.fragranceFree !== undefined && parsed.fragranceFree !== null ? parsed.fragranceFree : baseline.fragranceFree,
      isReferenceQuery: false,
      historyUnavailable: false,
      resolvedProductIds: []
    };
  } catch (err) {
    return baseline;
  }
}

/**
 * Rule-based fallback parser using regex heuristics.
 */
function getFallbackParsedQuery(userQuery, history = []) {
  const queryLower = (userQuery || "").toLowerCase();

  // Price extraction
  let maxPrice = null;
  const priceMatch = queryLower.match(/(?:under|below|less than|max)\s*(?:₹|rs\.?|inr)?\s*(\d+)/i) 
    || queryLower.match(/(?:₹|rs\.?|inr)\s*(\d+)/i);
  if (priceMatch) {
    maxPrice = parseInt(priceMatch[1], 10);
  }

  // Count extraction: handles "three fragrance-free skincare products", "3 products", "two options"
  let requestedCount = null;
  const countMatch = queryLower.match(/\b(three|four|two|five|3|4|2|5)\b(?:\s+[\w-]+){0,3}\s+(?:products|items|recommendations|options|moisturizers|serums|cleansers)\b/i) ||
                     queryLower.match(/\b(three|four|two|five|3|4|2|5)\s+(?:products|items|recommendations|options)\b/i);
  if (countMatch) {
    const map = { "two": 2, "2": 2, "three": 3, "3": 3, "four": 4, "4": 4, "five": 5, "5": 5 };
    requestedCount = map[countMatch[1].toLowerCase()] || null;
  }

  // Category extraction
  let category = null;
  if (queryLower.includes("moisturizer") || queryLower.includes("cream") || queryLower.includes("lotion")) {
    category = "Moisturizer";
  } else if (queryLower.includes("cleanser") || queryLower.includes("face wash")) {
    category = "Cleanser";
  } else if (queryLower.includes("serum")) {
    category = "Serum";
  } else if (queryLower.includes("sunscreen") || queryLower.includes("spf")) {
    category = "Sunscreen";
  }

  // Skin types extraction (supports multiple e.g. "oily and sensitive")
  const skinTypes = [];
  if (queryLower.includes("oily")) skinTypes.push("Oily");
  if (queryLower.includes("sensitive")) skinTypes.push("Sensitive");
  if (queryLower.includes("dry")) skinTypes.push("Dry");
  if (queryLower.includes("combination")) skinTypes.push("Combination");
  if (queryLower.includes("normal")) skinTypes.push("Normal");

  const skinType = skinTypes.length > 0 ? skinTypes[0] : null;

  // Fragrance-free extraction
  const fragranceFreePattern = /(?:doesn't contain|does not contain|without|no|free of|free from|zero)\s+(?:any\s+)?(?:fragrance|perfume|parfum|scent)/i;
  const isFragranceFree = fragranceFreePattern.test(queryLower) ||
    /(?:fragrance|scent|perfume)[\s-]*free/i.test(queryLower) ||
    /\bunscented\b/i.test(queryLower);

  const mustExcludeIngredients = [];
  if (isFragranceFree) {
    mustExcludeIngredients.push("fragrance", "parfum", "scent");
  }

  return {
    semanticQuery: userQuery,
    category,
    maxPrice,
    minPrice: null,
    skinType,
    skinTypes,
    fragranceFree: isFragranceFree ? true : null,
    requestedCount,
    mustIncludeIngredients: [],
    mustExcludeIngredients,
    isReferenceQuery: false,
    historyUnavailable: false,
    resolvedProductIds: []
  };
}
