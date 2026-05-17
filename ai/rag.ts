/**
 * RAG (Retrieval Augmented Generation) module for ProjectHunt.
 *
 * Enhances AI recommendations by retrieving relevant projects from the database
 * and injecting them as context into LLM prompts.
 *
 * Usage:
 *   const context = await retrieveRelevantContext(query);
 *   // Use context.projectContext in your prompt
 */

import { embed, embedMany } from "ai";
import { google } from "@ai-sdk/google";

// In-memory project cache with embeddings
let projectCache: Array<{
  id: string;
  name: string;
  creatorName: string;
  websiteLink: string;
  description: string;
  embedding: number[];
}> = [];
let cacheInitialized = false;

const EMBEDDING_MODEL = google.textEmbeddingModel("text-embedding-004");
const SIMILARITY_THRESHOLD = 0.5;
const MAX_RESULTS = 10;

/**
 * Compute cosine similarity between two vectors.
 */
function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length) return 0;
  let dot = 0, magA = 0, magB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  const mag = Math.sqrt(magA) * Math.sqrt(magB);
  return mag === 0 ? 0 : dot / mag;
}

/**
 * Fetch projects from the database and generate embeddings.
 */
async function refreshProjectCache(): Promise<void> {
  try {
    const { PrismaClient } = await import("@prisma/client");
    const prisma = new PrismaClient();
    const projects = await prisma.project.findMany({
      take: 500,
      orderBy: { createdAt: "desc" },
    });

    const texts = projects.map(
      (p: { name: string; description: string | null }) =>
        `${p.name}: ${p.description || "No description"}`
    );

    const { embeddings } = await embedMany({
      model: EMBEDDING_MODEL,
      values: texts,
    });

    projectCache = projects.map(
      (
        p: { id: string; name: string; creatorName: string; websiteLink: string; description: string | null },
        i: number
      ) => ({
        id: p.id,
        name: p.name,
        creatorName: p.creatorName,
        websiteLink: p.websiteLink,
        description: p.description || "",
        embedding: embeddings[i] as unknown as number[],
      })
    );

    await prisma.$disconnect();
    cacheInitialized = true;
  } catch (error) {
    console.error("RAG: Failed to refresh project cache:", error);
  }
}

/**
 * Search for projects similar to the given query.
 */
async function searchProjects(query: string, topK = 5) {
  if (!cacheInitialized) {
    await refreshProjectCache();
  }

  const { embedding } = await embed({
    model: EMBEDDING_MODEL,
    value: query,
  });

  const results = projectCache
    .map((p) => ({
      ...p,
      similarity: cosineSimilarity(
        embedding as unknown as number[],
        p.embedding
      ),
    }))
    .filter((p) => p.similarity >= SIMILARITY_THRESHOLD)
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, topK);

  return results.map(({ embedding: _, ...rest }) => rest);
}

/**
 * Retrieve RAG context for a user query.
 * Call this in the chat API to augment prompts with relevant project data.
 */
export async function retrieveRelevantContext(query: string) {
  try {
    const projects = await searchProjects(query);
    return {
      projectContext:
        projects.length > 0
          ? `Relevant projects from our database:\n${projects
              .map(
                (p, i) =>
                  `${i + 1}. ${p.name} by ${p.creatorName} - ${p.description} (${p.websiteLink})`
              )
              .join("\n")}`
          : "",
      projects,
    };
  } catch (error) {
    console.error("RAG: Retrieval error:", error);
    return { projectContext: "", projects: [] };
  }
}

/**
 * Initialize the cache on module load (lazy).
 */
export async function ensureCacheInitialized(): Promise<void> {
  if (!cacheInitialized) {
    await refreshProjectCache();
  }
}
