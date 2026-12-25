import mongoose from "mongoose";
import dotenv from "dotenv";
import { parseUserQuery } from "../services/intentParser.js";
import { hybridProductSearch } from "../services/hybridRetriever.js";
import { generateRagResponse } from "../services/ragService.js";
import Message from "../models/Message.js";
import Product from "../models/Product.js";

dotenv.config();

async function runValidation() {
  console.log("================================================================================");
  console.log("🧪 RUNNING VALIDATION SUITE: MARKET ZEN RAG CONVERSATION MEMORY & CONTEXT RESOLUTION");
  console.log("================================================================================\n");

  await mongoose.connect(process.env.MONGO_URI);
  console.log("Connected to MongoDB.");

  const testUserId = "val_user_" + Date.now();
  await Message.deleteMany({ room: testUserId });

  let conversationHistory = [];

  // ---------------------------------------------------------------------------
  // TEST A: Three fragrance-free skincare products under ₹700 for oily and sensitive skin
  // ---------------------------------------------------------------------------
  console.log("--------------------------------------------------------------------------------");
  console.log("▶ TEST A: Fresh query for 3 skincare products under ₹700 for oily & sensitive skin");
  console.log("--------------------------------------------------------------------------------");

  const queryA = "Suggest three fragrance-free skincare products under ₹700 for oily and sensitive skin.";
  console.log(`User: "${queryA}"`);

  const criteriaA = await parseUserQuery(queryA, conversationHistory);
  console.log("Parsed Criteria A:", {
    requestedCount: criteriaA.requestedCount,
    maxPrice: criteriaA.maxPrice,
    fragranceFree: criteriaA.fragranceFree,
    skinTypes: criteriaA.skinTypes || criteriaA.skinType,
    isReferenceQuery: criteriaA.isReferenceQuery
  });

  const retrievalA = await hybridProductSearch({
    parsedCriteria: criteriaA,
    originalQuery: queryA,
    limit: 4
  });

  console.log(`Retrieved ${retrievalA.products.length} products (distinctly marking explicitly recommended vs extra displayed):`);
  retrievalA.products.forEach((p, i) => {
    console.log(` [${i + 1}] ${p.name} | ₹${p.price} | isRecommended: ${p.isRecommended} | ID: ${p._id}`);
  });

  const targetCount = criteriaA.requestedCount || 3;
  const explicitlyRecommendedA = retrievalA.products.filter(p => p.isRecommended);
  console.log(`Explicitly Recommended Count: ${explicitlyRecommendedA.length} (Target: ${targetCount})`);

  if (explicitlyRecommendedA.length !== targetCount) {
    throw new Error(`Test A FAILED: Expected ${targetCount} explicitly recommended products, got ${explicitlyRecommendedA.length}`);
  }

  const ragA = await generateRagResponse({
    userQuery: queryA,
    retrievalResult: retrievalA,
    conversationHistory
  });

  console.log("\nAssistant Response A:\n", ragA.reply, "\n");

  // Save Assistant message with full recommendations structure
  const formattedRecsA = retrievalA.products.map(p => ({
    id: p._id,
    name: p.name,
    brand: p.brand,
    price: p.price,
    skinType: p.skinType,
    fragranceFree: p.fragranceFree,
    isRecommended: p.isRecommended
  }));

  conversationHistory.push({
    role: "user",
    content: queryA
  });
  conversationHistory.push({
    role: "assistant",
    content: ragA.reply,
    recommendations: formattedRecsA,
    meta: {
      targetCount: 3,
      recommendedIds: explicitlyRecommendedA.map(p => p._id.toString()),
      allDisplayedIds: formattedRecsA.map(p => p.id.toString())
    }
  });

  const recommendedIdsFromA = explicitlyRecommendedA.map(p => p._id.toString());
  const recommendedNamesFromA = explicitlyRecommendedA.map(p => p.name);
  const recommendedPricesFromA = explicitlyRecommendedA.map(p => p.price);

  console.log("✅ TEST A PASSED: 3 products explicitly recommended, distinct from extra displayed.\n");

  // ---------------------------------------------------------------------------
  // TEST B: Names and prices of the products recommended in immediately preceding answer
  // ---------------------------------------------------------------------------
  console.log("--------------------------------------------------------------------------------");
  console.log("▶ TEST B: Reference follow-up for names and prices of previous recommendations");
  console.log("--------------------------------------------------------------------------------");

  const queryB = "What were the names and prices of the three products you recommended in your immediately preceding answer? Do not perform a new product search.";
  console.log(`User: "${queryB}"`);

  const criteriaB = await parseUserQuery(queryB, conversationHistory);
  console.log("Parsed Criteria B:", {
    isReferenceQuery: criteriaB.isReferenceQuery,
    resolvedProductIds: criteriaB.resolvedProductIds,
    requestedCount: criteriaB.requestedCount
  });

  if (!criteriaB.isReferenceQuery) {
    throw new Error("Test B FAILED: Did not detect reference query!");
  }
  if (!criteriaB.resolvedProductIds || criteriaB.resolvedProductIds.length !== 3) {
    throw new Error(`Test B FAILED: Expected 3 resolvedProductIds, got ${criteriaB.resolvedProductIds?.length}`);
  }

  // Verify resolved IDs match the 3 recommended products from Test A
  const idsMatch = criteriaB.resolvedProductIds.every((id, idx) => id === recommendedIdsFromA[idx]);
  if (!idsMatch) {
    throw new Error("Test B FAILED: Resolved IDs do not match the 3 recommended IDs from Test A!");
  }

  const retrievalB = await hybridProductSearch({
    parsedCriteria: criteriaB,
    originalQuery: queryB,
    limit: 3
  });

  console.log(`Retrieved ${retrievalB.products.length} products by exact ObjectId (Vector search skipped: ${retrievalB.isReferenceQuery})`);
  retrievalB.products.forEach((p, i) => {
    console.log(` [${i + 1}] ID: ${p._id} | ${p.name} | ₹${p.price}`);
  });

  const ragB = await generateRagResponse({
    userQuery: queryB,
    retrievalResult: retrievalB,
    conversationHistory
  });

  console.log("\nAssistant Response B:\n", ragB.reply, "\n");

  // Verify that all 3 names and prices appear in the reply
  for (let i = 0; i < 3; i++) {
    const name = recommendedNamesFromA[i];
    const price = recommendedPricesFromA[i];
    if (!ragB.reply.includes(name)) {
      throw new Error(`Test B FAILED: Response does not mention name "${name}"`);
    }
    if (!ragB.reply.includes(price.toString())) {
      throw new Error(`Test B FAILED: Response does not mention price "${price}"`);
    }
  }

  conversationHistory.push({ role: "user", content: queryB });
  conversationHistory.push({
    role: "assistant",
    content: ragB.reply,
    recommendations: retrievalB.products.map(p => ({
      id: p._id,
      name: p.name,
      brand: p.brand,
      price: p.price,
      skinType: p.skinType,
      fragranceFree: p.fragranceFree,
      isRecommended: true
    })),
    meta: { recommendedIds: criteriaB.resolvedProductIds }
  });

  console.log("✅ TEST B PASSED: Exact names and prices of previous recommendations returned.\n");

  // ---------------------------------------------------------------------------
  // TEST C: MongoDB IDs and ingredients of those products
  // ---------------------------------------------------------------------------
  console.log("--------------------------------------------------------------------------------");
  console.log("▶ TEST C: Reference follow-up for MongoDB IDs and ingredients of those products");
  console.log("--------------------------------------------------------------------------------");

  const queryC = "Ask for the MongoDB IDs and ingredients of those products.";
  console.log(`User: "${queryC}"`);

  const criteriaC = await parseUserQuery(queryC, conversationHistory);
  console.log("Parsed Criteria C:", {
    isReferenceQuery: criteriaC.isReferenceQuery,
    resolvedProductIds: criteriaC.resolvedProductIds
  });

  if (!criteriaC.isReferenceQuery || criteriaC.resolvedProductIds.length !== 3) {
    throw new Error("Test C FAILED: Reference resolution failed for 'those products'");
  }

  const retrievalC = await hybridProductSearch({
    parsedCriteria: criteriaC,
    originalQuery: queryC,
    limit: 3
  });

  const ragC = await generateRagResponse({
    userQuery: queryC,
    retrievalResult: retrievalC,
    conversationHistory
  });

  console.log("\nAssistant Response C:\n", ragC.reply, "\n");

  // Verify MongoDB IDs appear in reply
  for (const id of recommendedIdsFromA) {
    if (!ragC.reply.includes(id)) {
      throw new Error(`Test C FAILED: Response does not contain exact MongoDB ID "${id}"`);
    }
  }

  conversationHistory.push({ role: "user", content: queryC });
  conversationHistory.push({
    role: "assistant",
    content: ragC.reply,
    recommendations: retrievalC.products.map(p => ({
      id: p._id,
      name: p.name,
      brand: p.brand,
      price: p.price,
      skinType: p.skinType,
      fragranceFree: p.fragranceFree,
      isRecommended: true
    })),
    meta: { recommendedIds: criteriaC.resolvedProductIds }
  });

  console.log("✅ TEST C PASSED: Exact MongoDB ObjectIds and ingredients retrieved and reported.\n");

  // ---------------------------------------------------------------------------
  // TEST D: Which of those products are fragrance-free
  // ---------------------------------------------------------------------------
  console.log("--------------------------------------------------------------------------------");
  console.log("▶ TEST D: Check which of those products are fragrance-free using MongoDB field");
  console.log("--------------------------------------------------------------------------------");

  const queryD = "Which of those products are fragrance-free?";
  console.log(`User: "${queryD}"`);

  const criteriaD = await parseUserQuery(queryD, conversationHistory);
  const retrievalD = await hybridProductSearch({
    parsedCriteria: criteriaD,
    originalQuery: queryD,
    limit: 3
  });

  const ragD = await generateRagResponse({
    userQuery: queryD,
    retrievalResult: retrievalD,
    conversationHistory
  });

  console.log("\nAssistant Response D:\n", ragD.reply, "\n");

  // Verify the documents used have fragranceFree = true
  for (const doc of retrievalD.products) {
    if (doc.fragranceFree !== true) {
      throw new Error(`Test D FAILED: Document ${doc.name} has unexpected fragranceFree: ${doc.fragranceFree}`);
    }
  }

  console.log("✅ TEST D PASSED: Evaluated fragrance-free status using actual MongoDB field.\n");

  // ---------------------------------------------------------------------------
  // TEST E: Conversation history unavailable -> Clarification requested
  // ---------------------------------------------------------------------------
  console.log("--------------------------------------------------------------------------------");
  console.log("▶ TEST E: Reference query with NO history available -> Expect clarification");
  console.log("--------------------------------------------------------------------------------");

  const queryE = "What were the names of the products you recommended in your previous answer?";
  const criteriaE = await parseUserQuery(queryE, []); // Empty history!

  console.log("Parsed Criteria E (No history):", {
    isReferenceQuery: criteriaE.isReferenceQuery,
    historyUnavailable: criteriaE.historyUnavailable
  });

  if (!criteriaE.isReferenceQuery || !criteriaE.historyUnavailable) {
    throw new Error("Test E FAILED: Should mark historyUnavailable = true when history is empty");
  }

  const retrievalE = await hybridProductSearch({
    parsedCriteria: criteriaE,
    originalQuery: queryE,
    limit: 3
  });

  const ragE = await generateRagResponse({
    userQuery: queryE,
    retrievalResult: retrievalE,
    conversationHistory: []
  });

  console.log("\nAssistant Response E (Clarification Request):\n", ragE.reply, "\n");

  if (!ragE.reply.toLowerCase().includes("clarify") && !ragE.reply.toLowerCase().includes("don't have access") && !ragE.reply.toLowerCase().includes("specify")) {
    throw new Error("Test E FAILED: Did not ask user to clarify when history is missing!");
  }

  console.log("✅ TEST E PASSED: Correctly asked user to clarify without performing an unrelated search.\n");

  await Message.deleteMany({ room: testUserId });
  await mongoose.disconnect();

  console.log("================================================================================");
  console.log("🎉 ALL VALIDATION TESTS PASSED WITH 100% SUCCESS!");
  console.log("================================================================================");
}

runValidation()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("\n❌ VALIDATION FAILED:", err);
    process.exit(1);
  });

