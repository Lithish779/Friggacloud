import mongoose from "mongoose";
import dotenv from "dotenv";
import Product from "../models/Product.js";
import { buildProductEmbeddingText, generateTextEmbedding } from "../services/embeddingService.js";

dotenv.config();

const skincareProducts = [
  {
    name: "Aqua-Light Niacinamide Mattifying Gel Moisturizer",
    brand: "DermaZen",
    category: "Moisturizer",
    price: 449,
    image: "https://images.unsplash.com/photo-1608248597359-528352618991?auto=format&fit=crop&w=600&q=80",
    description: "An ultra-light, 100% oil-free and fragrance-free water gel moisturizer. Absorbs in seconds, controls midday shine, and maintains skin barrier hydration without clogging pores.",
    skinType: ["Oily", "Combination"],
    ingredients: ["Niacinamide (5%)", "Hyaluronic Acid", "Aloe Vera Extract", "Zinc PCA", "Glycerin"],
    benefits: ["Oil Control", "Hydration", "Pore Minimizing", "Redness Reduction"],
    usage: "Smooth gently onto face and neck every morning and evening after cleansing.",
    fragranceFree: true,
    inStock: true,
    rating: 4.8,
    reviewCount: 142
  },
  {
    name: "Cica Soothing Barrier Gel-Cream",
    brand: "ZenLab Skincare",
    category: "Moisturizer",
    price: 489,
    image: "https://images.unsplash.com/photo-1620916566398-39f1143ab7be?auto=format&fit=crop&w=600&q=80",
    description: "Centella Asiatica calming gel formulated for sensitive and oily acne-prone skin. Clinically proven fragrance-free and hypoallergenic formula.",
    skinType: ["Oily", "Sensitive", "Combination"],
    ingredients: ["Centella Asiatica (Cica)", "Madecassoside", "Panthenol (Vitamin B5)", "Allantoin"],
    benefits: ["Soothes Irritation", "Barrier Repair", "Lightweight Moisture", "Anti-Inflammatory"],
    usage: "Apply a coin-sized amount to irritated or acne-prone areas twice daily.",
    fragranceFree: true,
    inStock: true,
    rating: 4.7,
    reviewCount: 98
  },
  {
    name: "Citrus Glow Fresh Gel Cream",
    brand: "GlowAura",
    category: "Moisturizer",
    price: 420,
    image: "https://images.unsplash.com/photo-1556228720-195a672e8a03?auto=format&fit=crop&w=600&q=80",
    description: "Refreshing citrus-infused lightweight daily moisturizer. Leaves a dewy radiant finish with an invigorating natural orange blossom scent.",
    skinType: ["Oily", "Normal"],
    ingredients: ["Vitamin C", "Orange Blossom Extract", "Glycerin", "Fragrance / Parfum"],
    benefits: ["Brightening", "Instant Glow", "Energizing Scent"],
    usage: "Massage into face each morning before sunscreen.",
    fragranceFree: false, // Intentionally contains fragrance to test exclusion filtering!
    inStock: true,
    rating: 4.3,
    reviewCount: 65
  },
  {
    name: "Luxury Silk-Velvet Peptide Cream",
    brand: "MarketZen Elite",
    category: "Moisturizer",
    price: 1299,
    image: "https://images.unsplash.com/photo-1598440947619-2c35fc9aa908?auto=format&fit=crop&w=600&q=80",
    description: "High-potency multi-peptide firming cream designed to revitalize fatigued skin. Oil-free, fragrance-free luxury formula.",
    skinType: ["Oily", "Combination", "Normal"],
    ingredients: ["Copper Peptides", "EGF", "Niacinamide", "Squalane"],
    benefits: ["Firming", "Pore Refining", "Collagen Support"],
    usage: "Smooth a small dollop across facial contours in upward motions.",
    fragranceFree: true,
    inStock: true,
    rating: 4.9,
    reviewCount: 210
  },
  {
    name: "Deep Hydration Barrier Balm",
    brand: "DermaZen",
    category: "Moisturizer",
    price: 480,
    image: "https://images.unsplash.com/photo-1571781926291-c477ebfd024b?auto=format&fit=crop&w=600&q=80",
    description: "Rich, intensive nourishing balm designed specifically for extremely dry, flaking skin. Restores lipids and strengthens damaged skin barriers.",
    skinType: ["Dry", "Sensitive"],
    ingredients: ["Ceramide NP", "Shea Butter", "Colloidal Oatmeal", "Vitamin E"],
    benefits: ["Deep Nourishment", "Flake Relief", "Barrier Restoration"],
    usage: "Warm a pea-sized amount between fingertips and press into dry zones.",
    fragranceFree: true,
    inStock: true,
    rating: 4.6,
    reviewCount: 88
  },
  {
    name: "Clear Pore 2% BHA Salicylic Acid Cleanser",
    brand: "DermaZen",
    category: "Cleanser",
    price: 399,
    image: "https://images.unsplash.com/photo-1556228722-d0b5de70d700?auto=format&fit=crop&w=600&q=80",
    description: "Gentle foaming gel cleanser with 2% Salicylic Acid to unclog pores and remove excess oil without stripping natural moisture. Fragrance-free.",
    skinType: ["Oily", "Combination"],
    ingredients: ["Salicylic Acid (2%)", "Tea Tree Extract", "Zinc Gluconate", "Glycerin"],
    benefits: ["Deep Cleansing", "Blackhead Removal", "Oil Regulation"],
    usage: "Massage onto damp skin for 60 seconds, then rinse thoroughly.",
    fragranceFree: true,
    inStock: true,
    rating: 4.7,
    reviewCount: 175
  },
  {
    name: "10% Niacinamide + Zinc Sebum Control Serum",
    brand: "ZenLab Skincare",
    category: "Serum",
    price: 499,
    image: "https://images.unsplash.com/photo-1620916566398-39f1143ab7be?auto=format&fit=crop&w=600&q=80",
    description: "High-strength clinical vitamin and mineral blemish formula. Reduces the appearance of blemishes, balances sebum activity, and tightens pores. Fragrance-free.",
    skinType: ["Oily", "Combination"],
    ingredients: ["Niacinamide (10%)", "Zinc PCA (1%)", "Tamarindus Indica Seed Gum", "Glycerin"],
    benefits: ["Sebum Control", "Blemish Clearing", "Texture Smoothing"],
    usage: "Apply 2-3 drops to clean face AM and PM before heavier moisturizers.",
    fragranceFree: true,
    inStock: true,
    rating: 4.8,
    reviewCount: 310
  },
  {
    name: "Invisible Water SPF 50+ Sun Gel",
    brand: "DermaZen",
    category: "Sunscreen",
    price: 499,
    image: "https://images.unsplash.com/photo-1567928815104-b7980ee5032e?auto=format&fit=crop&w=600&q=80",
    description: "Zero white-cast, ultralight matte gel sunscreen formulated for oily Indian skin. Protects against UVA, UVB, and blue light without grease. Fragrance-free.",
    skinType: ["Oily", "Combination", "Normal"],
    ingredients: ["Tinosorb M", "Uvinul A Plus", "Hyaluronic Acid", "Niacinamide"],
    benefits: ["Broad Spectrum SPF 50", "Matte Finish", "Zero White Cast"],
    usage: "Apply generously as the final step in your morning skincare routine.",
    fragranceFree: true,
    inStock: true,
    rating: 4.9,
    reviewCount: 420
  }
];

export async function seedSkincareCatalog() {
  try {
    const mongoUri = process.env.MONGO_URI;
    if (!mongoUri) {
      throw new Error("MONGO_URI not configured in server/.env");
    }

    console.log("Connecting to MongoDB for skincare seeding...");
    await mongoose.connect(mongoUri);
    console.log("Connected successfully.");

    let insertedCount = 0;
    let updatedCount = 0;

    for (const prodData of skincareProducts) {
      let existing = await Product.findOne({ name: prodData.name });

      // Generate embedding using Gemini text-embedding-004
      let embedding = null;
      try {
        const textToEmbed = buildProductEmbeddingText(prodData);
        embedding = await generateTextEmbedding(textToEmbed);
        console.log(`Generated embedding for: "${prodData.name}" (${embedding.length} dims)`);
      } catch (err) {
        console.warn(`Could not generate embedding for "${prodData.name}":`, err.message);
      }

      const productPayload = {
        ...prodData,
        ...(embedding ? { embedding, embeddingUpdatedAt: new Date() } : {})
      };

      if (existing) {
        await Product.updateOne({ _id: existing._id }, { $set: productPayload });
        updatedCount++;
      } else {
        await Product.create(productPayload);
        insertedCount++;
      }
    }

    console.log(`Skincare catalog sync complete! Inserted: ${insertedCount}, Updated: ${updatedCount}`);
    await mongoose.disconnect();
    return { insertedCount, updatedCount };
  } catch (error) {
    console.error("Seeding failed:", error);
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    throw error;
  }
}

// Direct invocation check
if (process.argv[1]?.endsWith("seedSkincareProducts.js")) {
  seedSkincareCatalog()
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
}

