import { app } from "../server/index.js";

// Vercel maps this function to POST /api/analyze.
// The shared Express app contains the route and is not started as a listener on Vercel.
export default app;
