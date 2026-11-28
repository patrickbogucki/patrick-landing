import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

export interface PortfolioProject {
  title: string;
  url: string;
  description: string;
  tags: string[];
  color?: string;
}

interface ProjectCardProps {
  project: PortfolioProject;
  index: number;
}

export function ProjectCard({ project, index }: ProjectCardProps) {
  const num = String(index + 1).padStart(2, "0");
  const isExternal = project.url.startsWith("http");
  const meta = project.tags.join(" · ");

  const cardBody = (
    <article className="project-card-surface">
      <span className="project-card-num">{num}</span>
      <h3 className="project-card-title">{project.title}</h3>
      <p className="project-card-desc">{project.description}</p>
      <p className="project-card-meta">{meta}</p>
      <span className="project-card-cta">
        View project
        <ArrowUpRight className="h-3.5 w-3.5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
      </span>
    </article>
  );

  if (!project.url) {
    return <div className="project-card-link">{cardBody}</div>;
  }

  if (isExternal) {
    return (
      <a
        className="project-card-link"
        href={project.url}
        target="_blank"
        rel="noopener noreferrer"
      >
        {cardBody}
      </a>
    );
  }

  return (
    <Link className="project-card-link" href={project.url}>
      {cardBody}
    </Link>
  );
}
