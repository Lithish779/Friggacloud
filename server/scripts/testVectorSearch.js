import mongoose from "mongoose";
import dotenv from "dotenv";
import { generateTextEmbedding } from "../services/embeddingService.js";
import Product from "../models/Product.js";

dotenv.config();

async function testAtlasVectorSearch() {
  console.log("=================================================");
  console.log("🔍 TESTING MONGODB ATLAS $vectorSearch DIRECTLY");
  console.log("=================================================\n");

  await mongoose.connect(process.env.MONGO_URI);
  console.log("Connected to MongoDB Atlas.");

  const queryText = "lightweight oil free moisturizer for oily skin";
  console.log(`Generating 768-dim embedding for: "${queryText}"...`);
  const queryEmbedding = await generateTextEmbedding(queryText);
  console.log(`Embedding generated successfully (${queryEmbedding.length} dims).`);

  console.log("\nExecuting $vectorSearch pipeline on 'vector_index'...");
  const pipeline = [
    {
      $vectorSearch: {
        index: "vector_index",
        path: "embedding",
        queryVector: queryEmbedding,
        numCandidates: 40,
        limit: 5,
        filter: {
          $and: [
            { price: { $lte: 500 } },
            { skinType: { $in: ["Oily", "All"] } },
            { fragranceFree: true }
          ]
        }
      }
    },
    {
      $project: {
        name: 1,
        brand: 1,
        category: 1,
        price: 1,
        skinType: 1,
        ingredients: 1,
        fragranceFree: 1,
        score: { $meta: "vectorSearchScore" }
      }
    }
  ];

  try {
    const results = await Product.aggregate(pipeline);
    console.log(`\n🎉 $vectorSearch SUCCESS! Retrieved ${results.length} matches:\n`);
    results.forEach((r, i) => {
      console.log(`[${i + 1}] ${r.name} (${r.brand})`);
      console.log(`    Price: ₹${r.price} | Score: ${r.score?.toFixed(4)} | Fragrance-Free: ${r.fragranceFree}`);
      console.log(`    Skin Types: ${(r.skinType || []).join(", ")}`);
      console.log(`    Key Ingredients: ${(r.ingredients || []).slice(0, 4).join(", ")}\n`);
    });
  } catch (err) {
    console.error("❌ $vectorSearch error:", err.message);
    if (err.message.includes("Index not found")) {
      console.log("Note: Make sure your Atlas Vector Search index is named exactly 'vector_index'.");
    }
  }

  await mongoose.disconnect();
}

testAtlasVectorSearch()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Test error:", err);
    process.exit(1);
  });

