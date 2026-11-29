// Vercel Serverless Function entry. Saare /api/* requests yahin aate hain (vercel.json ke rewrites se).
import { createApp } from '../server/app.js';

// Demo data Vercel par tabhi seed hoga jab env mein SEED_DEMO_DATA=true ho.
const app = createApp({ seedOnFirstRequest: process.env.SEED_DEMO_DATA === 'true' });

export default app;
