import { generateObject } from "ai";
import { z } from "zod";

import { geminiFlashModel } from ".";

type ProjectRagContext = {
  name: string;
  websiteLink: string;
  creatorName: string;
  description: string | null;
};

function buildProjectRagPrompt(prompt: string, contextProjects: ProjectRagContext[] = []) {
  if (contextProjects.length === 0) return prompt;

  const projectContext = contextProjects
    .map((project, index) => {
      return [
        `${index + 1}. ${project.name}`,
        `Website: ${project.websiteLink}`,
        `Creator: ${project.creatorName}`,
        `Description: ${project.description ?? "No description provided"}`,
      ].join("\n");
    })
    .join("\n\n");

  return `
User request:
${prompt}

Retrieved project context from the user's saved Project Hunt database:
${projectContext}

Use the retrieved project context as the primary source for recommendations.
Prioritize projects that match the user's request, preserve their exact website links,
and only add outside recommendations if the retrieved context is insufficient.
`;
}

export async function generateRecommendations({ prompt, contextProjects = [] }: { prompt: string; contextProjects?: ProjectRagContext[] }) {
  const { object: recommendations } = await generateObject({
    model: geminiFlashModel,
    prompt: buildProjectRagPrompt(prompt, contextProjects),
    schema: z.object({
      tools: z.array(
        z.object({
          name: z.string().describe("Tool/Project Name"),
          websiteLink: z.string().describe("Website Link"),
          creatorName: z.string().describe("Creator/Builder Name"),
          description: z.string().describe("Description of tool")
        })
      ).length(5),
    }),
  });

  return recommendations.tools;
}
