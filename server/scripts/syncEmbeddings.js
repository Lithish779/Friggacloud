import mongoose from "mongoose";
import dotenv from "dotenv";
import Product from "../models/Product.js";
import { buildProductEmbeddingText, generateTextEmbedding } from "../services/embeddingService.js";

dotenv.config();

/**
 * Iterates through all products in MongoDB and generates embeddings for those that need it.
 */
export async function syncCatalogEmbeddings({ forceAll = false } = {}) {
  try {
    const mongoUri = process.env.MONGO_URI;
    if (!mongoUri) throw new Error("MONGO_URI not configured in server/.env");

    console.log("Connecting to MongoDB for embedding sync...");
    await mongoose.connect(mongoUri);

    const query = forceAll ? {} : {
      $or: [
        { embedding: { $exists: false } },
        { embedding: { $size: 0 } },
        { embeddingUpdatedAt: { $exists: false } }
      ]
    };

    const productsToSync = await Product.find(query).select("+embedding");
    console.log(`Found ${productsToSync.length} products needing vector embeddings.`);

    let successCount = 0;
    let failCount = 0;

    for (let i = 0; i < productsToSync.length; i++) {
      const prod = productsToSync[i];
      try {
        console.log(`[${i + 1}/${productsToSync.length}] Generating embedding for: "${prod.name}"...`);
        const textToEmbed = buildProductEmbeddingText(prod);
        const embedding = await generateTextEmbedding(textToEmbed);

        await Product.updateOne(
          { _id: prod._id },
          {
            $set: {
              embedding: embedding,
              embeddingUpdatedAt: new Date()
            }
          }
        );
        successCount++;
        // Small delay to prevent API quota spikes
        await new Promise(resolve => setTimeout(resolve, 300));
      } catch (err) {
        console.error(`Failed embedding for "${prod.name}":`, err.message);
        failCount++;
      }
    }

    console.log(`Embedding sync complete! Success: ${successCount}, Failures: ${failCount}`);
    await mongoose.disconnect();
    return { successCount, failCount };
  } catch (error) {
    console.error("Embedding sync error:", error);
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    throw error;
  }
}

if (process.argv[1]?.endsWith("syncEmbeddings.js")) {
  const forceAll = process.argv.includes("--force");
  syncCatalogEmbeddings({ forceAll })
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
}

