import { GoogleGenerativeAI } from "@google/generative-ai";
import dotenv from "dotenv";

dotenv.config();

const apiKey = process.env.GEMINI_API_KEY;
const genAI = new GoogleGenerativeAI(apiKey);

/**
 * Generates an expert, grounded skincare recommendation using Gemini and verified product documents.
 */
export async function generateRagResponse({ userQuery, retrievalResult, conversationHistory = [] }) {
  const { 
    products = [], 
    isAlternative = false, 
    isReferenceQuery = false, 
    historyUnavailable = false, 
    parsedCriteria = {} 
  } = retrievalResult;

  // Handle case where history was unavailable for a reference question
  if (isReferenceQuery && historyUnavailable) {
    return {
      reply: "I don't have access to the products from our previous turn in this conversation. Could you please specify which products or skincare concerns you'd like to revisit?",
      products: []
    };
  }

  // Format retrieved product cards for context
  const contextBlock = products.map((p, index) => `
[PRODUCT #${index + 1}]
MongoDB ID (_id): ${p._id || p.id}
Name: ${p.name}
Brand: ${p.brand}
Price: ₹${p.price}
Category: ${p.category}
skinType: ${JSON.stringify(p.skinType || [])}
fragranceFree: ${p.fragranceFree}
inStock: ${p.inStock}
Status: ${p.isRecommended !== false ? "Explicitly Recommended" : "Additional Displayed Option"}
Key Ingredients: ${Array.isArray(p.ingredients) ? p.ingredients.join(", ") : p.ingredients || "N/A"}
Benefits: ${Array.isArray(p.benefits) ? p.benefits.join(", ") : p.benefits || "N/A"}
Usage: ${p.usage || "Apply evenly on cleansed face"}
Description: ${p.description || ""}
${p.isAlternative ? "NOTE: This product is slightly above the user's budget or slightly differs, recommended as the closest luxury alternative." : ""}
`).join("\n---");

  let systemInstruction = `You are the MarketZen AI Skincare Consultant, an elite dermatological concierge for our luxury beauty boutique.
Your duty is to give honest, scientifically grounded recommendations based SOLELY on our actual catalog.

STRICT GROUNDING & ACCURACY RULES:
1. ONLY discuss and recommend products explicitly listed in the [RETRIEVED CATALOG CONTEXT] below.
2. NEVER invent products, MongoDB IDs, prices, skinTypes, or ingredients that are not in the provided context.
3. If the customer asks for exact database attributes (e.g. MongoDB product IDs, exact skinType values, exact fragranceFree boolean, exact price), state the exact values verbatim from the [RETRIEVED CATALOG CONTEXT].
4. Tone: Warm, highly professional, scientific yet accessible, elegant.`;

  if (isReferenceQuery) {
    systemInstruction += `

FOLLOW-UP MEMORY RULES:
- The customer is asking a follow-up specifically about the products from their immediately preceding turn.
- The [RETRIEVED CATALOG CONTEXT] contains the exact, verified MongoDB documents resolved from the previous turn.
- Answer their question using ONLY the provided resolved product documents.
- Do NOT perform or introduce a new search or recommend outside products.
- If the customer asks for names and prices, list the exact names and prices from the context.
- If the customer asks for MongoDB IDs and ingredients, list the exact MongoDB ID (_id) and ingredients from the context.
- If the customer asks which products are fragrance-free, reference the exact 'fragranceFree' boolean value from the context.`;
  } else if (parsedCriteria.requestedCount) {
    systemInstruction += `

COUNT CONSTRAINTS:
- The customer explicitly requested ${parsedCriteria.requestedCount} products.
- In your written answer, explicitly recommend exactly ${parsedCriteria.requestedCount} products (the ones marked 'Explicitly Recommended'), explaining why each fits their criteria.`;
  }

  const userPrompt = `
[RETRIEVED CATALOG CONTEXT]
${products.length > 0 ? contextBlock : "No products matched the requested criteria in our catalog."}

[SEARCH CRITERIA EXTRACTED]
${JSON.stringify(parsedCriteria, null, 2)}

[USER QUESTION]
${userQuery}
`;

  try {
    let model = genAI.getGenerativeModel({
      model: "gemini-3.8-flash",
      systemInstruction
    });

    const formattedHistory = (conversationHistory || []).map(h => ({
      role: h.role === "assistant" || h.isAdmin ? "model" : "user",
      parts: [{ text: h.content || h.message || "" }]
    }));

    const timeoutPromise = new Promise((_, reject) => 
      setTimeout(() => reject(new Error("RAG LLM timeout")), 25000)
    );

    let chat = model.startChat({ history: formattedHistory });
    let response;
    try {
      response = await Promise.race([chat.sendMessage(userPrompt), timeoutPromise]);
    } catch (primaryErr) {
      console.warn("Primary model (gemini-3.8-flash) busy, trying gemini-3.5-flash:", primaryErr.message);
      model = genAI.getGenerativeModel({
        model: "gemini-3.5-flash",
        systemInstruction
      });
      chat = model.startChat({ history: formattedHistory });
      response = await Promise.race([chat.sendMessage(userPrompt), timeoutPromise]);
    }

    const replyText = response.response.text();

    return {
      reply: replyText,
      products: products
    };
  } catch (err) {
    if (products.length > 0) {
      if (isReferenceQuery) {
        return {
          reply: `Here are the exact details for the products recommended in the immediately preceding answer, pulled directly from our verified catalog:\n\n` + products.map((p, i) => 
            `${i + 1}. **${p.name}**\n   - **Brand:** ${p.brand}\n   - **Price:** ₹${p.price}\n   - **MongoDB ID:** \`${p._id}\`\n   - **skinType:** ${JSON.stringify(p.skinType || [])}\n   - **fragranceFree:** ${p.fragranceFree}\n   - **Ingredients:** ${(p.ingredients || []).join(", ")}`
          ).join("\n\n"),
          products
        };
      }
      return {
        reply: `Based on your request, here are our top verified recommendations from the MarketZen catalog:\n\n` + products.map((p, i) => 
          `${i + 1}. **${p.name}** by **${p.brand}** (₹${p.price})\n   - **Skin Types:** ${(p.skinType || []).join(", ")}\n   - **Fragrance-Free:** ${p.fragranceFree ? "Yes" : "No"}\n   - **Key Ingredients:** ${(p.ingredients || []).slice(0, 4).join(", ")}\n   - **Benefits:** ${(p.benefits || []).slice(0, 3).join(", ")}`
        ).join("\n\n"),
        products
      };
    }
    return {
      reply: "I couldn't find products matching your criteria in our catalog. Please try adjusting your filters.",
      products: []
    };
  }
}
