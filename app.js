const express = require("express");
const app = express();
const mongoose = require("mongoose");
const path = require("path");
const methodOverride = require("method-override");
const ejsMate = require("ejs-mate");
const session = require("express-session");
const flash = require("connect-flash");
const passport = require("passport");
const LocalStrategy = require("passport-local");

// Load .env
if (process.env.NODE_ENV !== "production") {
  require("dotenv").config();
}

// Models
const Listing = require("./models/listing.js");
const User = require("./models/user.js");

// ====== MIDDLEWARE ======
app.engine("ejs", ejsMate);
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));
app.use(express.urlencoded({ extended: true }));
app.use(methodOverride("_method"));
app.use(express.static(path.join(__dirname, "public")));

// ====== SESSION ======
const sessionOptions = {
  secret: process.env.SESSION_SECRET || "mysupersecretcode",
  resave: false,
  saveUninitialized: true,
  cookie: {
    httpOnly: true,
    maxAge: 1000 * 60 * 60 * 24 * 7, // 7 days
  },
};

app.use(session(sessionOptions));
app.use(flash());

// ====== PASSPORT ======
app.use(passport.initialize());
app.use(passport.session());
passport.use(new LocalStrategy(User.authenticate()));
passport.serializeUser(User.serializeUser());
passport.deserializeUser(User.deserializeUser());

// ====== GLOBAL VARIABLES (available in all EJS templates) ======
app.use((req, res, next) => {
  res.locals.currUser = req.user || null;
  res.locals.success = req.flash("success");
  res.locals.error = req.flash("error");
  next();
});

// ====== DATABASE CONNECTION ======
const MONGO_URL =
  process.env.MONGO_URL || "mongodb://127.0.0.1:27017/wanderlust";

mongoose
  .connect(MONGO_URL)
  .then(() => console.log("✅ Connected to MongoDB"))
  .catch((err) => console.log("❌ MongoDB Error:", err));

// ====== HELPER: Check if Logged In ======
const isLoggedIn = (req, res, next) => {
  if (!req.isAuthenticated()) {
    req.session.redirectUrl = req.originalUrl;
    req.flash("error", "You must be logged in!");
    return res.redirect("/login");
  }
  next();
};

// ====== HELPER: Check if Owner ======
const isOwner = async (req, res, next) => {
  const { id } = req.params;
  const listing = await Listing.findById(id);
  if (!listing.owner || !listing.owner.equals(req.user._id)) {
    req.flash("error", "You don't have permission to do that!");
    return res.redirect(`/listings/${id}`);
  }
  next();
};

const DEFAULT_IMAGE =
  "https://images.pexels.com/photos/106399/pexels-photo-106399.jpeg?auto=compress&w=800";

// ==========================================
//           AUTH ROUTES
// ==========================================

// SIGNUP — Show Form
app.get("/signup", (req, res) => {
  res.render("users/signup.ejs");
});

// SIGNUP — Create User
app.post("/signup", async (req, res) => {
  try {
    const { username, email, password } = req.body;
    const newUser = new User({ email, username });
    const registeredUser = await User.register(newUser, password);

    // Auto login after signup
    req.login(registeredUser, (err) => {
      if (err) {
        console.log(err);
        return res.redirect("/signup");
      }
      req.flash("success", "Welcome to Wanderlust! 🎉");
      res.redirect("/listings");
    });
  } catch (err) {
    req.flash("error", err.message);
    res.redirect("/signup");
  }
});

// LOGIN — Show Form
app.get("/login", (req, res) => {
  res.render("users/login.ejs");
});

// LOGIN — Authenticate User
app.post(
  "/login",
  passport.authenticate("local", {
    failureRedirect: "/login",
    failureFlash: true,
  }),
  (req, res) => {
    req.flash("success", "Welcome back! 👋");
    const redirectUrl = req.session.redirectUrl || "/listings";
    delete req.session.redirectUrl;
    res.redirect(redirectUrl);
  }
);

// LOGOUT
app.post("/logout", (req, res, next) => {
  req.logout((err) => {
    if (err) {
      return next(err);
    }
    req.flash("success", "Logged out successfully! 👋");
    res.redirect("/listings");
  });
});

// ==========================================
//           LISTING ROUTES
// ==========================================

// INDEX — Show All Listings (Anyone can view)
app.get("/listings", async (req, res) => {
  try {
    const allListings = await Listing.find({}).lean();
    res.render("listings/index.ejs", { allListings });
  } catch (err) {
    console.log("❌ Error:", err.message);
    res.send("Something went wrong!");
  }
});

// NEW — Show Create Form (Must be logged in)
app.get("/listings/new", isLoggedIn, (req, res) => {
  res.render("listings/new.ejs");
});

// SHOW — Show Single Listing (Anyone can view)
app.get("/listings/:id", async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.redirect("/listings");
    }
    const listing = await Listing.findById(id).populate("owner");
    if (!listing) {
      req.flash("error", "Listing not found!");
      return res.redirect("/listings");
    }
    res.render("listings/show.ejs", { listing });
  } catch (err) {
    console.log("❌ Error:", err.message);
    res.redirect("/listings");
  }
});

// CREATE — Save New Listing (Must be logged in)
app.post("/listings", isLoggedIn, async (req, res) => {
  try {
    const newListing = new Listing(req.body.listing);
    if (!newListing.image || !newListing.image.url || newListing.image.url === "") {
      newListing.image = { url: DEFAULT_IMAGE };
    }
    newListing.owner = req.user._id;
    await newListing.save();
    req.flash("success", "New listing created! 🎉");
    res.redirect("/listings");
  } catch (err) {
    console.log("❌ Error:", err.message);
    req.flash("error", "Failed to create listing!");
    res.redirect("/listings/new");
  }
});

// EDIT — Show Edit Form (Must be logged in + Owner)
app.get("/listings/:id/edit", isLoggedIn, async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.redirect("/listings");
    }
    const listing = await Listing.findById(id);
    if (!listing) {
      req.flash("error", "Listing not found!");
      return res.redirect("/listings");
    }
    if (!listing.owner || !listing.owner.equals(req.user._id)) {
      req.flash("error", "You don't have permission to edit this!");
      return res.redirect(`/listings/${id}`);
    }
    res.render("listings/edit.ejs", { listing });
  } catch (err) {
    console.log("❌ Error:", err.message);
    res.redirect("/listings");
  }
});

// UPDATE — Update Listing (Must be logged in + Owner)
app.put("/listings/:id", isLoggedIn, isOwner, async (req, res) => {
  try {
    const { id } = req.params;
    const updatedData = req.body.listing;
    if (!updatedData.image || !updatedData.image.url || updatedData.image.url === "") {
      updatedData.image = { url: DEFAULT_IMAGE };
    }
    await Listing.findByIdAndUpdate(id, updatedData);
    req.flash("success", "Listing updated! ✅");
    res.redirect(`/listings/${id}`);
  } catch (err) {
    console.log("❌ Error:", err.message);
    res.redirect("/listings");
  }
});

// DELETE — Delete Listing (Must be logged in + Owner)
app.delete("/listings/:id", isLoggedIn, isOwner, async (req, res) => {
  try {
    const { id } = req.params;
    await Listing.findByIdAndDelete(id);
    req.flash("success", "Listing deleted! 🗑️");
    res.redirect("/listings");
  } catch (err) {
    console.log("❌ Error:", err.message);
    res.redirect("/listings");
  }
});

// Root route
app.get("/", (req, res) => {
  res.redirect("/listings");
});

// 404 Page
app.use((req, res) => {
  res.status(404).send("<h1>404 - Page Not Found! 😢</h1>");
});

// ====== START SERVER ======
const PORT = process.env.PORT || 8080;
app.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
});