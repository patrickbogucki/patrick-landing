import projects from "@/data/projects.json";
import { PortfolioLanding } from "@/components/portfolio/PortfolioLanding";

export default function Home() {
  return <PortfolioLanding projects={projects} />;
}
