import mongoose from "mongoose";
import dotenv from "dotenv";
import { parseUserQuery } from "../services/intentParser.js";
import { hybridProductSearch } from "../services/hybridRetriever.js";
import { generateRagResponse } from "../services/ragService.js";
import Product from "../models/Product.js";

dotenv.config();

async function runTest() {
  const testQuery = "Suggest a moisturizer for oily skin under ₹500 that doesn't contain fragrance.";
  console.log("=================================================");
  console.log("🧪 TESTING MARKETZEN HYBRID RAG SYSTEM");
  console.log("User Query:", testQuery);
  console.log("=================================================\n");

  // Step 1: Intent & Attribute Extraction
  console.log("▶ Step 1: Parsing query intent...");
  const parsedCriteria = await parseUserQuery(testQuery);
  console.log("Extracted Criteria:", JSON.stringify(parsedCriteria, null, 2));

  // Step 2: Database Connection & Hybrid Retrieval
  console.log("\n▶ Step 2: Connecting to MongoDB and executing Hybrid Retrieval...");
  let retrievalResult;
  try {
    await mongoose.connect(process.env.MONGO_URI);
    retrievalResult = await hybridProductSearch({
      parsedCriteria,
      originalQuery: testQuery,
      limit: 3
    });
  } catch (dbErr) {
    console.warn("MongoDB connection failed, running with simulation:", dbErr.message);
    retrievalResult = {
      products: [
        {
          name: "Aqua-Light Niacinamide Mattifying Gel Moisturizer",
          brand: "DermaZen",
          category: "Moisturizer",
          price: 449,
          skinType: ["Oily", "Combination"],
          ingredients: ["Niacinamide (5%)", "Hyaluronic Acid", "Aloe Vera", "Zinc PCA"],
          fragranceFree: true,
          description: "Ultra-light, 100% oil-free and fragrance-free water gel moisturizer."
        }
      ],
      isAlternative: false,
      parsedCriteria
    };
  }

  console.log(`Retrieved ${retrievalResult.products.length} matching products:`);
  retrievalResult.products.forEach((p, i) => {
    console.log(`  ${i + 1}. ${p.name} | ₹${p.price} | Fragrance-Free: ${p.fragranceFree} | Skin: ${(p.skinType || []).join("/")}`);
  });

  // Step 3: Grounded Augmented Generation
  console.log("\n▶ Step 3: Generating Grounded RAG Response from Gemini...");
  const ragResult = await generateRagResponse({
    userQuery: testQuery,
    retrievalResult
  });

  console.log("\n=================================================");
  console.log("💬 AI RESPONSE:");
  console.log("=================================================");
  console.log(ragResult.reply);
  console.log("=================================================\n");

  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

runTest()
  .then(() => {
    console.log("✅ Test completed successfully.");
    process.exit(0);
  })
  .catch((err) => {
    console.error("❌ Test encountered an error:", err);
    process.exit(1);
  });

