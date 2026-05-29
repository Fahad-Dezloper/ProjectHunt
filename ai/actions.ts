import { generateObject } from "ai";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { getEmbedding, embeddingToPgVector } from "@/lib/embedding";

/**
 * Generate project recommendations using RAG (Retrieval-Augmented Generation).
 * Performs semantic search over the Project table and feeds results to the LLM.
 */
export async function generateRecommendations({ prompt }: { prompt: string }) {
  // Step 1: Retrieve relevant projects via vector similarity search (RAG)
  let ragContext = "";
  try {
    const queryEmbedding = await getEmbedding(prompt);
    const queryVector = embeddingToPgVector(queryEmbedding);

    const similarProjects = await prisma.<
      Array<{ id: string; name: string; creatorName: string; description: string | null; websiteLink: string; similarity: number }>
    >
      SELECT id, name, "creatorName", description, "websiteLink",
             1 - (embedding <=> ::vector) AS similarity
      FROM "Project"
      WHERE embedding IS NOT NULL
      ORDER BY embedding <=> ::vector
      LIMIT 10
    ;

    if (similarProjects.length > 0) {
      ragContext =
        "\n\nRelevant projects from database (use these for recommendations):\n" +
        similarProjects
          .map(
            (p) =>
              -  by :  ()
          )
          .join("\n");
    }
  } catch (error) {
    console.warn("RAG retrieval failed, falling back to LLM-only:", error);
  }

  // Step 2: Augment the prompt with RAG context and generate structured recommendations
  const augmentedPrompt = ${prompt};

  const { object: recommendations } = await generateObject({
    model: geminiFlashModel,
    prompt: augmentedPrompt,
    schema: z.object({
      tools: z
        .array(
          z.object({
            name: z.string().describe("Tool/Project Name"),
            websiteLink: z.string().describe("Website Link"),
            creatorName: z.string().describe("Creator/Builder Name"),
            description: z.string().describe("Description of tool"),
          })
        )
        .length(5),
    }),
  });

  return recommendations.tools;
}

export { generateRecommendations as generateRecommendations };
