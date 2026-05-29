import { NextRequest, NextResponse } from "next/server";
import { ragSearch } from "@/lib/rag";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const query = searchParams.get("q");
  const limit = parseInt(searchParams.get("limit") ?? "10", 10);

  if (!query) {
    return NextResponse.json({ error: "Missing query parameter ?q=" }, { status: 400 });
  }

  try {
    const results = await ragSearch(query, limit);
    return NextResponse.json({ results });
  } catch (error) {
    console.error("RAG search error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
