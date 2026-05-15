import Groq from 'groq-sdk';

const apiKey = import.meta.env.VITE_GROQ_API_KEY;

// Initialize the Groq API client only if the key is available
let groqClient: Groq | null = null;
if (apiKey) {
  // Dangerously allow browser access to avoid proxy setup for this frontend-only app
  groqClient = new Groq({ apiKey, dangerouslyAllowBrowser: true });
}

export const getGroqClient = () => {
  if (!groqClient) {
    console.warn("Groq API key is missing. Please set VITE_GROQ_API_KEY in your .env file.");
  }
  return groqClient;
};

// Default fast model
export const DEFAULT_GROQ_MODEL = "llama-3.1-8b-instant";
// Alternatively: "llama3-70b-8192" or "mixtral-8x7b-32768"
