import { GoogleGenerativeAI } from "@google/generative-ai";
import dotenv from "dotenv";

dotenv.config();

const apiKey = process.env.GEMINI_API_KEY;
const genAI = new GoogleGenerativeAI(apiKey);

/**
 * Formats a product document into a high-signal semantic string for embedding.
 */
export function buildProductEmbeddingText(product) {
  const parts = [
    `Product: ${product.name}`,
    `Brand: ${product.brand}`,
    `Category: ${product.category}`,
    `Skin Types: ${Array.isArray(product.skinType) ? product.skinType.join(", ") : product.skinType || "All"}`,
    `Benefits: ${Array.isArray(product.benefits) ? product.benefits.join(", ") : product.benefits || ""}`,
    `Key Ingredients: ${Array.isArray(product.ingredients) ? product.ingredients.join(", ") : product.ingredients || ""}`,
    `Fragrance-Free: ${product.fragranceFree ? "Yes" : "No"}`,
    `Description: ${product.description || ""}`
  ];

  return parts.filter(Boolean).join(". ");
}

/**
 * Generates numerical vector representation using Gemini embedding API.
 * Configured with outputDimensionality: 768 to match MongoDB Atlas vector index.
 */
export async function generateTextEmbedding(text) {
  if (!text || typeof text !== "string") {
    throw new Error("Text must be a non-empty string to generate an embedding.");
  }

  try {
    const model = genAI.getGenerativeModel({ model: "gemini-embedding-001" });
    const result = await model.embedContent({
      content: { parts: [{ text }] },
      outputDimensionality: 768
    });
    return result.embedding.values;
  } catch (err) {
    console.error("Gemini gemini-embedding-001 error, trying fallback:", err.message);
    const fallbackModel = genAI.getGenerativeModel({ model: "gemini-embedding-2-preview" });
    const fallbackResult = await fallbackModel.embedContent({
      content: { parts: [{ text }] },
      outputDimensionality: 768
    });
    return fallbackResult.embedding.values;
  }
}

/**
 * Computes cosine similarity between two numerical vectors.
 */
export function cosineSimilarity(vecA, vecB) {
  if (!vecA || !vecB || vecA.length !== vecB.length) return 0;
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < vecA.length; i++) {
    dotProduct += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

