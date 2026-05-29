import { PrismaClient, Project } from "@prisma/client";
import { getEmbedding, embeddingToPgVector, projectToText } from "./embedding";

const prisma = new PrismaClient();

export interface RAGSearchResult {
  project: Project;
  similarity: number;
}

/**
 * Perform semantic search over projects using cosine similarity on embeddings.
 * Requires pgvector extension enabled on the database.
 */
export async function ragSearch(
  query: string,
  limit: number = 10
): Promise<RAGSearchResult[]> {
  const queryEmbedding = await getEmbedding(query);
  const queryVector = embeddingToPgVector(queryEmbedding);

  // Use cosine similarity via pgvector <=> operator
  const results = await prisma.<Array<Project & { similarity: number }>>
    SELECT *,
           1 - (embedding <=> ::vector) AS similarity
    FROM "Project"
    WHERE embedding IS NOT NULL
    ORDER BY embedding <=> ::vector
    LIMIT 
  ;

  return results.map((r) => ({
    project: r,
    similarity: r.similarity,
  }));
}

/**
 * Generate and store embedding for a project.
 */
export async function updateProjectEmbedding(projectId: string): Promise<void> {
  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (!project) return;

  const text = projectToText(project);
  const embedding = await getEmbedding(text);
  const vector = embeddingToPgVector(embedding);

  await prisma.
    UPDATE "Project"
    SET embedding = ::vector
    WHERE id = 
  ;
}

/**
 * Rebuild embeddings for all projects that don't have one yet.
 */
export async function rebuildAllEmbeddings(): Promise<number> {
  const projects = await prisma.project.findMany({
    where: { embedding: null },
  });

  for (const project of projects) {
    await updateProjectEmbedding(project.id);
  }

  return projects.length;
}

export default prisma;
