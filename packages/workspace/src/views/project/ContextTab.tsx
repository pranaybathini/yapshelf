import type { Project } from '@yapshelf/core/model';
import { ContextBuilder } from '../../components/ContextBuilder';
import { useView } from '../../context';

export function ContextTab({ project }: { project: Project }) {
  const view = useView();
  return (
    <ContextBuilder
      projectId={project.id}
      conversationIds={view.conversationIdsFor(project.id)}
      fileTitle={`${project.name} context`}
      intro="Build one Markdown file with what an AI needs to pick up this project: paste it into any chat. Only approved, current knowledge is included."
    />
  );
}
