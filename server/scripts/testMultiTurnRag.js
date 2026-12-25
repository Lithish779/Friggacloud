import mongoose from "mongoose";
import dotenv from "dotenv";
import { parseUserQuery } from "../services/intentParser.js";
import { hybridProductSearch } from "../services/hybridRetriever.js";
import { generateRagResponse } from "../services/ragService.js";

dotenv.config();

async function testMultiTurn() {
  await mongoose.connect(process.env.MONGO_URI);
  console.log("Connected to MongoDB.");

  // Turn 1
  const turn1Query = "Suggest a moisturizer for oily skin under ₹500 that doesn't contain fragrance.";
  console.log("\n=================== TURN 1 ===================");
  console.log("Customer:", turn1Query);

  const criteria1 = await parseUserQuery(turn1Query, []);
  const result1 = await hybridProductSearch({ parsedCriteria: criteria1, originalQuery: turn1Query, limit: 2 });
  const rag1 = await generateRagResponse({ userQuery: turn1Query, retrievalResult: result1, conversationHistory: [] });

  console.log("Assistant Reply:\n", rag1.reply);

  // Conversation history for Turn 2
  const history = [
    { role: "user", content: turn1Query },
    { role: "assistant", content: rag1.reply }
  ];

  // Turn 2
  const turn2Query = "Show me the exact MongoDB product IDs, names, brands, prices, skinType values and fragranceFree values of the products you just recommended. Do not invent any missing information.";
  console.log("\n=================== TURN 2 ===================");
  console.log("Customer:", turn2Query);

  const criteria2 = await parseUserQuery(turn2Query, history);
  console.log("Turn 2 Extracted Criteria:", JSON.stringify(criteria2, null, 2));

  const result2 = await hybridProductSearch({ parsedCriteria: criteria2, originalQuery: turn2Query, limit: 2 });
  console.log(`Retrieved ${result2.products.length} products for Turn 2.`);
  result2.products.forEach(p => console.log(` - ID: ${p._id} | ${p.name}`));

  const rag2 = await generateRagResponse({ userQuery: turn2Query, retrievalResult: result2, conversationHistory: history });
  console.log("\nAssistant Reply Turn 2:\n", rag2.reply);

  await mongoose.disconnect();
}

testMultiTurn()
  .then(() => process.exit(0))
  .catch(err => {
    console.error(err);
    process.exit(1);
  });

