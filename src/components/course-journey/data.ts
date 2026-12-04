/**
 * Course levels shown on the public homepage's "course journey" section.
 *
 * Visitors are not signed in, and Row Level Security gives anonymous users no access to
 * `courses`, so this list is static. Levels 2–4 mirror the seeded courses (name, fee,
 * duration); the others are sample programmes. Edit this file to change what is shown.
 */
export type CourseLevel = {
  id: string;
  category: string;
  name: string;
  /** Fee in rupees. */
  price: number;
  durationWeeks: number;
  mode: string;
  description: string;
  highlights: string[];
};

export const COURSE_LEVELS: CourseLevel[] = [
  {
    id: "digital-foundations",
    category: "Foundation",
    name: "Digital Foundations",
    price: 15000,
    durationWeeks: 8,
    mode: "Classroom",
    description:
      "Start from zero. Build confident computer, internet and productivity skills, then take your first steps into how websites and apps are made.",
    highlights: [
      "Computer basics, files, email and online safety",
      "Office tools: documents, spreadsheets and presentations",
      "An introduction to HTML and how the web works",
      "A guided mini-project to finish the level",
    ],
  },
  {
    id: "ui-ux-design",
    category: "Design",
    name: "UI/UX Design",
    price: 45000,
    durationWeeks: 16,
    mode: "Classroom + studio",
    description:
      "Learn to design products people love. Research real users, sketch ideas, and turn them into polished, clickable prototypes in Figma.",
    highlights: [
      "User research, personas and journey maps",
      "Wireframing, layout and visual design systems",
      "Interactive prototyping and usability testing in Figma",
      "Four mini-projects and a portfolio-ready capstone",
    ],
  },
  {
    id: "full-stack-web-development",
    category: "Development",
    name: "Full Stack Web Development",
    price: 60000,
    durationWeeks: 24,
    mode: "Classroom + labs",
    description:
      "Go from your first line of code to deploying complete web applications, with HTML, CSS, JavaScript, React, Node.js and databases.",
    highlights: [
      "Modern JavaScript, React and Next.js",
      "APIs, authentication and databases with Node.js",
      "Git, code reviews and team workflows",
      "Real-world projects and a deployed capstone app",
    ],
  },
  {
    id: "data-analytics",
    category: "Data",
    name: "Data Analytics",
    price: 50000,
    durationWeeks: 20,
    mode: "Classroom + labs",
    description:
      "Turn raw numbers into decisions. Clean, query and visualise business data, and tell the story behind it with clear dashboards.",
    highlights: [
      "Advanced Excel and data cleaning",
      "SQL for reporting and analysis",
      "Python with pandas for analytics",
      "Interactive dashboards and a business case capstone",
    ],
  },
  {
    id: "applied-ai",
    category: "Artificial Intelligence",
    name: "Applied AI & Machine Learning",
    price: 70000,
    durationWeeks: 24,
    mode: "Classroom + labs",
    description:
      "Build practical AI. Train machine learning models, work with large language models, and ship AI features into real applications.",
    highlights: [
      "Machine learning fundamentals with scikit-learn",
      "Working with LLM APIs, prompts and retrieval",
      "Model evaluation, ethics and responsible AI",
      "An end-to-end AI product as your capstone",
    ],
  },
  {
    id: "career-accelerator",
    category: "Career",
    name: "Placement & Career Accelerator",
    price: 20000,
    durationWeeks: 6,
    mode: "Mentoring + mock interviews",
    description:
      "Get job-ready. Polish your portfolio and resume, practise interviews with mentors, and get connected with hiring partners.",
    highlights: [
      "Resume, LinkedIn and portfolio reviews",
      "Mock technical and HR interviews with feedback",
      "Communication and workplace readiness sessions",
      "Placement support with partner companies",
    ],
  },
];

export function formatCoursePrice(rupees: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(rupees);
}
