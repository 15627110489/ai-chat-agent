export interface ContextBuildInput {
  sessionId: string;
  projectId?: string | null;
  temporaryChat?: boolean;
  systemPrompt: string;
  studyMode: boolean;
  canvasMode: boolean;
  thinkLonger: boolean;
  activeSkills: string[];
}

export interface ContextContributor {
  id: string;
  priority: number;
  contribute(input: ContextBuildInput): Promise<string | null> | string | null;
}

export class ContextPipeline {
  private readonly contributors: ContextContributor[] = [];

  register(contributor: ContextContributor): void {
    const idx = this.contributors.findIndex((item) => item.id === contributor.id);
    if (idx >= 0) {
      this.contributors.splice(idx, 1, contributor);
    } else {
      this.contributors.push(contributor);
    }
    this.contributors.sort((a, b) => a.priority - b.priority);
  }

  async build(input: ContextBuildInput): Promise<string> {
    const sections: string[] = [];
    for (const contributor of this.contributors) {
      const piece = await contributor.contribute(input);
      if (piece && piece.trim().length > 0) {
        sections.push(piece.trim());
      }
    }
    return sections.join('\n\n');
  }
}
