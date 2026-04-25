const mongoose = require("mongoose");
const Schema = mongoose.Schema;
const passportLocalMongoose = require("passport-local-mongoose");

console.log("passport-local-mongoose type:", typeof passportLocalMongoose);

const userSchema = new Schema({
  email: {
    type: String,
    required: true,
    unique: true,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

// Check if it's a function or has a default export
if (typeof passportLocalMongoose === "function") {
  userSchema.plugin(passportLocalMongoose);
} else if (typeof passportLocalMongoose.default === "function") {
  userSchema.plugin(passportLocalMongoose.default);
} else {
  console.log("Keys:", Object.keys(passportLocalMongoose));
}

const User = mongoose.model("User", userSchema);
module.exports = User;