import { BlogCategory, BlogPost, BlogPostStatus, Project, User } from '../types';

export interface ParsedBlogMarkdown {
  hasFrontmatter: boolean;
  title: string;
  subtitle: string;
  content: string;
  category: BlogCategory;
  status: BlogPostStatus;
  tags: string[];
  authorId: string;
  authorLabel?: string;
  projectId?: string;
  featured: boolean;
  publishedAt?: string;
  rawMetaKeys: string[];
}

const VALID_CATEGORIES: ReadonlySet<BlogCategory> = new Set([
  'engineering',
  'product',
  'design',
  'culture',
  'release',
  'tutorial',
  'opinion',
]);

const CATEGORY_ALIASES: Record<string, BlogCategory> = {
  engineering: 'engineering',
  tech: 'engineering',
  dev: 'engineering',
  development: 'engineering',
  architecture: 'engineering',
  backend: 'engineering',
  frontend: 'engineering',
  product: 'product',
  process: 'product',
  processes: 'product',
  design: 'design',
  ux: 'design',
  ui: 'design',
  culture: 'culture',
  team: 'culture',
  release: 'release',
  releases: 'release',
  changelog: 'release',
  update: 'release',
  updates: 'release',
  tutorial: 'tutorial',
  guide: 'tutorial',
  guides: 'tutorial',
  howto: 'tutorial',
  'how-to': 'tutorial',
  opinion: 'opinion',
  opinions: 'opinion',
  notes: 'opinion',
  note: 'opinion',
  thoughts: 'opinion',
};

const CYRILLIC_TRANSLIT: Record<string, string> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  д: 'd',
  е: 'e',
  ё: 'yo',
  ж: 'zh',
  з: 'z',
  и: 'i',
  й: 'y',
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ф: 'f',
  х: 'kh',
  ц: 'ts',
  ч: 'ch',
  ш: 'sh',
  щ: 'shch',
  ъ: '',
  ы: 'y',
  ь: '',
  э: 'e',
  ю: 'yu',
  я: 'ya',
};

export function slugifyBlogTitle(title: string, fallbackId = 'blog-post'): string {
  const lower = (title || '').trim().toLowerCase();
  let transliterated = '';
  for (const ch of lower) {
    transliterated += CYRILLIC_TRANSLIT[ch] ?? ch;
  }
  const slug = transliterated
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72)
    .replace(/-+$/g, '');
  return slug || fallbackId;
}

export function buildBlogMarkdownFileName(
  post: Pick<BlogPost, 'id' | 'title' | 'publishedAt' | 'createdAt' | 'updatedAt'>
): string {
  const rawDate = post.publishedAt || post.createdAt || post.updatedAt || new Date().toISOString();
  const dateMatch = rawDate.match(/^(\d{4}-\d{2}-\d{2})/);
  const datePrefix = dateMatch ? dateMatch[1] : new Date().toISOString().slice(0, 10);
  const slug = slugifyBlogTitle(post.title, post.id || 'article');
  return `${datePrefix}-${slug}.md`;
}

function yamlEscapeString(value: string): string {
  const clean = (value || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const escaped = clean
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\n/g, '\\n')
    .replace(/\t/g, '\\t');
  return `"${escaped}"`;
}

export function serializeBlogPostToMarkdown(
  post: Pick<
    BlogPost,
    | 'id'
    | 'title'
    | 'subtitle'
    | 'content'
    | 'authorId'
    | 'category'
    | 'status'
    | 'tags'
    | 'projectId'
    | 'featured'
    | 'publishedAt'
    | 'createdAt'
    | 'updatedAt'
  >,
  context?: { author?: User; project?: Project }
): string {
  const lines: string[] = ['---'];
  lines.push(`title: ${yamlEscapeString(post.title)}`);
  if (post.subtitle) {
    lines.push(`subtitle: ${yamlEscapeString(post.subtitle)}`);
    lines.push(`description: ${yamlEscapeString(post.subtitle)}`);
  }
  const primaryDate = post.publishedAt || post.createdAt || new Date().toISOString();
  lines.push(`date: ${primaryDate}`);
  if (post.updatedAt) {
    lines.push(`updated: ${post.updatedAt}`);
  }
  if (context?.author?.name) {
    lines.push(`author: ${yamlEscapeString(context.author.name)}`);
  }
  if (post.authorId) {
    lines.push(`authorId: ${yamlEscapeString(post.authorId)}`);
  }
  lines.push(`category: ${post.category}`);
  lines.push('categories:');
  lines.push(`  - ${post.category}`);

  const cleanTags = (post.tags || []).map((tag) => tag.trim()).filter(Boolean);
  if (cleanTags.length > 0) {
    lines.push('tags:');
    for (const tag of cleanTags) {
      lines.push(`  - ${yamlEscapeString(tag)}`);
    }
  } else {
    lines.push('tags: []');
  }

  lines.push(`status: ${post.status}`);
  lines.push(`published: ${post.status === 'published' ? 'true' : 'false'}`);
  lines.push(`featured: ${post.featured ? 'true' : 'false'}`);

  if (context?.project) {
    lines.push(`project: ${yamlEscapeString(context.project.key)}`);
  }
  if (post.projectId) {
    lines.push(`projectId: ${yamlEscapeString(post.projectId)}`);
  }

  lines.push(`slug: ${slugifyBlogTitle(post.title, post.id || 'article')}`);
  lines.push('---');
  lines.push('');

  const body = (post.content || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trimEnd();
  if (body) {
    lines.push(body);
    lines.push('');
  }
  return lines.join('\n');
}

export function downloadBlogPostMarkdown(
  post: Parameters<typeof serializeBlogPostToMarkdown>[0],
  context?: { author?: User; project?: Project }
): string {
  const markdown = serializeBlogPostToMarkdown(post, context);
  const fileName = buildBlogMarkdownFileName(post);
  const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return fileName;
}

type YamlValue = string | boolean | number | string[];

function unquoteScalar(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
    return trimmed
      .slice(1, -1)
      .replace(/\\n/g, '\n')
      .replace(/\\t/g, '\t')
      .replace(/\\"/g, '"')
      .replace(/\\\\/g, '\\');
  }
  if (trimmed.length >= 2 && trimmed.startsWith("'") && trimmed.endsWith("'")) {
    return trimmed.slice(1, -1).replace(/''/g, "'");
  }
  // Strip inline YAML comments on unquoted scalars
  const commentIdx = trimmed.search(/\s+#/);
  return (commentIdx >= 0 ? trimmed.slice(0, commentIdx) : trimmed).trim();
}

function parseYamlScalar(raw: string): YamlValue {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    const inner = trimmed.slice(1, -1).trim();
    if (!inner) return [];
    const items: string[] = [];
    let current = '';
    let quote: '"' | "'" | null = null;
    for (let i = 0; i < inner.length; i++) {
      const ch = inner[i];
      if (quote) {
        if (ch === '\\' && quote === '"' && i + 1 < inner.length) {
          current += ch + inner[i + 1];
          i++;
          continue;
        }
        if (ch === quote) {
          quote = null;
        }
        current += ch;
      } else if (ch === '"' || ch === "'") {
        quote = ch;
        current += ch;
      } else if (ch === ',') {
        const val = unquoteScalar(current);
        if (val) items.push(val);
        current = '';
      } else {
        current += ch;
      }
    }
    const tail = unquoteScalar(current);
    if (tail) items.push(tail);
    return items;
  }

  const isQuoted =
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"));
  const unquoted = unquoteScalar(trimmed);
  if (!isQuoted) {
    const lower = unquoted.toLowerCase();
    if (lower === 'true' || lower === 'yes') return true;
    if (lower === 'false' || lower === 'no') return false;
  }
  return unquoted;
}

function parseSimpleYamlFrontmatter(yamlBlock: string): Record<string, YamlValue> {
  const result: Record<string, YamlValue> = {};
  const lines = yamlBlock.split('\n');

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      i++;
      continue;
    }

    const keyMatch = line.match(/^([A-Za-z0-9_-]+)\s*:\s*(.*)$/);
    if (!keyMatch) {
      i++;
      continue;
    }

    const key = keyMatch[1].trim();
    const rest = keyMatch[2].trim();

    // Multi-line block scalar (| or >)
    if (rest === '|' || rest === '|-') {
      const blockLines: string[] = [];
      i++;
      while (i < lines.length && (/^\s+/.test(lines[i]) || lines[i].trim() === '')) {
        blockLines.push(lines[i].replace(/^\s{2}/, ''));
        i++;
      }
      result[key] = blockLines.join('\n').trim();
      continue;
    }
    if (rest === '>' || rest === '>-') {
      const blockLines: string[] = [];
      i++;
      while (i < lines.length && (/^\s+/.test(lines[i]) || lines[i].trim() === '')) {
        blockLines.push(lines[i].trim());
        i++;
      }
      result[key] = blockLines.filter(Boolean).join(' ').trim();
      continue;
    }

    // Empty value followed by YAML list (- item)
    if (!rest) {
      const listItems: string[] = [];
      let j = i + 1;
      while (j < lines.length) {
        const nextLine = lines[j];
        const itemMatch = nextLine.match(/^\s*-\s+(.*)$/);
        if (itemMatch) {
          const itemVal = unquoteScalar(itemMatch[1]);
          if (itemVal) listItems.push(itemVal);
          j++;
        } else if (nextLine.trim() === '' || nextLine.trim().startsWith('#')) {
          j++;
        } else {
          break;
        }
      }
      if (listItems.length > 0) {
        result[key] = listItems;
        i = j;
        continue;
      }
      result[key] = '';
      i++;
      continue;
    }

    result[key] = parseYamlScalar(rest);
    i++;
  }

  return result;
}

function titleFromFileName(fileName: string): string {
  const base = (fileName || 'article')
    .replace(/\.(md|markdown|txt)$/i, '')
    .replace(/^\d{4}-\d{2}-\d{2}[-_]?/, '')
    .replace(/[-_]+/g, ' ')
    .trim();
  if (!base) return 'Imported Article';
  return base.charAt(0).toUpperCase() + base.slice(1);
}

function asString(val: YamlValue | undefined): string {
  if (val === undefined || val === null) return '';
  if (Array.isArray(val)) return val.join(', ');
  return String(val).trim();
}

function asStringArray(val: YamlValue | undefined): string[] {
  if (val === undefined || val === null) return [];
  if (Array.isArray(val)) {
    return val.map((v) => String(v).replace(/^#/, '').trim()).filter(Boolean);
  }
  return String(val)
    .split(/[,;]+/)
    .map((s) => s.replace(/^#/, '').trim())
    .filter(Boolean);
}

function asBoolean(val: YamlValue | undefined): boolean | undefined {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'string') {
    const l = val.toLowerCase();
    if (l === 'true' || l === 'yes' || l === '1') return true;
    if (l === 'false' || l === 'no' || l === '0') return false;
  }
  return undefined;
}

function resolveCategory(metaLower: Record<string, YamlValue>): BlogCategory {
  const rawList = [
    ...asStringArray(metaLower.category),
    ...asStringArray(metaLower.categories),
  ];
  for (const item of rawList) {
    const norm = item.toLowerCase();
    if (VALID_CATEGORIES.has(norm as BlogCategory)) return norm as BlogCategory;
    if (CATEGORY_ALIASES[norm]) return CATEGORY_ALIASES[norm];
  }
  return 'engineering';
}

function resolveStatus(metaLower: Record<string, YamlValue>): BlogPostStatus {
  const rawStatus = asString(metaLower.status).toLowerCase();
  if (rawStatus === 'draft' || rawStatus === 'published' || rawStatus === 'archived') {
    return rawStatus;
  }
  const isDraft = asBoolean(metaLower.draft);
  if (isDraft === true) return 'draft';
  const isPublished = asBoolean(metaLower.published);
  if (isPublished === false) return 'draft';
  return 'published';
}

export function parseMarkdownToBlogDraft(
  rawText: string,
  fileName: string,
  options: {
    users: User[];
    projects: Project[];
    fallbackAuthorId: string;
  }
): ParsedBlogMarkdown {
  const normalized = (rawText || '')
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n');

  let hasFrontmatter = false;
  let meta: Record<string, YamlValue> = {};
  let body = normalized;

  const fmMatch = normalized.match(/^---[ \t]*\n([\s\S]*?)\n---[ \t]*(?:\n|$)/);
  const emptyFmMatch = !fmMatch ? normalized.match(/^---[ \t]*\n---[ \t]*(?:\n|$)/) : null;

  if (fmMatch) {
    hasFrontmatter = true;
    meta = parseSimpleYamlFrontmatter(fmMatch[1]);
    body = normalized.slice(fmMatch[0].length);
  } else if (emptyFmMatch) {
    hasFrontmatter = true;
    body = normalized.slice(emptyFmMatch[0].length);
  }

  const metaLower: Record<string, YamlValue> = {};
  for (const [k, v] of Object.entries(meta)) {
    metaLower[k.toLowerCase()] = v;
  }

  let title = asString(metaLower.title);
  if (!title) {
    // Look for a leading ATX H1 heading (# Title) when frontmatter didn't supply a title
    const leadingH1Match = body.match(/^[ \t]*\n*(?:#[ \t]+(.+?)[ \t]*#*[ \t]*(?:\n|$))/);
    if (leadingH1Match) {
      title = leadingH1Match[1].trim();
      body = body.slice(leadingH1Match[0].length).replace(/^\n+/, '');
    }
  }
  if (!title) {
    title = titleFromFileName(fileName);
  }

  const subtitle =
    asString(metaLower.subtitle) ||
    asString(metaLower.description) ||
    asString(metaLower.summary) ||
    asString(metaLower.excerpt) ||
    asString(metaLower.lead);

  const category = resolveCategory(metaLower);
  const status = resolveStatus(metaLower);
  const tags = Array.from(
    new Set([...asStringArray(metaLower.tags), ...asStringArray(metaLower.keywords)])
  );

  const featured =
    asBoolean(metaLower.featured) ?? asBoolean(metaLower.pinned) ?? false;

  const rawAuthorId = asString(metaLower.authorid);
  const rawAuthor = asString(metaLower.author);
  let matchedAuthor: User | undefined;
  if (rawAuthorId) {
    matchedAuthor = options.users.find((u) => u.id === rawAuthorId);
  }
  if (!matchedAuthor && rawAuthor) {
    const q = rawAuthor.toLowerCase();
    matchedAuthor = options.users.find(
      (u) =>
        u.id.toLowerCase() === q ||
        u.name.toLowerCase() === q ||
        u.email.toLowerCase() === q
    );
  }

  const rawProjectId = asString(metaLower.projectid);
  const rawProject = asString(metaLower.project);
  let matchedProject: Project | undefined;
  if (rawProjectId) {
    matchedProject = options.projects.find((p) => p.id === rawProjectId);
  }
  if (!matchedProject && rawProject) {
    const q = rawProject.toLowerCase();
    matchedProject = options.projects.find(
      (p) =>
        p.id.toLowerCase() === q ||
        p.key.toLowerCase() === q ||
        p.name.toLowerCase() === q
    );
  }

  const rawDate = asString(metaLower.date) || asString(metaLower.publishedat);
  const parsedDate = rawDate && !Number.isNaN(Date.parse(rawDate)) ? rawDate : undefined;

  return {
    hasFrontmatter,
    title,
    subtitle,
    content: body.replace(/^\n+/, '').trimEnd(),
    category,
    status,
    tags,
    authorId: matchedAuthor?.id || options.fallbackAuthorId,
    authorLabel: rawAuthor || matchedAuthor?.name,
    projectId: matchedProject?.id,
    featured,
    publishedAt: parsedDate,
    rawMetaKeys: Object.keys(meta),
  };
}
