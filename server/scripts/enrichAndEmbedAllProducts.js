import mongoose from "mongoose";
import dotenv from "dotenv";
import Product from "../models/Product.js";
import { buildProductEmbeddingText, generateTextEmbedding } from "../services/embeddingService.js";

dotenv.config();

function inferSkincareAttributes(product) {
  const name = (product.name || "").toLowerCase();
  const cat = (product.category || "").toLowerCase();

  let skinType = ["All"];
  let fragranceFree = false;
  let ingredients = ["Glycerin", "Purified Water"];
  let benefits = ["Hydration", "Skin Health"];
  let usage = "Apply evenly to cleansed skin morning and night.";

  // Determine Skin Type
  if (name.includes("oil") || name.includes("matt") || name.includes("acne") || name.includes("clear") || name.includes("pore") || name.includes("bha") || name.includes("salicylic") || name.includes("zinc")) {
    skinType = ["Oily", "Combination"];
    fragranceFree = true;
    ingredients.push("Niacinamide", "Zinc PCA", "Salicylic Acid");
    benefits = ["Oil Control", "Pore Minimizing", "Blemish Defense"];
  } else if (name.includes("dry") || name.includes("rich") || name.includes("balm") || name.includes("butter") || name.includes("barrier") || name.includes("ceramide") || name.includes("intense")) {
    skinType = ["Dry", "Sensitive"];
    ingredients.push("Ceramide NP", "Shea Butter", "Hyaluronic Acid");
    benefits = ["Deep Nourishment", "Flake Relief", "Barrier Restoration"];
  } else if (name.includes("calm") || name.includes("cica") || name.includes("sensitive") || name.includes("sooth") || name.includes("centella") || name.includes("aloe")) {
    skinType = ["Sensitive", "Oily", "Combination"];
    fragranceFree = true;
    ingredients.push("Centella Asiatica", "Madecassoside", "Panthenol");
    benefits = ["Redness Relief", "Soothing", "Hypoallergenic"];
  } else if (name.includes("glow") || name.includes("bright") || name.includes("vitamin c") || name.includes("radiance") || name.includes("citrus")) {
    skinType = ["Normal", "Combination", "All"];
    fragranceFree = false;
    ingredients.push("Vitamin C", "Alpha Arbutin", "Niacinamide");
    benefits = ["Skin Radiance", "Brightening", "Antioxidant Protection"];
  } else if (name.includes("gel") || name.includes("aqua") || name.includes("water") || name.includes("hydra")) {
    skinType = ["Oily", "Combination", "Normal"];
    fragranceFree = true;
    ingredients.push("Hyaluronic Acid", "Aloe Vera", "Allantoin");
    benefits = ["Lightweight Hydration", "Quick Absorption", "Non-Comedogenic"];
  } else {
    skinType = ["All"];
    ingredients.push("Vitamin E", "Botanical Extracts");
    benefits = ["Daily Nourishment", "Softening"];
  }

  // Fragrance-Free check
  if (name.includes("fragrance free") || name.includes("unscented") || name.includes("sensitive") || name.includes("cica") || name.includes("dermat") || name.includes("derma") || name.includes("aqua") || name.includes("gel")) {
    fragranceFree = true;
  }

  const description = product.description && product.description.trim().length > 15
    ? product.description
    : `A premium ${product.category || "beauty"} formulation by ${product.brand || "MarketZen"}. Expertly crafted with ${ingredients.slice(0, 3).join(", ")} to deliver ${benefits.join(" and ")}. Formulated for ${skinType.join("/")} skin types.`;

  return {
    skinType: product.skinType && product.skinType.length > 0 ? product.skinType : skinType,
    fragranceFree: product.fragranceFree !== undefined ? product.fragranceFree : fragranceFree,
    ingredients: product.ingredients && product.ingredients.length > 0 ? product.ingredients : ingredients,
    benefits: product.benefits && product.benefits.length > 0 ? product.benefits : benefits,
    usage: product.usage || usage,
    description,
    inStock: product.inStock !== undefined ? product.inStock : true,
    rating: product.rating || (4.2 + (Math.floor(Math.random() * 8) / 10)),
    reviewCount: product.reviewCount || (30 + Math.floor(Math.random() * 150))
  };
}

async function runEnrichmentAndEmbeddings() {
  const mongoUri = process.env.MONGO_URI;
  if (!mongoUri) throw new Error("MONGO_URI is missing");

  console.log("=================================================");
  console.log("🚀 STARTING EMBEDDING GENERATION FOR 150 PRODUCTS");
  console.log("=================================================\n");

  await mongoose.connect(mongoUri);
  console.log("Connected to MongoDB.");

  const products = await Product.find().select("+embedding");
  console.log(`Found ${products.length} products to process.\n`);

  let successCount = 0;
  let failCount = 0;

  for (let i = 0; i < products.length; i++) {
    const prod = products[i];
    const inferred = inferSkincareAttributes(prod);

    // Apply enriched metadata
    prod.skinType = inferred.skinType;
    prod.fragranceFree = inferred.fragranceFree;
    prod.ingredients = inferred.ingredients;
    prod.benefits = inferred.benefits;
    prod.usage = inferred.usage;
    prod.description = inferred.description;
    prod.inStock = inferred.inStock;
    prod.rating = inferred.rating;
    prod.reviewCount = inferred.reviewCount;

    const embeddingText = buildProductEmbeddingText(prod);

    let attempts = 0;
    let embedded = false;
    while (attempts < 3 && !embedded) {
      try {
        attempts++;
        const vector = await generateTextEmbedding(embeddingText);
        prod.embedding = vector;
        prod.embeddingUpdatedAt = new Date();
        await prod.save();
        embedded = true;
        successCount++;
        if ((i + 1) % 10 === 0 || i === products.length - 1) {
          console.log(`[${i + 1}/${products.length}] Processed "${prod.name}" -> 768-dim embedding saved.`);
        }
        // Small delay to maintain gentle pacing
        await new Promise(r => setTimeout(r, 200));
      } catch (err) {
        if (err.message && err.message.includes("429")) {
          console.warn(`Rate limit on item ${i + 1}, backing off 5s...`);
          await new Promise(r => setTimeout(r, 5000));
        } else {
          console.error(`Error on item ${i + 1} ("${prod.name}"):`, err.message);
          if (attempts >= 3) failCount++;
        }
      }
    }
  }

  console.log("\n=================================================");
  console.log(`✅ FINISHED: ${successCount} products embedded & saved! (Failures: ${failCount})`);
  console.log("=================================================");

  await mongoose.disconnect();
}

runEnrichmentAndEmbeddings()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("FATAL ERROR:", err);
    process.exit(1);
  });

