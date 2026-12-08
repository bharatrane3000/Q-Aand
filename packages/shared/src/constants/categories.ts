export interface CategorySeed {
  name: string;
  slug: string;
  description: string;
  icon: string;
  color: string;
  sort_order: number;
}

export const INITIAL_CATEGORIES: readonly CategorySeed[] = [
  {
    name: 'Technology',
    slug: 'technology',
    description: 'Hardware, cloud systems, consumer tech, gadgets, and emerging innovations.',
    icon: 'Cpu',
    color: '#38bdf8',
    sort_order: 1,
  },
  {
    name: 'Programming',
    slug: 'programming',
    description: 'Software engineering, algorithms, web/mobile frameworks, debugging, and databases.',
    icon: 'Code2',
    color: '#6366f1',
    sort_order: 2,
  },
  {
    name: 'Gaming',
    slug: 'gaming',
    description: 'PC & console gaming, game design, esports, optimization, and troubleshooting.',
    icon: 'Gamepad2',
    color: '#a855f7',
    sort_order: 3,
  },
  {
    name: 'Education',
    slug: 'education',
    description: 'Study techniques, academic subjects, exams, scholarships, and lifelong learning.',
    icon: 'GraduationCap',
    color: '#22c55e',
    sort_order: 4,
  },
  {
    name: 'Science',
    slug: 'science',
    description: 'Physics, chemistry, biology, astronomy, earth sciences, and research.',
    icon: 'Atom',
    color: '#06b6d4',
    sort_order: 5,
  },
  {
    name: 'Business',
    slug: 'business',
    description: 'Entrepreneurship, management, strategy, marketing, and operations.',
    icon: 'Briefcase',
    color: '#f97316',
    sort_order: 6,
  },
  {
    name: 'Health',
    slug: 'health',
    description: 'Wellness, nutrition, fitness, mental health, and medical information.',
    icon: 'HeartPulse',
    color: '#ef4444',
    sort_order: 7,
  },
  {
    name: 'Finance',
    slug: 'finance',
    description: 'Personal finance, investing, taxes, budgeting, and global markets.',
    icon: 'Landmark',
    color: '#10b981',
    sort_order: 8,
  },
  {
    name: 'Engineering',
    slug: 'engineering',
    description: 'Mechanical, civil, electrical, aerospace, and industrial engineering.',
    icon: 'Wrench',
    color: '#eab308',
    sort_order: 9,
  },
  {
    name: 'Art and Design',
    slug: 'art-and-design',
    description: 'UI/UX, graphic design, illustration, photography, architecture, and creativity.',
    icon: 'Palette',
    color: '#ec4899',
    sort_order: 10,
  },
  {
    name: 'Environment',
    slug: 'environment',
    description: 'Climate science, sustainability, renewable energy, conservation, and ecology.',
    icon: 'Leaf',
    color: '#16a34a',
    sort_order: 11,
  },
  {
    name: 'Law',
    slug: 'law',
    description: 'Legal concepts, contracts, intellectual property, rights, and compliance.',
    icon: 'Scale',
    color: '#64748b',
    sort_order: 12,
  },
  {
    name: 'Career',
    slug: 'career',
    description: 'Resumes, interviews, career transitions, leadership, and workplace growth.',
    icon: 'TrendingUp',
    color: '#8b5cf6',
    sort_order: 13,
  },
  {
    name: 'Sports',
    slug: 'sports',
    description: 'Athletics, training, coaching, rules, sports analytics, and global competitions.',
    icon: 'Trophy',
    color: '#f59e0b',
    sort_order: 14,
  },
  {
    name: 'General Questions',
    slug: 'general-questions',
    description: 'Everyday curiosity, culture, travel, productivity, and open-world topics.',
    icon: 'Globe',
    color: '#94a3b8',
    sort_order: 15,
  },
] as const;
