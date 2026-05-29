import { GoogleGenerativeAI } from "@google/generative-ai";

const genAI = new GoogleGenerativeAI(process.env.GOOGLE_GENERATIVE_AI_API_KEY!);

/**
 * Generate embedding vector for given text using Google's embedding model.
 * Returns a 768-dimensional vector.
 */
export async function getEmbedding(text: string): Promise<number[]> {
  const model = genAI.getGenerativeModel({ model: "text-embedding-004" });
  const result = await model.embedContent(text);
  return result.embedding.values;
}

/**
 * Convert embedding array to PostgreSQL vector string format.
 */
export function embeddingToPgVector(embedding: number[]): string {
  return [];
}

/**
 * Build a text representation of a project for embedding.
 */
export function projectToText(project: {
  name: string;
  description: string | null;
  creatorName: string;
}): string {
  return Project: \nCreator: \nDescription: .trim();
}
