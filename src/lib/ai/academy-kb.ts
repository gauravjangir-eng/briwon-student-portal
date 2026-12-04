/**
 * Briwon Academy knowledge base for the free inbuilt assistant.
 *
 * Every answer here comes from information the academy gave us (official website text and the
 * portal's own rules). Nothing is generated at run time. Facts the academy has not given yet
 * (fees, batch timings, trainer names, offers, seat availability) are entries that say so and point
 * to the counsellor. An admin can replace any entry, or add new ones, under
 * Settings → Briwon Assistant; a saved entry with the same slug replaces the built-in one.
 *
 * Answers use a small Markdown subset: paragraphs, "- " / "1. " lists, **bold** and links to
 * portal pages only (external links are shown as plain text by the chat panel).
 */

export type KbAudience = "all" | "student" | "staff";

export type KbEntry = {
  /** Stable id. An admin entry with the same slug replaces this built-in entry. */
  slug: string;
  /** Question-style title, shown as a suggestion and to the admin. */
  title: string;
  /** Words and phrases that point to this answer (English, Hinglish and common Hindi spellings). */
  keywords: string[];
  answer: string;
  audience: KbAudience;
  /** True when the academy still has to supply this information. */
  needsInfo?: boolean;
  /** Slugs of related entries offered as follow-up questions. */
  related?: string[];
};

export const ACADEMY_CONTACT = {
  name: "Briwon Academy",
  address: "2nd Floor, Pink Hives Building, Plot No. B-2/425, Sector 2, Chitrakoot Scheme, Vaishali Nagar, Jaipur, Rajasthan 302021",
  phones: ["+91 7073225806", "+91 9251225806"],
  email: "info@briwonacademy.com",
  website: "briwonacademy.com",
  hours: "Monday to Saturday, 10:00 AM – 7:00 PM (please confirm before visiting)",
};

const CONTACT_LINE = `Phone: ${ACADEMY_CONTACT.phones.join(" / ")} · Email: ${ACADEMY_CONTACT.email}`;
const ASK_COUNSELLOR = `Please contact the Academy counsellor or Admin for this.\n\n${CONTACT_LINE}`;

export const BUILTIN_KB: KbEntry[] = [
  // ---------------------------------------------------------------- About the academy
  {
    slug: "about",
    title: "What is Briwon Academy?",
    keywords: ["briwon academy", "about briwon", "about academy", "what is briwon", "institute", "academy kya hai", "briwon kya hai", "tell me about", "vision", "approach"],
    audience: "all",
    related: ["courses", "methodology", "contact"],
    answer: `**Briwon Academy** is a practical, career-focused AI and Digital Marketing training institute in **Vaishali Nagar, Jaipur, Rajasthan**.

It trains students, freshers, working professionals, business owners and aspiring marketers in practical digital skills they can use in jobs, freelancing, client projects and their own businesses.

The focus is hands-on training: practical assignments, live projects, industry tools, AI-powered workflows, portfolio development and career preparation.

Learning approach: **Learn It. Practice It. Build It. Analyse It. Improve It. Apply It.**`,
  },
  {
    slug: "objective",
    title: "What is the main objective of Briwon Academy?",
    keywords: ["objective", "mission", "goal of academy", "focus", "why briwon", "why join"],
    audience: "all",
    related: ["about", "methodology"],
    answer: `Briwon Academy's main objective is to give students **practical, AI-integrated and career-focused digital skills**.

Students are trained not just to finish a course, but to apply their skills in real projects, campaigns, creative work, analytics, their portfolio and career preparation.

Focus: **Practical Skills + AI Tools + Live Projects + Mentorship + Portfolio + Career Support**.`,
  },
  {
    slug: "location",
    title: "Where is Briwon Academy located?",
    keywords: ["location", "address", "where", "kahan", "kaha", "located", "jaipur", "vaishali nagar", "office", "campus", "visit", "pata"],
    audience: "all",
    related: ["contact", "hours"],
    answer: `Briwon Academy is in Vaishali Nagar, Jaipur:

${ACADEMY_CONTACT.address}

${CONTACT_LINE}`,
  },
  {
    slug: "contact",
    title: "How do I contact the Academy?",
    keywords: ["contact", "phone", "number", "call", "email", "mail", "whatsapp", "reach", "helpline", "counsellor", "counselor", "sampark", "baat", "admin se baat", "office number", "mobile"],
    audience: "all",
    related: ["location", "hours"],
    answer: `You can reach Briwon Academy here:

- Phone: ${ACADEMY_CONTACT.phones.join(" / ")}
- Email: ${ACADEMY_CONTACT.email}
- Website: ${ACADEMY_CONTACT.website} (Contact page)
- Address: ${ACADEMY_CONTACT.address}

Counselling hours: ${ACADEMY_CONTACT.hours}.

For portal problems (login, attendance, marks), you can also tell your trainer or the Academy Admin.`,
  },
  {
    slug: "hours",
    title: "What are the counselling hours?",
    keywords: ["counselling hours", "office hours", "timing", "timings", "open", "khula", "kab", "working hours", "office time"],
    audience: "all",
    related: ["contact", "batch-timings"],
    answer: `The official contact page lists counselling hours as **${ACADEMY_CONTACT.hours}**.

Class (batch) timings are different: see your Timetable in the portal, or ask the counsellor for new batch timings.

${CONTACT_LINE}`,
  },
  {
    slug: "awards",
    title: "What awards has Briwon Academy received?",
    keywords: ["award", "awards", "recognition", "achievement", "trusted", "best institute", "rank"],
    audience: "all",
    answer: `Recognition listed on the official website:

- Most Trusted Digital Marketing Institute — Indian School Awards, Jaipur
- Leading Institute for Digital Marketing Skills & Training — Global Legacy Awards 2025
- Recognition for Marketing Education Excellence — CMAI Recognition Ceremony`,
  },
  {
    slug: "audience",
    title: "Who can join Briwon Academy?",
    keywords: ["who can join", "eligibility to join", "suitable", "for whom", "kaun", "kon join", "fresher", "freshers", "working professional", "business owner", "career switch", "housewife", "college student", "qualification"],
    audience: "all",
    related: ["courses", "admission"],
    answer: `Briwon Academy's programs can suit:

- College students, freshers and job seekers
- Working professionals and career switchers
- Business owners, entrepreneurs and startups
- Freelancers and marketing professionals
- Anyone interested in Digital Marketing, Graphic Designing or Video Editing

For exact admission requirements, ${ASK_COUNSELLOR.charAt(0).toLowerCase()}${ASK_COUNSELLOR.slice(1)}`,
  },

  // ---------------------------------------------------------------- Programs
  {
    slug: "courses",
    title: "What courses are available?",
    keywords: ["courses", "course", "programs", "program", "programme", "available courses", "kaunse course", "konse course", "course list", "kya padhate", "what do you teach", "which course", "options", "learning areas"],
    audience: "all",
    related: ["program-advanced", "program-master", "fees", "batch-timings"],
    answer: `Briwon Academy's website lists **4 programs**:

1. **Advanced AI & Digital Marketing Program** (flagship) — 3 months training + 3 months internship
2. **Professional AI & Digital Marketing Program** (with Personality Development) — 4 months training + 3 months internship
3. **Master AI, Digital Marketing & Creative Media Program** (with Graphic & Video Editing) — 5 months training + 3 months internship
4. **Diploma in AI, Digital Marketing & Creative Media** (with Personality Development + Graphic & Video Editing) — 6 months training + 3 months internship

Learning areas include Digital Marketing, SEO, Local SEO & Google Business Profile, GEO, AEO, Performance Marketing (Google Ads, Meta Ads), Social Media Marketing, analytics (GA4, GTM, conversion tracking), Graphic Designing and Video Editing.

For fees, batch options and the detailed curriculum, please contact the Academy counsellor.`,
  },
  {
    slug: "program-advanced",
    title: "What is the Advanced AI & Digital Marketing Program?",
    keywords: ["advanced", "flagship", "advanced ai", "3 months", "three months", "3 month"],
    audience: "all",
    related: ["courses", "internship", "placement"],
    answer: `**Advanced AI & Digital Marketing Program** — Briwon Academy's flagship program.

**Duration:** 3 months training + 3 months internship

Includes:
- 3 months intensive practical training
- 3 months internship on live client work
- 40+ live tools and AI platforms
- 15+ practical projects
- Mentor-led practical training
- Placement assistance and interview preparation
- Portfolio development
- Certification

Students work on digital marketing campaigns, SEO, advertising, content, analytics and AI tools.`,
  },
  {
    slug: "program-professional",
    title: "What is the Professional AI & Digital Marketing Program?",
    keywords: ["professional", "personality development", "communication", "4 months", "four months", "4 month", "soft skills", "interview readiness"],
    audience: "all",
    related: ["courses", "program-advanced"],
    answer: `**Professional AI & Digital Marketing Program** (with Personality Development)

**Duration:** 4 months training + 3 months internship

Includes:
- The complete Advanced AI & Digital Marketing curriculum
- 1 month of personality development
- Communication skills and interview readiness
- 3-month live-project internship
- Placement assistance and career preparation`,
  },
  {
    slug: "program-master",
    title: "What is the Master AI, Digital Marketing & Creative Media Program?",
    keywords: ["master", "creative media", "5 months", "five months", "5 month", "graphic and video"],
    audience: "all",
    related: ["courses", "graphic-design", "video-editing"],
    answer: `**Master AI, Digital Marketing & Creative Media Program** (with Graphic & Video Editing)

**Duration:** 5 months training + 3 months internship

Includes:
- The complete Advanced AI & Digital Marketing curriculum
- Graphic Designing and Video Editing training (2 months)
- Campaign creative production
- 3-month live-project internship
- Placement assistance

Students also learn to create creatives and videos for marketing campaigns.`,
  },
  {
    slug: "program-diploma",
    title: "What is the Diploma in AI, Digital Marketing & Creative Media?",
    keywords: ["diploma", "6 months", "six months", "6 month", "comprehensive", "complete program"],
    audience: "all",
    related: ["courses", "program-master"],
    answer: `**Diploma in AI, Digital Marketing & Creative Media** (with Personality Development + Graphic & Video Editing)

**Duration:** 6 months training + 3 months internship

Includes:
- Advanced AI & Digital Marketing curriculum
- Personality development
- Graphic Designing
- Video Editing
- 3-month live-project internship
- Placement assistance`,
  },
  {
    slug: "duration",
    title: "How long are the courses?",
    keywords: ["duration", "how long", "kitne mahine", "kitna time", "months", "length", "kitne din", "course duration", "time period"],
    audience: "all",
    related: ["courses"],
    answer: `Program durations listed by Briwon Academy:

- Advanced AI & Digital Marketing: **3 months training + 3 months internship**
- Professional AI & Digital Marketing (with Personality Development): **4 months + 3 months internship**
- Master AI, Digital Marketing & Creative Media: **5 months + 3 months internship**
- Diploma in AI, Digital Marketing & Creative Media: **6 months + 3 months internship**

Batch start dates and daily timings: please ask the Academy counsellor.`,
  },

  // ---------------------------------------------------------------- Topics
  {
    slug: "digital-marketing",
    title: "What is Digital Marketing?",
    keywords: ["digital marketing", "online marketing", "internet marketing", "marketing kya hai", "dm"],
    audience: "all",
    related: ["seo", "performance-marketing", "social-media", "courses"],
    answer: `**Digital Marketing** is growing a business's visibility, leads, customers and sales through online channels such as search engines, social media, ads, websites and email.

Topics in Briwon Academy's Digital Marketing training:
- Fundamentals and strategy
- SEO, Local SEO and Google Business Profile
- GEO (Generative Engine Optimization) and AEO (Answer Engine Optimization)
- Performance Marketing: Google Ads and Meta Ads
- Social Media Marketing and Content Marketing
- Website development and landing pages
- Marketing analytics and conversion tracking
- Marketing automation, AI tools and prompt engineering
- Campaign reporting and lead generation`,
  },
  {
    slug: "seo",
    title: "What is SEO?",
    keywords: ["seo", "search engine optimization", "search engine optimisation", "google ranking", "rank on google", "keyword research", "on page", "off page", "technical seo", "backlink", "search console"],
    audience: "all",
    related: ["local-seo", "geo", "aeo"],
    answer: `**SEO (Search Engine Optimization)** makes a website visible on search engines like Google without paying for ads (organic results).

SEO topics at Briwon Academy:
- Keyword research and search intent analysis
- On-page, off-page and technical SEO
- Local SEO
- Competitor analysis and content optimization
- Website audits and backlink analysis
- Google Search Console and SEO reporting`,
  },
  {
    slug: "local-seo",
    title: "What is Local SEO and Google Business Profile?",
    keywords: ["local seo", "google business profile", "gbp", "google my business", "gmb", "google maps", "maps", "local business", "citations", "reviews"],
    audience: "all",
    related: ["seo"],
    answer: `**Local SEO** helps a business show up in search results for a specific city or area, for example on Google Maps.

Topics:
- Google Business Profile and business information optimization
- Local keyword research
- Local citations
- Review management
- Google Maps visibility
- Local landing pages
- Local SEO audit`,
  },
  {
    slug: "geo",
    title: "What is GEO (Generative Engine Optimization)?",
    keywords: ["geo", "generative engine optimization", "generative engine", "ai search", "chatgpt search", "ai visibility", "entity optimization"],
    audience: "all",
    related: ["aeo", "seo", "ai-tools"],
    answer: `**GEO (Generative Engine Optimization)** improves how brands and websites appear in AI-powered and generative search platforms (AI assistants and AI search answers).

Topics:
- AI search visibility and discovery
- Entity optimization
- Content structure and helpful content
- Brand authority
- Search intent`,
  },
  {
    slug: "aeo",
    title: "What is AEO (Answer Engine Optimization)?",
    keywords: ["aeo", "answer engine optimization", "answer engine", "featured snippet", "faq optimization", "voice search"],
    audience: "all",
    related: ["geo", "seo"],
    answer: `**AEO (Answer Engine Optimization)** optimizes content so it becomes a direct, useful answer to people's questions.

Topics:
- Question-based and answer-focused content
- FAQ optimization
- Structured information
- Search intent
- Featured snippet optimization

**SEO vs GEO vs AEO in short:** SEO = rank on search engines, GEO = be visible in AI/generative search, AEO = be the direct answer to a question.`,
  },
  {
    slug: "performance-marketing",
    title: "What is Performance Marketing?",
    keywords: ["performance marketing", "paid ads", "google ads", "meta ads", "facebook ads", "instagram ads", "ppc", "advertising", "ads", "roas", "cost per lead", "cpl", "campaign", "lead generation"],
    audience: "all",
    related: ["digital-marketing", "analytics"],
    answer: `**Performance Marketing** means planning, running and optimizing paid ad campaigns for measurable results (leads, sales).

Topics:
- Google Ads and Meta Ads
- Campaign objectives and audience targeting
- Lead generation and conversion tracking
- Budget optimization
- Campaign testing and ad creative testing
- Cost Per Lead (CPL) and Return on Ad Spend (ROAS)
- Performance reporting`,
  },
  {
    slug: "social-media",
    title: "What is Social Media Marketing?",
    keywords: ["social media marketing", "social media", "smm", "instagram", "facebook", "linkedin", "content marketing", "reels marketing"],
    audience: "all",
    related: ["digital-marketing", "graphic-design", "video-editing"],
    answer: `**Social Media Marketing** uses platforms like Instagram, Facebook and LinkedIn to build a brand, reach people and generate leads, through organic content and paid ads (Meta Ads).

At Briwon Academy it is part of the Digital Marketing curriculum, along with Content Marketing, Meta Ads and creative work. In the Creative Media programs, students also learn to make social media creatives and short videos (Reels).`,
  },
  {
    slug: "analytics",
    title: "What is GA4, GTM and conversion tracking?",
    keywords: ["analytics", "ga4", "google analytics", "gtm", "google tag manager", "tag manager", "conversion tracking", "tracking", "measurement", "looker studio", "clarity", "reporting"],
    audience: "all",
    related: ["performance-marketing"],
    answer: `Briwon Academy teaches website and marketing analytics so you can measure what works:

- **Google Analytics 4 (GA4):** understand website visitors and their actions
- **Google Tag Manager (GTM):** add tracking tags to a website without editing code each time
- **Conversion tracking:** measure leads, sign-ups and sales that come from campaigns
- Marketing measurement and campaign reporting (tools such as Looker Studio and Microsoft Clarity)`,
  },
  {
    slug: "graphic-design",
    title: "What is Graphic Designing?",
    keywords: ["graphic designing", "graphic design", "graphics", "design", "designing", "canva", "figma", "poster", "typography", "color theory", "branding", "creatives", "logo"],
    audience: "all",
    related: ["video-editing", "program-master"],
    answer: `**Graphic Designing** is creating visuals that communicate a message: social media posts, ads, posters, branding and campaign creatives.

It is included in Briwon Academy's **Creative Media programs** (Master and Diploma).

Topics:
- Design fundamentals, typography and color theory
- Layout, composition and visual hierarchy
- Branding and visual communication
- Social media creatives and advertising creatives
- Poster and promotional designs
- Marketing campaign creatives
- Understanding a creative brief and presenting designs
- Practical design projects`,
  },
  {
    slug: "video-editing",
    title: "What is Video Editing?",
    keywords: ["video editing", "video", "editing", "reels", "reel", "shorts", "short form", "youtube", "premiere", "capcut", "transitions", "effects", "export"],
    audience: "all",
    related: ["graphic-design", "program-master"],
    answer: `**Video Editing** is turning raw footage into engaging videos for digital platforms.

It is included in Briwon Academy's **Creative Media programs** (Master and Diploma).

Topics:
- Video editing fundamentals and timeline editing
- Cutting and trimming, transitions and effects
- Audio editing and basic color correction
- Reels and short-form videos
- Social media, promotional and advertising videos
- Export settings and content delivery
- Practical editing projects`,
  },
  {
    slug: "ai-tools",
    title: "Which AI tools and platforms are taught?",
    keywords: ["ai tools", "tools", "chatgpt", "claude", "gemini", "perplexity", "semrush", "wordpress", "elementor", "zapier", "n8n", "hubspot", "brevo", "notion", "prompt engineering", "automation", "software"],
    audience: "all",
    related: ["digital-marketing"],
    answer: `AI is built into the different digital marketing modules: for research, content creation, creative development, analysis and workflow automation.

Tools and platforms listed on the official website include:
ChatGPT, Claude, Gemini, Perplexity, Canva, Figma, WordPress, Elementor, Google Ads, Meta Ads, Google Analytics 4, Google Tag Manager, Google Search Console, Semrush, Looker Studio, Microsoft Clarity, Google Trends, Notion, Zapier, Make, n8n, Brevo, HubSpot, Google Sheets and WhatsApp Business.

The tools actually used depend on the program and module.`,
  },
  {
    slug: "methodology",
    title: "How does Briwon Academy teach?",
    keywords: ["methodology", "teaching method", "how you teach", "practical", "hands on", "learning process", "padhai kaise", "learn practice build", "mentor"],
    audience: "all",
    related: ["internship", "about"],
    answer: `Training at Briwon Academy is practical and project-based:

1. **Learn** — understand concepts and fundamentals
2. **Practice** — hands-on work on industry tools and platforms
3. **Build** — create campaigns, websites, creatives and marketing assets
4. **Analyse** — understand data and performance
5. **Improve** — test and optimize to get better results
6. **Apply** — use the skills in real projects, client work and career opportunities

Students learn through practical assignments, mentor guidance and project reviews.`,
  },
  {
    slug: "internship",
    title: "Is an internship included?",
    keywords: ["internship", "intern", "live project", "live projects", "client work", "work experience", "training ke baad"],
    audience: "all",
    related: ["placement", "portal-internship"],
    answer: `Yes. All four listed programs include a **3-month internship** after the training period (for example, the flagship program is 3 months training + 3 months internship).

During the internship students can get experience on live client work and practical marketing projects under mentor supervision:
- Practical work experience and real project exposure
- Campaign execution
- Portfolio development
- Working to professional deadlines and in a team
- Understanding industry workflows

In the portal, see **Internship** for your status, weekly reports and mentor feedback.`,
  },
  {
    slug: "placement",
    title: "Do you provide placement?",
    keywords: ["placement", "job", "jobs", "naukri", "salary", "package", "hiring", "guarantee", "job guarantee", "placement guarantee", "100% placement", "career support", "interview", "resume", "linkedin"],
    audience: "all",
    related: ["career-paths", "portal-placement", "internship"],
    answer: `Briwon Academy provides **placement assistance**: support with your job search and career preparation.

Career support includes:
- Resume preparation and LinkedIn profile support
- Portfolio building
- Interview preparation and mock interviews
- Career guidance
- Relevant job opportunities through the academy's hiring network

**Important:** placement assistance is a support process. It is **not a job guarantee or a guaranteed salary**.`,
  },
  {
    slug: "career-paths",
    title: "What careers can I get after the course?",
    keywords: ["career", "careers", "career options", "job roles", "roles", "scope", "future", "freelance", "freelancing", "kya ban sakte", "after course"],
    audience: "all",
    related: ["placement"],
    answer: `Depending on your skills and experience, you can prepare for roles such as:

- Digital Marketing Executive, SEO Specialist
- Performance Marketing Executive, Google Ads Specialist
- Social Media Manager, Content Marketing Executive
- Marketing Analyst, AI Content Strategist
- Graphic Designer, Video Editor
- Freelance Digital Marketer, Marketing Consultant

The academy gives placement assistance, but no job is guaranteed.`,
  },
  {
    slug: "certification",
    title: "Will I get a certificate?",
    keywords: ["certificate", "certification", "certified", "google certification", "meta certification", "praman patra", "module certificate"],
    audience: "all",
    related: ["certificate-rules", "my-certificate"],
    answer: `According to the Briwon Academy website, students can receive a **Briwon Academy Certificate of Achievement** on course completion. Module-wise certificates may also be available depending on the program and completed modules.

The academy also gives preparation and guidance for **Google and Meta certifications**.

Eligibility, assessment and completion requirements depend on your program and academy policy. In the portal, the **Certificate** page shows your checklist.`,
  },

  // ---------------------------------------------------------------- Not given yet (admin fills these in)
  {
    slug: "fees",
    title: "What is the course fee?",
    keywords: ["fee", "fees", "price", "cost", "kitni fees", "kitne paise", "charges", "emi", "installment", "discount", "offer", "scholarship", "payment plan"],
    audience: "all",
    needsInfo: true,
    related: ["contact", "my-fees"],
    answer: `Course fees and offers are not available in the Briwon Assistant yet. ${ASK_COUNSELLOR}

Students: your own fee record (paid and balance) is on the **Fees** page in the portal.`,
  },
  {
    slug: "batch-timings",
    title: "What are the batch timings?",
    keywords: ["batch timing", "batch timings", "batch time", "class timing", "class time", "new batch", "next batch", "batch start", "kab start", "weekend batch", "morning batch", "evening batch"],
    audience: "all",
    needsInfo: true,
    related: ["contact", "today-class"],
    answer: `New batch timings and start dates are not available in the Briwon Assistant yet. ${ASK_COUNSELLOR}

Already a student? Your class times are on **Timetable & check-in** in the portal.`,
  },
  {
    slug: "admission",
    title: "How do I take admission?",
    keywords: ["admission", "enroll", "enrol", "join", "apply", "registration", "register", "seat", "seats available", "admission process", "dakhila", "kaise join"],
    audience: "all",
    needsInfo: true,
    related: ["contact", "fees", "courses"],
    answer: `Admissions are handled by the Academy office. Seat availability and the admission process are not available in the Briwon Assistant yet. ${ASK_COUNSELLOR}

After admission, the academy creates your Student Portal account and gives you your **Student ID** and login.`,
  },
  {
    slug: "trainers",
    title: "Who are the trainers?",
    keywords: ["trainer", "trainers", "mentor", "mentors", "teacher", "faculty", "sir", "madam", "who teaches"],
    audience: "all",
    needsInfo: true,
    related: ["contact"],
    answer: `Trainer and mentor details are not available in the Briwon Assistant yet. ${ASK_COUNSELLOR}

Students: your assigned trainer reviews your assignments, and their feedback appears on each assignment in the portal.`,
  },

  // ---------------------------------------------------------------- Student portal how-to
  {
    slug: "portal-overview",
    title: "What can I do in the Student Portal?",
    keywords: ["portal", "portal features", "what can i do", "dashboard", "app"],
    audience: "all",
    related: ["login", "mark-attendance", "submit-assignment"],
    answer: `The Briwon Student Portal lets you:

- See your **Student ID**, course and batch
- **Mark today's attendance** (top of your [Dashboard](/student)) and see your [attendance history](/student/attendance)
- See and submit [Assignments](/student/assignments) and get trainer feedback
- Submit [Projects](/student/projects) and see [Assessments](/student/assessments)
- Track your progress, marks and [Points](/student/points)
- Check [Certificate](/student/certificate) eligibility
- Follow your [Internship](/student/internship) and [Placement](/student/placement)

Your journey: Admission → account created → login → course and batch → attendance → assignments → mentor review → projects and assessments → certificate eligibility → internship → placement support.`,
  },
  {
    slug: "login",
    title: "How do I log in to the Student Portal?",
    keywords: ["login", "log", "log in", "sign in", "signin", "username", "user id", "student id login", "password", "forgot password", "reset password", "can't login", "cannot login", "login nahi", "password bhul"],
    audience: "all",
    related: ["device-login", "portal-overview"],
    answer: `To log in:

1. Open the portal login page.
2. Enter your **email, username or Student ID** (like BRI-2026-0001).
3. Enter your password and press **Sign in**.

- First time? Use the invitation email or the setup link from the academy to set your password. If the academy gave you a temporary password, the portal asks you to choose your own.
- Forgot your password? Use **Forgot password** on the login page to get a reset email.
- Nobody at the academy can see your password. Never share it.

Still stuck? Contact the Academy Admin. ${CONTACT_LINE}`,
  },
  {
    slug: "device-login",
    title: "Why can't I log in from a new phone?",
    keywords: ["new device", "new phone", "another device", "device blocked", "one device", "device request", "phone change", "mobile change", "different phone", "incognito"],
    audience: "all",
    related: ["login"],
    answer: `Student and mentor accounts can be used on **one device**. The first device you sign in on is linked to your account.

If you sign in from a different phone or browser (or after clearing browser data, or in a private window), the portal sends a **device request** to the Admin. Once the Admin approves it, you can use the new device.

Ask the Academy Admin if you changed your phone.`,
  },
  {
    slug: "mark-attendance",
    title: "How do I mark attendance?",
    keywords: ["mark attendance", "attendance", "check in", "checkin", "check-in", "attendance kaise", "attendance lagana", "hajri", "haziri", "present kaise", "gps", "location", "wifi attendance"],
    audience: "student",
    related: ["attendance-rules", "attendance-correction", "my-attendance"],
    answer: `To mark today's attendance:

1. Log in. A **PUNCH IN** popup opens right away when a class is on (you can also use the **Mark Today's Attendance** card at the top of your [Dashboard](/student)).
2. When check-in is open (from a few minutes before class), tap **PUNCH IN**.
3. Allow location when the browser asks (it is read **once**, only when you tap; you are never tracked). If the academy uses WiFi attendance, connect to the **Briwon WiFi** first.
4. The card then shows your status (Present or Late) and check-in time.

You can check in only once per class. All classes are also on [Timetable & check-in](/student/timetable).`,
  },
  {
    slug: "attendance-rules",
    title: "What are the attendance rules?",
    keywords: ["attendance rules", "late", "late rules", "present rules", "absent", "kitne minute", "how late", "75%", "minimum attendance", "attendance percentage", "late count"],
    audience: "all",
    related: ["mark-attendance", "certificate-rules"],
    answer: `Attendance rules in the portal (default academy settings):

- Check in within **0–14 minutes** after class starts: **Present**
- **15–30 minutes** late: **Late**
- More than **30 minutes** late: **Absent**
- Check-in opens a few minutes before class (15 minutes by default).
- You need at least **75% attendance** for certificate eligibility.
- Approved leave counts as **Excused**. Cancelled classes don't count.

The academy can change these timings in its settings; your Timetable page always shows the current ones.`,
  },
  {
    slug: "attendance-correction",
    title: "My attendance is wrong. How do I get it corrected?",
    keywords: ["attendance wrong", "correction", "correct attendance", "attendance galat", "marked absent", "wrong attendance", "leave", "leave request", "chutti", "sick", "holiday"],
    audience: "student",
    related: ["mark-attendance", "my-attendance"],
    answer: `Open [Attendance](/student/attendance):

- **Wrong mark?** Find the class in your history and press **Request correction**. Choose the right status and explain what happened. An admin reviews it.
- **Need leave?** Press **Request leave**, choose the dates and give a reason. Approved leave counts as Excused.

You can see the status of each request on the same page.`,
  },
  {
    slug: "submit-assignment",
    title: "How do I submit an assignment?",
    keywords: ["submit assignment", "assignment", "assignments", "homework", "task", "submission", "upload", "assignment kaise", "assignment submit", "deadline", "late submission", "resubmit"],
    audience: "student",
    related: ["my-assignments", "check-progress"],
    answer: `To submit an assignment:

1. Open [Assignments](/student/assignments) and choose the assignment.
2. Read the instructions and the deadline.
3. Add your work: text answer, file upload or link (whatever the assignment allows).
4. Press **Submit**.

- After the deadline it is marked **late** (the academy's grace rules apply).
- Your trainer reviews it and adds marks and feedback; you may be asked to revise and resubmit.
- For certificate eligibility, submit at least 80% of required assignments on time, with at least 50% marks in each.`,
  },
  {
    slug: "projects",
    title: "How do projects work?",
    keywords: ["project", "projects", "mini project", "mini-project", "capstone", "presentation", "project submit"],
    audience: "student",
    related: ["certificate-rules"],
    answer: `Open [Projects](/student/projects) to see your projects and submit work (file or link).

For certificate eligibility you need:
- All **4 mini-projects** submitted
- **Capstone** submitted and presented
- Capstone score at least **50/100**`,
  },
  {
    slug: "check-progress",
    title: "How can I check my progress?",
    keywords: ["progress", "check progress", "performance", "report", "result", "marks", "grade", "score", "kaisa chal raha", "my progress"],
    audience: "student",
    related: ["my-progress", "certificate-rules"],
    answer: `Your progress is on your [Dashboard](/student):

- **Attendance** percentage, with full history under [Attendance](/student/attendance)
- **Assignments** submitted and pending, with marks and feedback under [Assignments](/student/assignments)
- **Projects** and **Assessments**
- **Certificate** checklist: how many requirements you meet ([Certificate](/student/certificate))
- **Points** balance ([My points](/student/points))

Tip: ask me "my progress" and I'll summarise your own numbers.`,
  },
  {
    slug: "certificate-rules",
    title: "What are the certificate eligibility rules?",
    keywords: ["certificate eligibility", "eligible", "eligibility", "certificate rules", "requirements", "distinction", "merit", "pass", "grade", "not yet complete", "certificate kab"],
    audience: "all",
    related: ["certification", "my-certificate"],
    answer: `Certificate eligibility rules in the portal (all must be met):

- Attendance at least **75%**
- Fees fully cleared (or officially waived)
- At least **80%** of required assignments submitted on time
- At least **50%** marks in each required assignment
- All **4 mini-projects** submitted
- **Capstone** submitted and presented, with at least **50/100**
- Final assessment at least **60%**

Grades: **Distinction** 85% and above · **Merit** 70–84% · **Pass** 50–69% · below 50%: **Not Yet Complete**.

If any requirement is incomplete, the status stays Not Yet Complete. An admin approves each certificate after eligibility.`,
  },
  {
    slug: "portal-internship",
    title: "How do I track my internship in the portal?",
    keywords: ["internship tracking", "weekly report", "internship status", "internship report", "internship tasks"],
    audience: "student",
    related: ["internship"],
    answer: `Open [Internship](/student/internship) to see your internship status, tasks and progress, submit **weekly reports** and read your mentor's feedback.`,
  },
  {
    slug: "portal-placement",
    title: "How do I track placement in the portal?",
    keywords: ["placement tracking", "placement status", "application status", "interview rounds", "offer", "mock interview", "company"],
    audience: "student",
    related: ["placement"],
    answer: `Open [Placement](/student/placement) to see your applications, companies, interview rounds, mock interviews and offer status.

The portal tracks placement assistance; it does not guarantee a job.`,
  },
  {
    slug: "points",
    title: "How do points work?",
    keywords: ["points", "point", "bonus", "reward", "rewards", "leaderboard", "points kaise"],
    audience: "student",
    related: ["my-points"],
    answer: `You earn points for attendance and good work, by the academy's points rules. Trainers can also give bonus points. See your balance and full history under [My points](/student/points).`,
  },
  {
    slug: "referral",
    title: "How do I refer a friend?",
    keywords: ["refer", "referral", "refer a friend", "invite friend", "dost"],
    audience: "student",
    answer: `Open [Refer a friend](/student/referrals) to copy your personal referral link or share it on WhatsApp. When your friend fills the form, you can follow their status there.`,
  },
  {
    slug: "id-card",
    title: "Where is my Student ID / ID card?",
    keywords: ["student id", "id card", "identity card", "id number", "roll number", "my id"],
    audience: "student",
    answer: `Your **Student ID** (like BRI-2026-0001) is shown at the top of your [Dashboard](/student). Your ID card is under [Profile & ID](/student/profile).`,
  },
  {
    slug: "fees-portal",
    title: "Where can I see my fee details?",
    keywords: ["fee receipt", "receipt", "fee status", "paid", "balance", "due date", "pending fees"],
    audience: "student",
    related: ["my-fees"],
    answer: `Your fee record (total, paid, balance, due date and receipts) is on the [Fees](/student/fees) page. Payments are recorded by the academy office; for questions about your fee, contact the Academy Admin.`,
  },
  {
    slug: "draft-question",
    title: "Help me write a question for my trainer",
    keywords: ["draft", "write a question", "ask trainer", "message trainer", "question for trainer", "doubt", "trainer se puchna", "mentor se puchna", "email trainer"],
    audience: "student",
    answer: `Here is a template you can copy and send to your trainer:

"Hello Sir/Ma'am, I am [your name] ([Student ID]) from batch [batch]. I have a doubt in [topic / assignment name]. I tried [what you tried], but [what is not clear]. Could you please explain [your exact question]? Thank you."

Tip: write "draft question about <topic>" and I'll fill in the topic for you.`,
  },
];

/**
 * Words that mean the same thing are turned into one form before matching, so "hajri", "attendence"
 * and "अटेंडेंस" all match "attendance". Hindi (Devanagari) words come from voice input in Hindi mode.
 */
export const SYNONYMS: Record<string, string> = {
  // attendance
  attendence: "attendance", attandance: "attendance", attendace: "attendance", hajri: "attendance", haziri: "attendance", hazri: "attendance", haajri: "attendance",
  "अटेंडेंस": "attendance", "हाजिरी": "attendance", "हाज़िरी": "attendance", "उपस्थिति": "attendance",
  "प्रेजेंट": "present", "हाजिर": "present", "absent": "absent", "एब्सेंट": "absent", "गैरहाजिर": "absent", "लेट": "late",
  checkin: "check", "चेक": "check",
  // fees
  fee: "fees", fess: "fees", feez: "fees", "फीस": "fees", "शुल्क": "fees", paise: "fees",
  // courses
  courses: "course", cource: "course", corse: "course", "कोर्स": "course", "कोर्सेज": "course", programme: "program", programs: "program",
  // learning
  "मार्केटिंग": "marketing", "डिजिटल": "digital", "एसईओ": "seo", "वीडियो": "video", "एडिटिंग": "editing", "ग्राफिक": "graphic", "डिज़ाइन": "design", "डिजाइन": "design", designing: "design", designer: "design",
  // portal
  "लॉगिन": "login", signin: "login", "पासवर्ड": "password", "असाइनमेंट": "assignment", assignments: "assignment", assignmnet: "assignment",
  "सर्टिफिकेट": "certificate", certificates: "certificate", certifcate: "certificate", "प्रोजेक्ट": "project", projects: "project",
  "प्लेसमेंट": "placement", "इंटर्नशिप": "internship", "पॉइंट्स": "points", "पॉइंट": "points", point: "points", pts: "points", "बोनस": "bonus",
  "मार्क्स": "marks", "नंबर": "number", "रिजल्ट": "result", "एडमिशन": "admission", "अनाउंसमेंट": "announcement", "घोषणा": "announcement", notice: "announcement",
  "संपर्क": "contact", "फोन": "phone", "पता": "address", "जॉब": "job", "नौकरी": "job", naukri: "job",
  // question words
  "कैसे": "kaise", kese: "kaise", kaisey: "kaise", "क्या": "kya", "कहाँ": "kahan", "कहां": "kahan", kaha: "kahan", "कितनी": "kitni", "कितना": "kitna", "कितने": "kitne",
  // possessives
  "मेरी": "meri", "मेरा": "mera", "मेरे": "mere", "मुझे": "mujhe", mai: "main", "मैं": "main",
  // commands
  "आज": "aaj", "लगाओ": "lagao", "लगा": "laga", "दो": "do", "दे": "de", "सब": "sab", "सबको": "sab", "सभी": "sab", "बाकी": "baaki", baki: "baaki", "छात्र": "student", "स्टूडेंट": "student", students: "student",
};
