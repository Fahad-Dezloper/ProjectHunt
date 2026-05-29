import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getEmbedding, embeddingToPgVector } from "@/lib/embedding";

/**
 * Recommend projects similar to a given project (by ID) using RAG.
 */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const projectId = searchParams.get("projectId");
  const limit = parseInt(searchParams.get("limit") ?? "5", 10);

  if (!projectId) {
    return NextResponse.json({ error: "Missing query parameter ?projectId=" }, { status: 400 });
  }

  try {
    // Fetch the source project's embedding
    const project = await prisma.project.findUnique({
      where: { id: projectId },
    });

    if (!project || !project.embedding) {
      return NextResponse.json(
        { error: "Project not found or embedding not generated yet" },
        { status: 404 }
      );
    }

    // Use the stored embedding directly for similarity search
    const results = await prisma.<
      Array<typeof project & { similarity: number }>
    >
      SELECT *,
             1 - (embedding <=> embedding::vector) AS similarity
      FROM "Project"
      WHERE id != 
        AND embedding IS NOT NULL
      ORDER BY embedding <=> embedding::vector
      LIMIT 
    ;

    return NextResponse.json({ results });
  } catch (error) {
    console.error("RAG recommend error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

/**
 * Trigger embedding generation for a project (or all projects).
 */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const { projectId } = body;

  try {
    if (projectId) {
      // Generate embedding for single project
      const { updateProjectEmbedding } = await import("@/lib/rag");
      await updateProjectEmbedding(projectId);
      return NextResponse.json({ success: true, projectId });
    } else {
      // Rebuild all missing embeddings
      const { rebuildAllEmbeddings } = await import("@/lib/rag");
      const count = await rebuildAllEmbeddings();
      return NextResponse.json({ success: true, count });
    }
  } catch (error) {
    console.error("Embedding generation error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
