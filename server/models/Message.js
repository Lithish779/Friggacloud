import mongoose from "mongoose";

const messageSchema = new mongoose.Schema({
  sender: {
    type: String, // User ID or 'Admin' or 'AI'
    required: true
  },
  receiver: {
    type: String, // 'Admin' or 'AI' or User ID
    required: true
  },
  senderName: String,
  message: {
    type: String,
    required: true
  },
  isAdmin: {
    type: Boolean,
    default: false
  },
  recommendations: [{
    id: { type: mongoose.Schema.Types.ObjectId, ref: "Product" },
    name: String,
    brand: String,
    price: Number,
    image: String,
    category: String,
    skinType: [String],
    fragranceFree: Boolean,
    isRecommended: { type: Boolean, default: true }
  }],
  meta: {
    targetCount: Number,
    recommendedIds: [String],
    allDisplayedIds: [String],
    isReferenceQuery: Boolean
  },
  timestamp: {
    type: Date,
    default: Date.now
  },
  room: {
    type: String,
    required: true // Usually the customer's userId
  }
});

const Message = mongoose.model("Message", messageSchema);
export default Message;
