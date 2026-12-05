import { LitElement, TemplateResult, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { repeat } from 'lit/directives/repeat.js';
import { store } from '../../../state/store';
import { getTranslation } from '../../../i18n';
import { BlogCategory, BlogComment, BlogPost, BlogPostStatus } from '../../../types';
import { effectivePresence } from '../../../domain/presence-tokens';
import { eventValue } from '../../common/event-value';
import {
  buildBlogMarkdownFileName,
  downloadBlogPostMarkdown,
  ParsedBlogMarkdown,
  parseMarkdownToBlogDraft,
} from '../../../domain/blog-markdown';
import {
  buildBlogPrintDocumentHtml,
  collectPrintFontFaceCss,
  openBlogPrintWindow,
} from '../../../domain/blog-print';
import { MarkdownBlock, parseMarkdownBlocks } from '../../common/markdown';
import {
  iconArchive,
  iconArrowLeft,
  iconArrowUpRight,
  iconBookmark,
  iconChevronRight,
  iconCode,
  iconColumns,
  iconCornerUpLeft,
  iconDownload,
  iconEdit,
  iconEye,
  iconFeather,
  iconFilter,
  iconHeart,
  iconLink,
  iconImage,
  iconList,
  iconMessageSquare,
  iconPin,
  iconPlus,
  iconPrinter,
  iconSearch,
  iconSend,
  iconSettings,
  iconTrash,
  iconUpload,
  iconZoomIn,
  iconZoomOut,
} from '../../common/icons';
import '../../common/app-badge/app-badge';
import '../../common/app-button/app-button';
import '../../common/app-action-row/app-action-row';
import '../../common/app-cards-table/app-cards-table';
import '../../common/app-code-editor/app-code-editor';
import type { AppCodeEditor } from '../../common/app-code-editor/app-code-editor';
import '../../common/app-confirm-dialog/app-confirm-dialog';
import '../../common/app-data-table/app-data-table';
import '../../common/app-empty-state/app-empty-state';
import '../../common/app-filter-bar/app-filter-bar';
import '../../common/app-form-grid/app-form-grid';
import '../../common/app-input/app-input';
import '../../common/app-kpi-strip/app-kpi-strip';
import '../../common/app-link/app-link';
import '../../common/app-markdown/app-markdown';
import '../../common/app-menu-item/app-menu-item';
import '../../common/app-menu-header/app-menu-header';
import '../../common/app-file-dropzone/app-file-dropzone';
import { readBrowserFile } from '../../common/document-utils';
import type { MenuItemSelectDetail } from '../../common/app-menu-item/app-menu-item';
import '../../common/app-modal/app-modal';
import '../../common/app-page-header/app-page-header';
import '../../common/app-persona/app-persona';
import '../../common/app-section-card/app-section-card';
import '../../common/app-segmented-switch/app-segmented-switch';
import '../../common/app-select/app-select';
import '../../common/app-status-chip/app-status-chip';
import '../../common/app-switch/app-switch';
import '../../common/app-tab-item/app-tab-item';
import '../../common/app-tabs/app-tabs';
import '../../common/app-table-column/app-table-column';
import '../../common/app-textarea/app-textarea';
import '../../common/app-toggle-button/app-toggle-button';
import '../../common/app-toolbar/app-toolbar';
import '../../common/app-toolbar-button/app-toolbar-button';
import '../../common/app-toolbar-separator/app-toolbar-separator';
import '../../common/app-card-footer/app-card-footer';
import '../../dashboard/app-metric-card/app-metric-card';
import baseStyles from '../../../styles/base.css';
import tableStyles from '../../../styles/table.css';
import styles from './app-blog.css';
import tableContentStyles from './app-blog.table.content.css';
import cardContentStyles from './app-blog.content.css';

type BlogScopeFilter = 'all' | 'mine' | 'bookmarked' | 'drafts';
type BlogEditorMode = 'write' | 'split' | 'preview';

// fixed text-zoom set for the article reader: Zoom In / Out step through these
// factors, the menu lists them as checkable items (values are stable codes, §1)
const ZOOM_SCALES = [90, 100, 110, 125, 150, 175, 200];
// Zoom In / Out move the scale by 5% between the preset bounds; the dropdown
// keeps the fixed preset set as radio choices
const ZOOM_STEP = 5;

// inline images are embedded as base64 in the article text (no backend exists) and
// the blog list lives in one localStorage key, so picked files are capped at 250 KB
// (base64 adds ~33%); the i18n note names the same limit
const MAX_INLINE_IMAGE_BYTES = 250 * 1024;
const MAX_IMPORT_MD_BYTES = 1024 * 1024; // 1 MB

// topic outline entry: a heading block in document order, label stripped of
// inline markdown markup (bold / code / links / math) for the right rail
interface OutlineItem {
  level: number;
  label: string;
}

function plainHeadingText(raw: string): string {
  return raw
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\$([^$]*)\$/g, '$1')
    .replace(/~~([^~]+)~~/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .trim();
}

@customElement('app-blog')
export class AppBlog extends LitElement {
  @state() private posts: BlogPost[] = store.blogPosts;
  @state() private currentLang = store.customization.language;
  @state() private detailPostId: string = store.detailBlogPostId;
  @state() private globalSearch = store.searchQuery;
  @state() private localSearch = '';
  @state() private scopeFilter: BlogScopeFilter = 'all';
  @state() private categoryFilter: 'all' | BlogCategory = 'all';
  @state() private authorFilter = 'all';
  @state() private statusFilter: 'all' | BlogPostStatus = 'all';
  @state() private projectFilter = 'all';
  @state() private displayMode: 'cards' | 'table' = 'cards';
  @state() private filterVisible = true;
  @state() private currentPage = 1;
  @state() private cardPageSize = store.customization.cardGridPageSize;
  @state() private tablePageSize = store.customization.tablePageSize;

  // Comment composer state
  @state() private commentText = '';
  @state() private commentAuthorId = store.currentUserId || store.users[0]?.id || 'user-1';
  @state() private deletingComment: { postId: string; comment: BlogComment } | null = null;
  // Message being answered (one-level dialogues: a reply may answer any message of the post; the
  // top-level comment stays the root of its dialogue).
  @state() private replyToId: string | null = null;
  @state() private replyQuote = true;

  // Editor modal state
  @state() private modalOpen = false;
  @state() private editingPostId: string | null = null;
  @state() private editorMode: BlogEditorMode = 'split';
  // section tabs of the post editor modal: basic requisites vs text + preview
  @state() private activeSection: 'basic' | 'content' = 'basic';
  @state() private formTitle = '';
  @state() private formSubtitle = '';
  @state() private formContent = '';
  @state() private formAuthorId = store.currentUserId || store.users[0]?.id || 'user-1';
  @state() private formCategory: BlogCategory = 'engineering';
  @state() private formStatus: BlogPostStatus = 'published';
  @state() private formProjectId = '';
  @state() private formTags = '';
  @state() private formFeatured = false;
  @state() private formError = '';

  // markdown editor view options, toggled from the toolbar settings menu
  @state() private mdLineNumbers: 'on' | 'off' = 'off';
  @state() private mdWordWrap: 'on' | 'off' = 'on';
  // reader text zoom (percent of the fixed set below); it scales only the article
  // prose through app-markdown's scale hook, never the card chrome around it
  @state() private readerScale = 100;
  // outline section currently in view: index among the article's heading elements,
  // tracked from the page scroller; the right rail highlights it
  @state() private activeHeadingIndex = 0;
  // image insertion modal: source is a URL or a base64 data URL from a picked file
  @state() private imageModalOpen = false;
  @state() private imageUrl = '';
  @state() private imageAlt = '';
  @state() private imageFileName = '';
  @state() private imageFileSize = 0;
  @state() private imageDataUrl = '';
  @state() private imageError = '';
  // import .md modal state (supports both YAML Frontmatter and plain Markdown)
  @state() private importModalOpen = false;
  @state() private importFileName = '';
  @state() private importFileSize = 0;
  @state() private importParsed: ParsedBlogMarkdown | null = null;
  @state() private importError = '';
  // the code editor follows the active application theme (light gets a light
  // palette, every other theme — dark, cyberpunk, matrix, barbie, high-contrast —
  // keeps the dark base)
  @state() private editorTheme: 'dark' | 'light' = store.customization.theme === 'light' ? 'light' : 'dark';

  @state() private deletingPost: BlogPost | null = null;

  private unsubscribe?: () => void;
  // app-root's scrolling area, resolved once on mount (the scroll event does not
  // cross the shadow boundary, so the listener goes on the scroller element)
  private scroller: HTMLElement | null = null;

  static styles = [baseStyles, tableStyles, styles];

  connectedCallback() {
    super.connectedCallback();
    this.syncState();
    this.unsubscribe = store.subscribe(() => this.syncState());
    this.scroller = this.pageScroller();
    this.scroller?.addEventListener('scroll', this.handleScroll, { passive: true });
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    if (this.unsubscribe) this.unsubscribe();
    this.scroller?.removeEventListener('scroll', this.handleScroll);
    this.scroller = null;
  }

  private syncState() {
    this.posts = store.blogPosts;
    this.currentLang = store.customization.language;
    this.editorTheme = store.customization.theme === 'light' ? 'light' : 'dark';
    // switching articles resets the outline tracking
    if (this.detailPostId !== store.detailBlogPostId) this.activeHeadingIndex = 0;
    this.detailPostId = store.detailBlogPostId;
    this.globalSearch = store.searchQuery;
    this.currentPage = store.activeView === 'blog' ? store.activePage : 1;
    this.cardPageSize = store.customization.cardGridPageSize;
    this.tablePageSize = store.customization.tablePageSize;
    const mode = store.viewModeFor('blog');
    this.displayMode = mode === 'table' ? 'table' : 'cards';
    if (!store.users.some((u) => u.id === this.commentAuthorId)) {
      this.commentAuthorId = store.currentUserId || store.users[0]?.id || 'user-1';
    }
    // strict-mode fallback: filters pointing at records that no longer exist in the store would keep
    // their selects on the placeholder and leave the list silently empty, so stale values fall back to
    // "all". The check runs against the same lists the filter options are built from.
    if (this.authorFilter !== 'all' && !store.users.some((u) => u.id === this.authorFilter)) {
      this.authorFilter = 'all';
    }
    if (
      this.projectFilter !== 'all' &&
      !store.projects.some((p) => p.id === this.projectFilter && store.canInProject('workspace:project:view', p.id))
    ) {
      this.projectFilter = 'all';
    }
  }

  private currentUserId(): string {
    return store.currentUserId || store.users[0]?.id || 'user-1';
  }

  private formatDate(iso: string): string {
    const ms = Date.parse(iso);
    if (Number.isNaN(ms)) return iso;
    return new Date(ms).toLocaleDateString(getTranslation(this.currentLang).common.locale, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }

  private formatDateTime(iso: string): string {
    const ms = Date.parse(iso);
    if (Number.isNaN(ms)) return iso;
    return new Date(ms).toLocaleString(getTranslation(this.currentLang).common.locale, {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  private countWords(markdown: string): number {
    return (markdown || '')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/[#>*`~\-\[\]()|]/g, ' ')
      .trim()
      .split(/\s+/)
      .filter(Boolean).length;
  }

  private getFilteredPosts(): BlogPost[] {
    const q = (this.localSearch || this.globalSearch).trim().toLowerCase();
    const uid = this.currentUserId();

    return this.posts
      .filter((post) => {
        if (this.scopeFilter === 'mine' && post.authorId !== uid) return false;
        if (this.scopeFilter === 'bookmarked' && !(post.bookmarkedByUserIds || []).includes(uid)) return false;
        if (this.scopeFilter === 'drafts' && post.status !== 'draft') return false;
        if (this.categoryFilter !== 'all' && post.category !== this.categoryFilter) return false;
        if (this.authorFilter !== 'all' && post.authorId !== this.authorFilter) return false;
        if (this.statusFilter !== 'all' && post.status !== this.statusFilter) return false;
        if (this.projectFilter !== 'all' && post.projectId !== this.projectFilter) return false;

        if (!q) return true;
        const author = store.users.find((u) => u.id === post.authorId);
        const proj = post.projectId ? store.projects.find((p) => p.id === post.projectId) : null;
        const haystack = [
          post.title || '',
          post.subtitle || '',
          post.content || '',
          (post.tags || []).join(' '),
          author?.name || '',
          author?.role || '',
          proj?.name || '',
          proj?.key || '',
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      })
      .sort((a, b) => {
        if (Boolean(a.featured) !== Boolean(b.featured)) return a.featured ? -1 : 1;
        const aDate = a.publishedAt || a.updatedAt || '';
        const bDate = b.publishedAt || b.updatedAt || '';
        return bDate.localeCompare(aDate);
      });
  }

  private toggleChecklistLine(post: BlogPost, lineIdx: number) {
    if (!store.can('knowledge:blog:edit', post.authorId)) return;
    const lines = post.content.split('\n');
    const target = lines[lineIdx];
    if (!target) return;
    if (/^- \[ \] /.test(target.trim())) {
      lines[lineIdx] = target.replace('- [ ] ', '- [x] ');
    } else if (/^- \[[xX]\] /.test(target.trim())) {
      lines[lineIdx] = target.replace(/- \[[xX]\] /, '- [ ] ');
    } else {
      return;
    }
    store.updateBlogPost({ ...post, content: lines.join('\n') });
  }

  private openCreateModal() {
    if (!store.can('knowledge:blog:create')) return;
    const t = getTranslation(this.currentLang).viewTexts.blog;
    this.editingPostId = null;
    this.editorMode = 'split';
    this.activeSection = 'basic';
    this.formTitle = '';
    this.formSubtitle = '';
    this.formContent = t.defaultTemplate;
    this.formAuthorId = this.currentUserId();
    this.formCategory = 'engineering';
    this.formStatus = 'published';
    this.formProjectId = '';
    this.formTags = '';
    this.formFeatured = false;
    this.formError = '';
    this.modalOpen = true;
  }

  private openEditModal(post: BlogPost) {
    if (!store.can('knowledge:blog:edit', post.authorId)) return;
    this.editingPostId = post.id;
    this.editorMode = 'split';
    this.activeSection = 'basic';
    this.formTitle = post.title;
    this.formSubtitle = post.subtitle;
    this.formContent = post.content;
    this.formAuthorId = post.authorId;
    this.formCategory = post.category;
    this.formStatus = post.status;
    this.formProjectId = post.projectId || '';
    this.formTags = post.tags.join(', ');
    this.formFeatured = Boolean(post.featured);
    this.formError = '';
    this.modalOpen = true;
  }

  // the modal moves to the portal when opened, so the editor is not in this
  // component's shadow tree — walk every shadow root to reach it
  private findMdEditor(): AppCodeEditor | null {
    const walk = (root: Document | ShadowRoot | HTMLElement): AppCodeEditor | null => {
      const direct = root.querySelector('#blog-md-editor');
      if (direct) {
        return direct as AppCodeEditor;
      }
      for (const el of Array.from(root.querySelectorAll('*'))) {
        const sr = (el as HTMLElement).shadowRoot;
        if (sr) {
          const found = walk(sr);
          if (found) {
            return found;
          }
        }
      }
      return null;
    };
    return walk(document.body);
  }

  private applyToolbarSnippet(prefix: string, suffix = '', placeholder = '') {
    const ed = this.findMdEditor()?.getEditor();
    const model = ed?.getModel();
    if (ed && model) {
      // Monaco semantics mirror the textarea wrapSelection: replace the current
      // selection with prefix+body+suffix (body = selected text or placeholder),
      // then re-select the inserted body so typing replaces the placeholder
      const sel = ed.getSelection();
      const start = sel ? model.getOffsetAt({ lineNumber: sel.startLineNumber, column: sel.startColumn }) : model.getValueLength();
      const end = sel ? model.getOffsetAt({ lineNumber: sel.endLineNumber, column: sel.endColumn }) : model.getValueLength();
      const selected = model.getValue().substring(start, end) || placeholder;
      const inserted = `${prefix}${selected}${suffix}`;
      const pos = model.getPositionAt(end);
      ed.executeEdits('toolbar', [
        {
          range: {
            startLineNumber: sel ? sel.startLineNumber : pos.lineNumber,
            startColumn: sel ? sel.startColumn : pos.column,
            endLineNumber: sel ? sel.endLineNumber : pos.lineNumber,
            endColumn: sel ? sel.endColumn : pos.column,
          },
          text: inserted,
          forceMoveMarkers: true,
        },
      ]);
      if (selected.length > 0) {
        const bodyStart = model.getPositionAt(start + prefix.length);
        const bodyEnd = model.getPositionAt(start + prefix.length + selected.length);
        ed.setSelection({
          startLineNumber: bodyStart.lineNumber,
          startColumn: bodyStart.column,
          endLineNumber: bodyEnd.lineNumber,
          endColumn: bodyEnd.column,
        });
      }
      ed.focus();
      return;
    }
    // editor not loaded yet — append to the buffer (textarea fallback semantics)
    const sep = this.formContent && !this.formContent.endsWith('\n') ? '\n' : '';
    this.formContent = `${this.formContent}${sep}${prefix}${placeholder}${suffix}`;
  }

  private savePost(forceStatus?: BlogPostStatus) {
    const t = getTranslation(this.currentLang);
    if (!this.formTitle.trim() || !this.formContent.trim()) {
      this.formError = t.common.required;
      return;
    }
    const tags = this.formTags
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const nextStatus = forceStatus || this.formStatus;

    if (this.editingPostId) {
      const prev = this.posts.find((p) => p.id === this.editingPostId);
      if (!prev || !store.can('knowledge:blog:edit', prev.authorId)) return;
      const authorId = store.can('system:rbac:manage') ? (this.formAuthorId || prev.authorId) : prev.authorId;
      store.updateBlogPost({
        ...prev,
        title: this.formTitle.trim(),
        subtitle: this.formSubtitle.trim(),
        content: this.formContent,
        authorId,
        category: this.formCategory,
        status: nextStatus,
        tags,
        projectId: this.formProjectId || undefined,
        featured: this.formFeatured,
      });
    } else {
      if (!store.can('knowledge:blog:create')) return;
      const authorId = store.can('system:rbac:manage')
        ? (this.formAuthorId || this.currentUserId())
        : this.currentUserId();
      store.addBlogPost({
        title: this.formTitle.trim(),
        subtitle: this.formSubtitle.trim(),
        content: this.formContent,
        authorId,
        category: this.formCategory,
        status: nextStatus,
        tags,
        projectId: this.formProjectId || undefined,
        featured: this.formFeatured,
      });
    }
    this.modalOpen = false;
  }

  private submitComment(postId: string, replyToId?: string, quote?: boolean) {
    if (!store.can('knowledge:blog:create')) return;
    if (!this.commentText.trim()) return;
    const authorId = store.can('system:rbac:manage')
      ? this.commentAuthorId
      : this.currentUserId();
    store.addBlogComment(postId, this.commentText, authorId, replyToId, quote);
    this.commentText = '';
    if (replyToId) {
      this.replyToId = null;
      this.replyQuote = true;
    }
  }

  private exportPostMarkdown(post: BlogPost) {
    const t = getTranslation(this.currentLang);
    const author = store.users.find((u) => u.id === post.authorId);
    const project = post.projectId ? store.projects.find((p) => p.id === post.projectId) : undefined;
    const fileName = downloadBlogPostMarkdown(post, { author, project });
    store.addNotification('success', t.storeTexts.blog.title, t.viewTexts.blog.exportedNotification(fileName));
  }

  // PDF export runs through the browser print dialog (the "Save as PDF" printer):
  // the reader's rendered prose is serialized from app-markdown's shadow tree and
  // printed with its own stylesheet on white A4 paper, so formulas, tables, code
  // and base64 images come out exactly as read
  private exportPostPdf(post: BlogPost) {
    const t = getTranslation(this.currentLang);
    const b = t.viewTexts.blog;
    // serialize the rendered prose from app-markdown's shadow tree; the reader
    // zoom is a reading preference, not part of the printed layout
    const shadow = this.renderRoot.querySelector('app-markdown')?.shadowRoot;
    const prose = shadow?.querySelector('.prose');
    if (!shadow || !prose) return;
    const proseClone = prose.cloneNode(true) as HTMLElement;
    proseClone.removeAttribute('style');
    // app-markdown + katex styles travel with the shadow tree as cssText
    const proseCss = Array.from(shadow.adoptedStyleSheets)
      .map((sheet) => Array.from(sheet.cssRules).map((rule) => rule.cssText).join('\n'))
      .join('\n');
    const fileName = buildBlogMarkdownFileName(post).replace(/\.md$/, '.pdf');
    const printWindow = openBlogPrintWindow(
      buildBlogPrintDocumentHtml({
        post,
        author: store.users.find((u) => u.id === post.authorId),
        project: post.projectId ? store.projects.find((p) => p.id === post.projectId) : undefined,
        appName: t.common.appName,
        lang: this.currentLang,
        categoryLabel: t.blog.categories[post.category] || post.category,
        statusLabel: t.blog.statuses[post.status],
        dateText: this.formatDate(post.publishedAt || post.updatedAt),
        readTimeText: b.readTimeMinutes(store.estimateReadingTimeMin(post.content)),
        footerText: b.pdfFooterNote(this.formatDateTime(new Date().toISOString())),
        barHintText: b.pdfBarHint(post.title),
        barPrintLabel: b.pdfBarPrintBtn,
        fileName,
        proseHtml: proseClone.innerHTML,
        proseCss,
        fontFaceCss: collectPrintFontFaceCss(),
      })
    );
    if (!printWindow) {
      store.addNotification('warning', t.storeTexts.blog.title, b.pdfBlockedError);
      return;
    }
    store.addNotification('success', t.storeTexts.blog.title, b.pdfDialogNotification(fileName));
  }

  // the app scrolls an inner container inside app-root's shadow DOM; the scroll
  // event does not cross shadow boundaries, so the outline spy listens on the
  // scroller element itself, resolved from app-blog's shadow root upward
  private pageScroller(): HTMLElement | null {
    const root = this.getRootNode() as ShadowRoot;
    for (const el of Array.from(root.querySelectorAll('*'))) {
      const cs = getComputedStyle(el);
      if (/(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 1) {
        return el as HTMLElement;
      }
    }
    return null;
  }

  private handleScroll = () => {
    const heads = this.articleHeadings();
    if (!heads || heads.length === 0) return;
    const top = this.scroller ? this.scroller.getBoundingClientRect().top : 0;
    let idx = 0;
    heads.forEach((head, i) => {
      if (head.getBoundingClientRect().top - top <= 96) idx = i;
    });
    if (idx !== this.activeHeadingIndex) this.activeHeadingIndex = idx;
  };

  // heading elements of the rendered article, in document order — the same order
  // as the heading blocks the outline is built from
  private articleHeadings(): NodeListOf<HTMLHeadingElement> | null {
    const md = this.renderRoot.querySelector('app-markdown');
    return md?.shadowRoot?.querySelectorAll('h1,h2,h3,h4,h5,h6') ?? null;
  }

  private outlineItems(post: BlogPost): OutlineItem[] {
    const items: OutlineItem[] = [];
    const walk = (blocks: MarkdownBlock[]) => {
      for (const block of blocks) {
        if (/^h[1-6]$/.test(block.type)) {
          items.push({ level: Number(block.type.slice(1)), label: plainHeadingText(block.text || '') });
        } else if (block.type === 'quote' && block.blocks) {
          // headings nested inside quotes are real heading elements in the shadow
          // tree, so the outline must keep them in the same order
          walk(block.blocks);
        }
      }
    };
    walk(parseMarkdownBlocks(post.content));
    return items;
  }

  private scrollToHeading(index: number) {
    const target = this.articleHeadings()?.[index];
    if (!target) return;
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    this.activeHeadingIndex = index;
  }

  private exportEditorDraftMarkdown() {
    const t = getTranslation(this.currentLang);
    const existing = this.editingPostId ? this.posts.find((p) => p.id === this.editingPostId) : undefined;
    const now = new Date().toISOString();
    const tags = this.formTags
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const draftPost: BlogPost = {
      id: existing?.id || `draft-${Date.now().toString().slice(-6)}`,
      title: this.formTitle.trim() || existing?.title || t.viewTexts.blog.importMetaTitleLabel,
      subtitle: this.formSubtitle.trim(),
      content: this.formContent,
      authorId: this.formAuthorId || this.currentUserId(),
      category: this.formCategory,
      status: this.formStatus,
      tags,
      projectId: this.formProjectId || undefined,
      featured: this.formFeatured,
      likedByUserIds: existing?.likedByUserIds || [],
      bookmarkedByUserIds: existing?.bookmarkedByUserIds || [],
      viewsCount: existing?.viewsCount || 0,
      comments: existing?.comments || [],
      publishedAt: existing?.publishedAt || (this.formStatus === 'published' ? now : undefined),
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };
    this.exportPostMarkdown(draftPost);
  }

  private openImportModal() {
    if (!store.can('knowledge:blog:create')) return;
    this.importFileName = '';
    this.importFileSize = 0;
    this.importParsed = null;
    this.importError = '';
    this.importModalOpen = true;
  }

  private async readMarkdownFileText(file: File): Promise<{ ok: true; text: string } | { ok: false; error: string }> {
    const b = getTranslation(this.currentLang).viewTexts.blog;
    if (file.size > MAX_IMPORT_MD_BYTES) {
      return { ok: false, error: b.importFileTooLargeError };
    }
    const payload = await readBrowserFile(file);
    let raw = payload.textContent;
    if (raw === undefined) {
      try {
        raw = await file.text();
      } catch {
        raw = undefined;
      }
    }
    if (raw === undefined || raw.includes('\u0000')) {
      return { ok: false, error: b.importInvalidFileError };
    }
    return { ok: true, text: raw };
  }

  private async handleImportMdFile(file: File) {
    const res = await this.readMarkdownFileText(file);
    if (!res.ok) {
      this.importError = res.error;
      this.importParsed = null;
      this.importFileName = '';
      this.importFileSize = 0;
      return;
    }
    const accessibleProjects = store.projects.filter((p) =>
      store.canInProject('workspace:project:view', p.id)
    );
    const parsed = parseMarkdownToBlogDraft(res.text, file.name, {
      users: store.users,
      projects: accessibleProjects,
      fallbackAuthorId: this.currentUserId(),
    });
    this.importFileName = file.name;
    this.importFileSize = file.size;
    this.importParsed = parsed;
    this.importError = '';
  }

  private applyImportToEditor() {
    if (!store.can('knowledge:blog:create') || !this.importParsed) return;
    const parsed = this.importParsed;
    const canManageRbac = store.can('system:rbac:manage');
    this.editingPostId = null;
    this.editorMode = 'split';
    this.activeSection = parsed.content.trim() ? 'content' : 'basic';
    this.formTitle = parsed.title;
    this.formSubtitle = parsed.subtitle;
    this.formContent = parsed.content;
    this.formAuthorId = canManageRbac ? parsed.authorId : this.currentUserId();
    this.formCategory = parsed.category;
    this.formStatus = parsed.status;
    this.formProjectId = parsed.projectId || '';
    this.formTags = parsed.tags.join(', ');
    this.formFeatured = parsed.featured;
    this.formError = '';
    this.importModalOpen = false;
    this.modalOpen = true;
  }

  private commitImportImmediately() {
    if (!store.can('knowledge:blog:create') || !this.importParsed) return;
    const b = getTranslation(this.currentLang).viewTexts.blog;
    const parsed = this.importParsed;
    if (!parsed.content.trim()) {
      this.importError = b.importEmptyContentError;
      return;
    }
    const canManageRbac = store.can('system:rbac:manage');
    const created = store.addBlogPost({
      title: parsed.title,
      subtitle: parsed.subtitle,
      content: parsed.content,
      authorId: canManageRbac ? parsed.authorId : this.currentUserId(),
      category: parsed.category,
      status: parsed.status,
      tags: parsed.tags,
      projectId: parsed.projectId,
      featured: parsed.featured,
    });
    if (created) {
      this.importModalOpen = false;
    }
  }

  private triggerEditorLoadMd() {
    const input = this.shadowRoot?.querySelector('#blog-editor-md-input') as HTMLInputElement | null;
    input?.click();
  }

  private async handleEditorMdFileChange(e: Event) {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const t = getTranslation(this.currentLang);
    const b = t.viewTexts.blog;
    const res = await this.readMarkdownFileText(file);
    if (!res.ok) {
      this.formError = res.error;
      return;
    }
    const accessibleProjects = store.projects.filter((p) =>
      store.canInProject('workspace:project:view', p.id)
    );
    const parsed = parseMarkdownToBlogDraft(res.text, file.name, {
      users: store.users,
      projects: accessibleProjects,
      fallbackAuthorId: this.formAuthorId || this.currentUserId(),
    });
    this.formContent = parsed.content;
    if (parsed.hasFrontmatter) {
      if (parsed.title) this.formTitle = parsed.title;
      if (parsed.subtitle) this.formSubtitle = parsed.subtitle;
      this.formCategory = parsed.category;
      this.formStatus = parsed.status;
      if (parsed.tags.length > 0) this.formTags = parsed.tags.join(', ');
      if (parsed.projectId !== undefined) this.formProjectId = parsed.projectId;
      this.formFeatured = parsed.featured;
      if (store.can('system:rbac:manage')) {
        this.formAuthorId = parsed.authorId;
      }
    } else if (!this.formTitle.trim() && parsed.title) {
      this.formTitle = parsed.title;
    }
    this.formError = '';
    store.addNotification('info', t.storeTexts.blog.title, b.importLoadedToEditorNote(file.name));
  }

  render() {
    const t = getTranslation(this.currentLang);
    const activePost = this.detailPostId
      ? this.posts.find((p) => p.id === this.detailPostId) || null
      : null;

    return html`
      <input
        id="blog-editor-md-input"
        class="hidden-file-input"
        type="file"
        accept=".md,.markdown,text/markdown,text/plain"
        @change="${(e: Event) => {
          void this.handleEditorMdFileChange(e);
        }}"
      />
      ${activePost ? this.renderReader(activePost, t) : this.renderBrowseFeed(t)}
      ${this.renderImportModal(t)}
      ${this.renderEditorModal(t)}
      ${this.renderImageModal(t)}
      ${this.renderDeleteDialogs(t)}
    `;
  }

  private renderBrowseFeed(t: ReturnType<typeof getTranslation>) {
    const b = t.viewTexts.blog;
    const catLabels = t.blog.categories;
    const statusLabels = t.blog.statuses;
    const filtered = this.getFilteredPosts();
    const uid = this.currentUserId();

    const totalCount = this.posts.length;
    const publishedCount = this.posts.filter((p) => p.status === 'published').length;
    const uniqueAuthors = new Set(this.posts.map((p) => p.authorId)).size;
    const draftCount = this.posts.filter((p) => p.status === 'draft').length;
    const totalReactions = this.posts.reduce(
      (acc, p) => acc + p.likedByUserIds.length + (p.comments?.length || 0),
      0
    );
    const totalViews = this.posts.reduce((acc, p) => acc + (p.viewsCount || 0), 0);

    const categoryOptions = [
      { value: 'all', label: b.filterAllCategories },
      ...(Object.keys(catLabels) as BlogCategory[]).map((cat) => ({
        value: cat,
        label: catLabels[cat],
      })),
    ];

    const authorOptions = [
      { value: 'all', label: b.filterAllAuthors },
      ...store.users.map((u) => ({ value: u.id, label: u.name })),
    ];

    const statusOptions = [
      { value: 'all', label: b.filterAllStatuses },
      ...(Object.keys(statusLabels) as BlogPostStatus[]).map((st) => ({
        value: st,
        label: statusLabels[st],
      })),
    ];

    const canCreate = store.can('knowledge:blog:create');
    const accessibleProjects = store.projects.filter((p) =>
      store.canInProject('workspace:project:view', p.id)
    );
    const projectOptions = [
      { value: 'all', label: b.filterAllProjects },
      ...accessibleProjects.map((p) => ({ value: p.id, label: `[${p.key}] ${p.name}`, color: p.color })),
    ];

    return html`
      <app-page-header caption="${t.navigation.blog}" subtitle="${t.viewTexts.pageSubtitles.blog}">
        <span slot="icon">${iconFeather(28)}</span>
        ${canCreate
          ? html`
              <app-button
                slot="actions"
                variant="secondary"
                size="md"
                title="${b.importMarkdownTitle}"
                @click="${() => this.openImportModal()}"
              >
                <span slot="start">${iconUpload(16)}</span>
                <span>${b.importMarkdownBtn}</span>
              </app-button>
              <app-button slot="actions" variant="primary" size="md" @click="${() => this.openCreateModal()}">
                <span slot="start">${iconPlus(16)}</span>
                <span>${b.newArticleButton}</span>
              </app-button>
            `
          : ''}
      </app-page-header>

      <app-kpi-strip columns="4">
        <app-metric-card
          size="compact"
          label="${b.kpiTotalPosts}"
          value="${String(totalCount)}"
          subtitle="${b.kpiPublishedHint(publishedCount)}"
        ></app-metric-card>
        <app-metric-card
          size="compact"
          label="${b.kpiAuthors}"
          value="${String(uniqueAuthors)}"
          subtitle="${b.kpiAuthorsHint(store.users.length)}"
        ></app-metric-card>
        <app-metric-card
          size="compact"
          label="${b.kpiDrafts}"
          value="${String(draftCount)}"
          subtitle="${b.kpiDraftsHint}"
          valueColor="${draftCount > 0 ? 'var(--color-warning, #f59e0b)' : 'var(--text-primary)'}"
        ></app-metric-card>
        <app-metric-card
          size="compact"
          label="${b.kpiEngagement}"
          value="${String(totalReactions)}"
          subtitle="${b.kpiEngagementHint(totalViews)}"
          valueColor="var(--color-success, #10b981)"
        ></app-metric-card>
      </app-kpi-strip>

      <div class="mode-row">
        <app-segmented-switch
          size="sm"
          .value="${this.scopeFilter}"
          .options="${[
            { value: 'all', label: b.scopeAll },
            { value: 'mine', label: b.scopeMine },
            { value: 'bookmarked', label: b.scopeBookmarked },
            { value: 'drafts', label: b.scopeDrafts },
          ]}"
          @change="${(e: CustomEvent<{ value: string }>) => {
            this.scopeFilter = eventValue(e) as BlogScopeFilter;
            this.currentPage = 1;
            store.setActivePage(1, false);
          }}"
        ></app-segmented-switch>

        <app-segmented-switch
          size="sm"
          .value="${this.displayMode}"
          .options="${[
            { value: 'cards', label: b.viewCards },
            { value: 'table', label: b.viewTable },
          ]}"
          @change="${(e: CustomEvent<{ value: string }>) => {
            const next = eventValue(e) === 'table' ? 'table' : 'cards';
            this.displayMode = next;
            this.currentPage = 1;
            store.setActivePage(1, false);
            store.setViewMode('blog', next);
          }}"
        ></app-segmented-switch>

        <app-toggle-button
          size="sm"
          ?pressed="${this.filterVisible}"
          @change="${(e: CustomEvent<{ pressed: boolean }>) => (this.filterVisible = e.detail.pressed)}"
        >
          <span slot="start">${iconFilter(14)}</span>
          <span>${t.common.filterToggle}</span>
        </app-toggle-button>
      </div>

      ${this.filterVisible
        ? html`
            <app-filter-bar
              style="--filter-search-min: 280px; --filter-search-max: 280px;"
              placeholder="${b.searchPlaceholder}"
              .searchValue="${this.localSearch}"
              show-reset
              .filters="${[
                {
                  key: 'category',
                  options: categoryOptions,
                },
                {
                  key: 'author',
                  options: authorOptions,
                },
                {
                  key: 'status',
                  options: statusOptions,
                },
                {
                  key: 'project',
                  options: projectOptions,
                },
              ]}"
              .values="${{
                category: this.categoryFilter,
                author: this.authorFilter,
                status: this.statusFilter,
                project: this.projectFilter,
              }}"
              @search-change="${(e: CustomEvent<{ value: string }>) => {
                this.localSearch = eventValue(e);
                this.currentPage = 1;
                store.setActivePage(1, false);
              }}"
              @filter-change="${(e: CustomEvent<{ key: string; value: string }>) => {
                const { key } = e.detail;
                const value = eventValue(e);
                if (key === 'category') this.categoryFilter = value as 'all' | BlogCategory;
                if (key === 'author') this.authorFilter = value;
                if (key === 'status') this.statusFilter = value as 'all' | BlogPostStatus;
                if (key === 'project') this.projectFilter = value;
                this.currentPage = 1;
                store.setActivePage(1, false);
              }}"
              @reset="${() => {
                this.localSearch = '';
                this.categoryFilter = 'all';
                this.authorFilter = 'all';
                this.statusFilter = 'all';
                this.projectFilter = 'all';
                this.scopeFilter = 'all';
                this.currentPage = 1;
                store.setActivePage(1, false);
              }}"
            ></app-filter-bar>
          `
        : ''}
      ${filtered.length === 0
        ? html`
            <app-empty-state
              caption="${b.emptyTitle}"
              message="${b.emptySubtitle}"
            >
              <span slot="icon">${iconFeather(40)}</span>
              ${canCreate
                ? html`
                    <app-button slot="action" variant="secondary" size="sm" @click="${() => this.openImportModal()}">
                      <span slot="start">${iconUpload(14)}</span>
                      <span>${b.importMarkdownBtn}</span>
                    </app-button>
                    <app-button slot="action" variant="primary" size="sm" @click="${() => this.openCreateModal()}">
                      <span slot="start">${iconPlus(14)}</span>
                      <span>${b.newArticleButton}</span>
                    </app-button>
                  `
                : ''}
            </app-empty-state>
          `
        : this.displayMode === 'cards'
        ? this.renderCards(filtered, uid, t)
        : this.renderTable(filtered, uid, t)}
    `;
  }

  private renderCards(posts: BlogPost[], uid: string, t: ReturnType<typeof getTranslation>) {
    const b = t.viewTexts.blog;
    const catLabels = t.blog.categories;

    const canViewEmployee = store.can('crm:employee:view');

    const cardRender = (row: Record<string, unknown>): TemplateResult => {
      const post = row as unknown as BlogPost;
      const author = store.users.find((u) => u.id === post.authorId);
      const proj = post.projectId ? store.projects.find((p) => p.id === post.projectId) : null;
      const canViewProject = proj ? store.canInProject('workspace:project:view', proj.id) : false;
      const canEditPost = store.can('knowledge:blog:edit', post.authorId);
      const canDeletePost = store.can('knowledge:blog:delete', post.authorId);
      const isLiked = (post.likedByUserIds || []).includes(uid);
      const isBookmarked = (post.bookmarkedByUserIds || []).includes(uid);
      const readMin = store.estimateReadingTimeMin(post.content);
      const displayDate = this.formatDate(post.publishedAt || post.updatedAt);

      return html`
        <div class="blog-card-top">
          <app-persona
            size="24"
            .primaryText="${author?.name || post.authorId}"
            .secondaryText="${author?.role || author?.department || ''}"
            .presence="${author ? effectivePresence(author) : 'none'}"
            @click="${() => canViewEmployee && author && store.openEmployeeDetail(author.id)}"
          ></app-persona>

          <div class="blog-status-cluster">
            ${post.featured
              ? html`<span class="blog-featured-mark">${iconPin(13)} ${b.featuredLabel}</span>`
              : ''}
            <app-status-chip domain="blog" status="${post.status}" size="sm"></app-status-chip>
          </div>
        </div>

        <button
          type="button"
          class="blog-title-btn"
          @click="${() => store.selectBlogPost(post.id)}"
        >
          ${post.title}
        </button>

        ${post.subtitle ? html`<p class="blog-excerpt">${post.subtitle}</p>` : ''}

        <div class="blog-meta-line">
          <span class="blog-meta-cat">${catLabels[post.category] || post.category}</span>
          ${proj
            ? html`
                <span>·</span>
                ${canViewProject
                  ? html`
                      <button
                        type="button"
                        class="blog-meta-link"
                        @click="${() => store.openProjectDetail(proj.id)}"
                      >
                        ${proj.key} · ${proj.name}
                      </button>
                    `
                  : html`<span>${proj.key} · ${proj.name}</span>`}
              `
            : ''}
          <span>·</span>
          <span>${b.readTimeMinutes(readMin)}</span>
          <span>·</span>
          <span>${displayDate}</span>
        </div>

        ${(post.tags || []).length > 0
          ? html`<div class="blog-tags-line">${post.tags.map((tag) => `#${tag}`).join(' · ')}</div>`
          : ''}

        <app-card-footer class="post-footer">
          <button
            slot="start"
            type="button"
            class="blog-stat-btn ${isLiked ? 'is-liked' : ''}"
            title="${b.likeBtn}"
            @click="${() => store.toggleLikeBlogPost(post.id)}"
          >
            ${iconHeart(13)}
            <span>${(post.likedByUserIds || []).length}</span>
          </button>
          <button
            slot="start"
            type="button"
            class="blog-stat-btn"
            @click="${() => store.selectBlogPost(post.id)}"
          >
            ${iconMessageSquare(13)}
            <span>${post.comments?.length || 0}</span>
          </button>
          <button
            slot="start"
            type="button"
            class="blog-stat-btn ${isBookmarked ? 'is-bookmarked' : ''}"
            title="${isBookmarked ? b.bookmarkedBtn : b.bookmarkBtn}"
            @click="${() => store.toggleBookmarkBlogPost(post.id)}"
          >
            ${iconBookmark(13, isBookmarked)}
          </button>
          <span slot="start" class="blog-stat-muted">
            ${iconEye(13)}
            <span>${post.viewsCount || 0}</span>
          </span>

          <app-button
            slot="end"
            action="view"
            size="sm"
            variant="icon"
            title="${b.readArticleBtn}"
            @click="${() => store.selectBlogPost(post.id)}"
          >
            <span slot="start">${iconChevronRight(15)}</span>
          </app-button>
          <app-button
            slot="end"
            size="sm"
            variant="icon"
            title="${b.exportMarkdownTitle}"
            @click="${() => this.exportPostMarkdown(post)}"
          >
            <span slot="start">${iconDownload(14)}</span>
          </app-button>
          ${canEditPost
            ? html`
                <app-button
                  slot="end"
                  size="sm"
                  variant="icon"
                  title="${t.common.edit}"
                  @click="${() => this.openEditModal(post)}"
                >
                  <span slot="start">${iconEdit(14)}</span>
                </app-button>
              `
            : ''}
          ${canDeletePost
            ? html`
                <app-button
                  slot="end"
                  size="sm"
                  variant="icon"
                  action="delete"
                  title="${t.common.delete}"
                  @click="${() => (this.deletingPost = post)}"
                >
                  <span slot="start">${iconTrash(14)}</span>
                </app-button>
              `
            : ''}
        </app-card-footer>
      `;
    };

    return html`
      <app-cards-table
        .rows="${posts as unknown as Record<string, unknown>[]}"
        .cardRender="${cardRender}"
        .contentStyles="${cardContentStyles}"
        page-size="${this.cardPageSize}"
        page="${this.currentPage}"
        locale="${t.common.locale}"
        empty-title="${b.emptyTitle}"
        @page-change="${(e: CustomEvent<{ page: number }>) => {
          this.currentPage = e.detail.page;
          store.setActivePage(e.detail.page);
          this.scrollTop = 0;
        }}"
        @page-size-change="${(e: CustomEvent<{ pageSize: number }>) => {
          this.currentPage = 1;
          store.setCardGridPageSize(e.detail.pageSize);
          store.setActivePage(1, false);
        }}"
      ></app-cards-table>
    `;
  }

  private renderTable(posts: BlogPost[], uid: string, t: ReturnType<typeof getTranslation>) {
    const b = t.viewTexts.blog;
    const catLabels = t.blog.categories;

    const canViewEmployee = store.can('crm:employee:view');

    const articleCell = (row: Record<string, unknown>) => {
      const post = row as unknown as BlogPost;
      return html`
        <div>
          <button
            type="button"
            class="blog-tbl-title-btn"
            @click="${() => store.selectBlogPost(post.id)}"
          >
            ${post.featured ? html`${iconPin(12)} ` : ''}${post.title}
          </button>
          ${post.subtitle ? html`<div class="blog-tbl-sub">${post.subtitle}</div>` : ''}
          ${(post.tags || []).length > 0
            ? html`<div class="td-title-sub">${post.tags.map((tag) => `#${tag}`).join(' · ')}</div>`
            : ''}
        </div>
      `;
    };

    const authorCell = (row: Record<string, unknown>) => {
      const post = row as unknown as BlogPost;
      const author = store.users.find((u) => u.id === post.authorId);
      return html`
        <app-persona
          size="24"
          .primaryText="${author?.name || post.authorId}"
          .secondaryText="${author?.role || ''}"
          .presence="${author ? effectivePresence(author) : 'none'}"
          @click="${() => canViewEmployee && author && store.openEmployeeDetail(author.id)}"
        ></app-persona>
      `;
    };

    const categoryCell = (row: Record<string, unknown>) => {
      const post = row as unknown as BlogPost;
      const proj = post.projectId ? store.projects.find((p) => p.id === post.projectId) : null;
      return html`
        <div>
          <div class="td-title-main">${catLabels[post.category] || post.category}</div>
          ${proj ? html`<div class="td-title-sub">${proj.key} · ${proj.name}</div>` : ''}
        </div>
      `;
    };

    const metricsCell = (row: Record<string, unknown>) => {
      const post = row as unknown as BlogPost;
      const readMin = store.estimateReadingTimeMin(post.content);
      const isLiked = (post.likedByUserIds || []).includes(uid);
      return html`
        <div class="blog-tbl-metrics">
          <span>${b.readTimeMinutes(readMin)}</span>
          <span class="blog-tbl-metric ${isLiked ? 'is-liked' : ''}">
            ${iconHeart(13)} ${(post.likedByUserIds || []).length}
          </span>
          <span class="blog-tbl-metric">
            ${iconMessageSquare(13)} ${post.comments?.length || 0}
          </span>
          <span class="blog-tbl-metric">
            ${iconEye(13)} ${post.viewsCount || 0}
          </span>
        </div>
      `;
    };

    const updatedCell = (row: Record<string, unknown>) => {
      const post = row as unknown as BlogPost;
      return html`<span class="dates-cell">${this.formatDate(post.publishedAt || post.updatedAt)}</span>`;
    };

    const statusCell = (row: Record<string, unknown>) => {
      const post = row as unknown as BlogPost;
      return html`<app-status-chip domain="blog" status="${post.status}" size="sm"></app-status-chip>`;
    };

    const actionsCell = (row: Record<string, unknown>) => {
      const post = row as unknown as BlogPost;
      const isBookmarked = (post.bookmarkedByUserIds || []).includes(uid);
      const canEditPost = store.can('knowledge:blog:edit', post.authorId);
      const canDeletePost = store.can('knowledge:blog:delete', post.authorId);
      return html`
        <app-action-row size="sm">
          <app-button
            slot="end"
            size="sm"
            variant="icon"
            title="${b.readArticleBtn}"
            @click="${() => store.selectBlogPost(post.id)}"
          >
            <span slot="start">${iconEye(14)}</span>
          </app-button>
          <app-button
            slot="end"
            size="sm"
            variant="icon"
            title="${isBookmarked ? b.bookmarkedBtn : b.bookmarkBtn}"
            @click="${() => store.toggleBookmarkBlogPost(post.id)}"
          >
            <span slot="start">${iconBookmark(14, isBookmarked)}</span>
          </app-button>
          <app-button
            slot="end"
            size="sm"
            variant="icon"
            title="${b.exportMarkdownTitle}"
            @click="${() => this.exportPostMarkdown(post)}"
          >
            <span slot="start">${iconDownload(14)}</span>
          </app-button>
          ${canEditPost
            ? html`
                <app-button
                  slot="end"
                  size="sm"
                  variant="icon"
                  title="${t.common.edit}"
                  @click="${() => this.openEditModal(post)}"
                >
                  <span slot="start">${iconEdit(14)}</span>
                </app-button>
              `
            : ''}
          ${canDeletePost
            ? html`
                <app-button
                  slot="end"
                  size="sm"
                  variant="icon"
                  action="delete"
                  title="${t.common.delete}"
                  @click="${() => (this.deletingPost = post)}"
                >
                  <span slot="start">${iconTrash(14)}</span>
                </app-button>
              `
            : ''}
        </app-action-row>
      `;
    };

    return html`
      <div class="table-card">
        <app-data-table
          .contentStyles="${tableContentStyles}"
          .rows="${posts as unknown as Record<string, unknown>[]}"
          page-size="${this.tablePageSize}"
          page="${this.currentPage}"
          locale="${t.common.locale}"
          empty-title="${b.emptyTitle}"
          @page-change="${(e: CustomEvent<{ page: number }>) => {
            this.currentPage = e.detail.page;
            store.setActivePage(e.detail.page);
            this.scrollTop = 0;
          }}"
          @page-size-change="${(e: CustomEvent<{ pageSize: number }>) => {
            this.currentPage = 1;
            store.setTablePageSize(e.detail.pageSize);
            store.setActivePage(1, false);
          }}"
        >
          <app-table-column
            field="title"
            label="${b.thArticle}"
            .cellRender="${articleCell}"
          ></app-table-column>

          <app-table-column
            field="authorId"
            label="${b.thAuthor}"
            .cellRender="${authorCell}"
          ></app-table-column>

          <app-table-column
            field="category"
            label="${b.thCategory}"
            .cellRender="${categoryCell}"
          ></app-table-column>

          <app-table-column
            field="viewsCount"
            label="${b.thMetrics}"
            .cellRender="${metricsCell}"
          ></app-table-column>

          <app-table-column
            field="updatedAt"
            label="${b.thUpdated}"
            .cellRender="${updatedCell}"
          ></app-table-column>

          <app-table-column
            field="status"
            label="${b.thStatus}"
            .cellRender="${statusCell}"
          ></app-table-column>

          <app-table-column
            field=""
            label="${t.common.actions}"
            align="right"
            .cellRender="${actionsCell}"
          ></app-table-column>
        </app-data-table>
      </div>
    `;
  }

  private renderReader(post: BlogPost, t: ReturnType<typeof getTranslation>) {
    const b = t.viewTexts.blog;
    const catLabels = t.blog.categories;
    const uid = this.currentUserId();
    const author = store.users.find((u) => u.id === post.authorId);
    const proj = post.projectId ? store.projects.find((p) => p.id === post.projectId) : null;
    const canViewProject = proj ? store.canInProject('workspace:project:view', proj.id) : false;
    const canViewEmployee = store.can('crm:employee:view');
    const canEditPost = store.can('knowledge:blog:edit', post.authorId);
    const canDeletePost = store.can('knowledge:blog:delete', post.authorId);
    const canCreateComment = store.can('knowledge:blog:create');
    const canManageRbac = store.can('system:rbac:manage');
    const isLiked = post.likedByUserIds.includes(uid);
    const isBookmarked = post.bookmarkedByUserIds.includes(uid);
    const readMin = store.estimateReadingTimeMin(post.content);
    const displayDate = this.formatDate(post.publishedAt || post.updatedAt);
    // the outline lives in app-blog's own shadow DOM (next to the article), not
    // in app-markdown, so the PDF export never serializes it
    const outline = this.outlineItems(post);

    const authorOptions = store.users.map((u) => ({ value: u.id, label: u.name }));

    return html`
      <div class="reader-shell">
        <div class="reader-topbar">
          <app-button variant="ghost" size="sm" @click="${() => store.selectBlogPost('')}">
            <span slot="start">${iconArrowLeft(15)}</span>
            <span>${b.backToFeedBtn}</span>
          </app-button>

          <div class="reader-actions">
            <app-button
              variant="secondary"
              size="sm"
              title="${b.exportMarkdownTitle}"
              @click="${() => this.exportPostMarkdown(post)}"
            >
              <span slot="start">${iconDownload(14)}</span>
              <span>${b.exportMarkdownBtn}</span>
            </app-button>
            <app-button
              variant="secondary"
              size="sm"
              title="${b.exportPdfTitle}"
              @click="${() => this.exportPostPdf(post)}"
            >
              <span slot="start">${iconPrinter(14)}</span>
              <span>${b.exportPdfBtn}</span>
            </app-button>
            ${canEditPost
              ? html`
                  <app-button
                    variant="ghost"
                    size="sm"
                    title="${post.featured ? b.unfeatureBtn : b.featureBtn}"
                    @click="${() => store.toggleFeatureBlogPost(post.id)}"
                  >
                    <span slot="start">${iconPin(14)}</span>
                    <span>${post.featured ? b.unfeatureBtn : b.featureBtn}</span>
                  </app-button>

                  ${post.status !== 'published'
                    ? html`
                        <app-button
                          variant="secondary"
                          size="sm"
                          @click="${() => store.updateBlogPost({ ...post, status: 'published' })}"
                        >
                          <span>${b.publishBtn}</span>
                        </app-button>
                      `
                    : html`
                        <app-button
                          variant="ghost"
                          size="sm"
                          @click="${() => store.updateBlogPost({ ...post, status: 'archived' })}"
                        >
                          <span slot="start">${iconArchive(14)}</span>
                          <span>${b.archiveBtn}</span>
                        </app-button>
                      `}

                  <app-button variant="secondary" size="sm" @click="${() => this.openEditModal(post)}">
                    <span slot="start">${iconEdit(14)}</span>
                    <span>${t.common.edit}</span>
                  </app-button>
                `
              : ''}

            ${canDeletePost
              ? html`
                  <app-button
                    variant="icon"
                    size="sm"
                    action="delete"
                    title="${t.common.delete}"
                    @click="${() => (this.deletingPost = post)}"
                  >
                    <span slot="start">${iconTrash(15)}</span>
                  </app-button>
                `
              : ''}
          </div>
        </div>

        <div class="reader-body">
        <article class="reader-article-card">
          <div class="article-kicker-row">
            <div class="article-kicker-meta">
              <span class="article-category-label">${catLabels[post.category] || post.category}</span>
              ${post.featured
                ? html`
                    <span>·</span>
                    <span class="article-featured-label">${b.featuredLabel}</span>
                  `
                : ''}
              ${proj
                ? html`
                    <span>·</span>
                    ${canViewProject
                      ? html`
                          <app-link
                            class="link-inline-btn"
                            @click="${() => store.openProjectDetail(proj.id)}"
                          >
                            <span>${proj.key} · ${proj.name}</span>
                            <span slot="end">${iconArrowUpRight(13)}</span>
                          </app-link>
                        `
                      : html`<span>${proj.key} · ${proj.name}</span>`}
                  `
                : ''}
            </div>

            <app-status-chip domain="blog" status="${post.status}" size="md"></app-status-chip>
          </div>

          <h1 class="article-headline">${post.title}</h1>
          ${post.subtitle ? html`<p class="article-lead">${post.subtitle}</p>` : ''}

          <div class="article-byline">
            <app-persona
              size="40"
              .primaryText="${author?.name || post.authorId}"
              .secondaryText="${[author?.role, author?.department].filter(Boolean).join(' · ')}"
              .presence="${author ? effectivePresence(author) : 'none'}"
              @click="${() => canViewEmployee && author && store.openEmployeeDetail(author.id)}"
            ></app-persona>

            <div class="byline-stats">
              <span>${displayDate}</span>
              <span>·</span>
              <span>${b.readTimeMinutes(readMin)}</span>
              <span>·</span>
              <span>${post.viewsCount || 0} ${b.viewsSuffix}</span>
            </div>

            <!-- text zoom for the article prose only: icon-only step buttons moving
                 the scale by 5% plus a menu of the fixed preset factors (checkable
                 items, radio semantics) -->
            <app-toolbar size="sm" class="reader-zoom">
              <app-toolbar-button
                aria-label="${b.zoomOutLabel}"
                ?disabled="${this.readerScale <= ZOOM_SCALES[0]}"
                @click="${() => this.zoomStep(-1)}"
              >
                <span slot="start">${iconZoomOut(15)}</span>
              </app-toolbar-button>
              <app-toolbar-button
                aria-label="${b.textSizeLabel}"
                @select="${(e: CustomEvent<MenuItemSelectDetail>) => this.handleZoomSelect(e)}"
              >
                <span>${this.readerScale}%</span>
                <app-menu-header label="${b.textSizeLabel}"></app-menu-header>
                ${ZOOM_SCALES.map(
                  (pct) => html`
                    <app-menu-item
                      value="${pct}"
                      checkable
                      .checked="${this.readerScale === pct}"
                      label="${pct}%"
                    ></app-menu-item>
                  `
                )}
              </app-toolbar-button>
              <app-toolbar-button
                aria-label="${b.zoomInLabel}"
                ?disabled="${this.readerScale >= ZOOM_SCALES[ZOOM_SCALES.length - 1]}"
                @click="${() => this.zoomStep(1)}"
              >
                <span slot="start">${iconZoomIn(15)}</span>
              </app-toolbar-button>
            </app-toolbar>
          </div>

          <app-markdown
            .content="${post.content}"
            .scale="${this.readerScale / 100}"
            ?editable="${canEditPost}"
            @checklist-toggle="${(e: CustomEvent<{ line: number }>) =>
              this.toggleChecklistLine(post, e.detail.line)}"
          ></app-markdown>

          <div class="article-footer-row">
            <div class="article-tags">
              ${post.tags.length > 0 ? post.tags.map((tag) => `#${tag}`).join(' · ') : ''}
            </div>

            <div class="reaction-row">
              <button
                type="button"
                class="reaction-pill-btn ${isLiked ? 'is-liked' : ''}"
                @click="${() => store.toggleLikeBlogPost(post.id)}"
              >
                ${iconHeart(15)}
                <span>${b.likeBtn}</span>
                <span>(${post.likedByUserIds.length})</span>
              </button>

              <button
                type="button"
                class="reaction-pill-btn ${isBookmarked ? 'is-bookmarked' : ''}"
                @click="${() => store.toggleBookmarkBlogPost(post.id)}"
              >
                ${iconBookmark(15, isBookmarked)}
                <span>${isBookmarked ? b.bookmarkedBtn : b.bookmarkBtn}</span>
              </button>
            </div>
          </div>
        </article>

        ${outline.length > 0
          ? html`
              <aside class="reader-outline" aria-label="${b.outlineTitle}">
                <div class="outline-title">${iconList(14)}<span>${b.outlineTitle}</span></div>
                <nav class="outline-list">
                  ${outline.map(
                    (item, idx) => html`
                      <button
                        type="button"
                        class="outline-item lvl-${item.level} ${idx === this.activeHeadingIndex ? 'is-active' : ''}"
                        title="${item.label}"
                        @click="${() => this.scrollToHeading(idx)}"
                      >
                        <span>${item.label}</span>
                      </button>
                    `
                  )}
                </nav>
              </aside>
            `
          : ''}
        </div>

        <app-section-card caption="${b.commentsSectionTitle(post.comments?.length || 0)}">
          ${(post.comments || []).length === 0
            ? html`<div class="comments-empty">${b.commentsEmpty}</div>`
            : html`
                <div class="comments-thread">
                  ${repeat(
                    post.comments
                      .filter((c) => !c.replyToId)
                      .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
                    (root) => root.id,
                    (root) => {
                      const dialogue = post.comments
                        .filter((q) => {
                          let cur: BlogComment = q;
                          const byId = new Map(post.comments.map((x) => [x.id, x]));
                          while (cur.replyToId && byId.has(cur.replyToId)) {
                            cur = byId.get(cur.replyToId)!;
                          }
                          return cur.id === root.id;
                        })
                        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
                      const renderMessage = (c: BlogComment) => {
                        const cAuthor = store.users.find((u) => u.id === c.authorId);
                        const source = c.replyToId
                          ? post.comments.find((q) => q.id === c.replyToId)
                          : undefined;
                        const sourceAuthor = source
                          ? store.users.find((u) => u.id === source.authorId)
                          : undefined;
                        const canDeleteComment = store.can(
                          c.authorId === uid ? 'knowledge:blog:create' : 'knowledge:blog:delete',
                          c.authorId
                        );
                        return html`
                          <div class="comment-item ${c.replyToId ? 'comment-reply' : ''}">
                            <div class="comment-head">
                              <app-persona
                                size="24"
                                .primaryText="${cAuthor?.name || c.authorId}"
                                .presence="${cAuthor ? effectivePresence(cAuthor) : 'none'}"
                                @click="${() => canViewEmployee && cAuthor && store.openEmployeeDetail(cAuthor.id)}"
                              ></app-persona>

                              <div class="comment-head-right">
                                <span class="comment-time">${this.formatDateTime(c.createdAt)}</span>
                                ${canCreateComment
                                  ? html`
                                      <app-button
                                        size="sm"
                                        variant="icon"
                                        action="add"
                                        title="${b.replyBtn}"
                                        @click="${() => {
                                          this.replyToId = c.id;
                                          this.commentText = '';
                                        }}"
                                      >
                                        <span slot="start">${iconCornerUpLeft(13)}</span>
                                      </app-button>
                                    `
                                  : ''}
                                ${canDeleteComment
                                  ? html`
                                      <app-button
                                        size="sm"
                                        variant="icon"
                                        action="delete"
                                        title="${t.common.delete}"
                                        @click="${() => (this.deletingComment = { postId: post.id, comment: c })}"
                                      >
                                        <span slot="start">${iconTrash(13)}</span>
                                      </app-button>
                                    `
                                  : ''}
                              </div>
                            </div>
                            ${source
                              ? html`
                                  <span class="reply-to-chip">${b.replyToLabel(
                                    sourceAuthor?.name || source.authorId
                                  )}</span>
                                `
                              : ''}
                            ${source && c.quote
                              ? html`
                                  <blockquote class="comment-quote">
                                    <span class="quote-author">${sourceAuthor?.name ||
                                      source.authorId}</span>
                                    <p class="quote-text">${source.text}</p>
                                  </blockquote>
                                `
                              : ''}
                            <p class="comment-text">${c.text}</p>
                          </div>
                        `;
                      };
                      return html`
                        <div class="comment-root">
                          ${repeat(dialogue, (c) => c.id, (c) => renderMessage(c))}
                          ${canCreateComment && this.replyToId && dialogue.some((c) => c.id === this.replyToId)
                            ? html`
                                <div class="reply-composer">
                                  <span class="reply-to-chip">${b.replyToLabel(
                                    (() => {
                                      const target = post.comments.find((q) => q.id === this.replyToId);
                                      const tAuthor = target
                                        ? store.users.find((u) => u.id === target.authorId)
                                        : undefined;
                                      return tAuthor?.name || (target ? target.authorId : this.replyToId!);
                                    })()
                                  )}</span>
                                  <app-textarea
                                    rows="2"
                                    placeholder="${b.replyPlaceholder}"
                                    .value="${this.commentText}"
                                    @input="${(e: CustomEvent) => (this.commentText = eventValue(e))}"
                                  ></app-textarea>
                                  <app-switch
                                    size="sm"
                                    label="${b.quoteSourceLabel}"
                                    .checked="${this.replyQuote}"
                                    @change="${(e: CustomEvent<{ checked: boolean }>) =>
                                      (this.replyQuote = e.detail.checked)}"
                                  ></app-switch>
                                  <div class="reply-composer-actions">
                                    <app-button
                                      variant="ghost"
                                      size="sm"
                                      @click="${() => {
                                        this.replyToId = null;
                                        this.commentText = '';
                                        this.replyQuote = true;
                                      }}"
                                    >
                                      ${b.replyCancelBtn}
                                    </app-button>
                                    <app-button
                                      variant="primary"
                                      size="sm"
                                      ?disabled="${!this.commentText.trim()}"
                                      @click="${() => this.submitComment(post.id, this.replyToId!, this.replyQuote)}"
                                    >
                                      <span slot="start">${iconSend(14)}</span>
                                      <span>${b.replySubmitBtn}</span>
                                    </app-button>
                                  </div>
                                </div>
                              `
                            : ''}
                        </div>
                      `;
                    })}
                </div>
              `}

          ${!canCreateComment || this.replyToId
            ? ''
            : html`
                <div class="comment-composer">
                  <app-textarea
                    rows="3"
                    placeholder="${b.commentPlaceholder}"
                    .value="${this.commentText}"
                    @input="${(e: CustomEvent) => (this.commentText = eventValue(e))}"
                  ></app-textarea>

                  <div class="comment-composer-controls">
                    <div class="comment-author-select">
                      <app-select
                        label="${b.commentAuthorLabel}"
                        .value="${canManageRbac ? this.commentAuthorId : uid}"
                        ?disabled="${!canManageRbac}"
                        .options="${authorOptions}"
                        @change="${(e: CustomEvent) => (this.commentAuthorId = eventValue(e))}"
                      ></app-select>
                    </div>

                    <app-button
                      variant="primary"
                      size="md"
                      ?disabled="${!this.commentText.trim()}"
                      @click="${() => this.submitComment(post.id)}"
                    >
                      <span slot="start">${iconSend(14)}</span>
                      <span>${b.commentSubmitBtn}</span>
                    </app-button>
                  </div>
                </div>
              `}
        </app-section-card>
      </div>
    `;
  }

  private renderEditorModal(t: ReturnType<typeof getTranslation>) {
    const b = t.viewTexts.blog;
    const catLabels = t.blog.categories;
    const statusLabels = t.blog.statuses;

    const categoryOptions = (Object.keys(catLabels) as BlogCategory[]).map((cat) => ({
      value: cat,
      label: catLabels[cat],
    }));

    const statusOptions = (Object.keys(statusLabels) as BlogPostStatus[]).map((st) => ({
      value: st,
      label: statusLabels[st],
    }));

    const authorOptions = store.users.map((u) => ({
      value: u.id,
      label: u.role ? `${u.name} — ${u.role}` : u.name,
    }));

    const projectOptions = [
      { value: '', label: b.optionNoProject },
      ...store.projects
        .filter((p) => store.canInProject('workspace:project:view', p.id) || p.id === this.formProjectId)
        .map((p) => ({ value: p.id, label: `[${p.key}] ${p.name}` })),
    ];

    const canManageRbac = store.can('system:rbac:manage');
    const words = this.countWords(this.formContent);
    const readMin = store.estimateReadingTimeMin(this.formContent);

    return html`
      <app-modal
        ?open="${this.modalOpen}"
        size="xl"
        class="post-editor-modal"
        caption="${this.editingPostId ? b.modalTitleEdit : b.modalTitleCreate}"
        @close="${() => (this.modalOpen = false)}"
      >
        <div class="modal-form">
          <app-tabs
            size="md"
            .active="${this.activeSection}"
            @tab-change="${(e: CustomEvent) => (this.activeSection = e.detail.value)}"
          >
            <app-tab-item value="basic"><span>${b.tabBasic}</span></app-tab-item>
            <app-tab-item value="content"><span>${b.tabContent}</span></app-tab-item>
          </app-tabs>

          ${this.activeSection === 'basic'
            ? html`
                <app-form-grid columns="2">
            <app-input
              class="col-span-2"
              required
              label="${b.fieldTitle}"
              placeholder="${b.fieldTitlePlaceholder}"
              .value="${this.formTitle}"
              @input="${(e: CustomEvent) => (this.formTitle = eventValue(e))}"
            ></app-input>

            <app-input
              class="col-span-2"
              label="${b.fieldSubtitle}"
              placeholder="${b.fieldSubtitlePlaceholder}"
              .value="${this.formSubtitle}"
              @input="${(e: CustomEvent) => (this.formSubtitle = eventValue(e))}"
            ></app-input>

            <app-select
              label="${b.fieldAuthor}"
              .value="${this.formAuthorId}"
              ?disabled="${!canManageRbac}"
              .options="${authorOptions}"
              @change="${(e: CustomEvent) => (this.formAuthorId = eventValue(e))}"
            ></app-select>

            <app-select
              label="${b.fieldCategory}"
              .value="${this.formCategory}"
              .options="${categoryOptions}"
              @change="${(e: CustomEvent) => (this.formCategory = eventValue(e) as BlogCategory)}"
            ></app-select>

            <app-select
              label="${b.fieldStatus}"
              .value="${this.formStatus}"
              .options="${statusOptions}"
              @change="${(e: CustomEvent) => (this.formStatus = eventValue(e) as BlogPostStatus)}"
            ></app-select>

            <app-select
              label="${b.fieldProject}"
              .value="${this.formProjectId}"
              .options="${projectOptions}"
              @change="${(e: CustomEvent) => (this.formProjectId = eventValue(e))}"
            ></app-select>

            <app-input
              label="${b.fieldTags}"
              placeholder="${b.fieldTagsPlaceholder}"
              .value="${this.formTags}"
              @input="${(e: CustomEvent) => (this.formTags = eventValue(e))}"
            ></app-input>

            <app-switch
              size="md"
              frame="transparent"
              field-label-style="ghost"
              field-label="${b.fieldFeatured}"
              label="${b.fieldFeatured}"
              ?checked="${this.formFeatured}"
              @change="${(e: CustomEvent<{ checked: boolean }>) =>
                (this.formFeatured = e.detail.checked)}"
            ></app-switch>
                </app-form-grid>
              `
            : html`
            <div class="studio-bar">
              <app-segmented-switch
                size="sm"
                .value="${this.editorMode}"
                .options="${[
                  { value: 'write', label: b.modeWrite },
                  { value: 'split', label: b.modeSplit },
                  { value: 'preview', label: b.modePreview },
                ]}"
                @change="${(e: CustomEvent<{ value: string }>) =>
                  (this.editorMode = eventValue(e) as BlogEditorMode)}"
              ></app-segmented-switch>

              <div class="studio-bar-right">
                <span class="studio-stats">${b.wordsAndTimeStats(words, readMin)}</span>
                <app-button
                  size="sm"
                  variant="ghost"
                  title="${b.editorLoadMdTitle}"
                  @click="${() => this.triggerEditorLoadMd()}"
                >
                  <span slot="start">${iconUpload(13)}</span>
                  <span>${b.editorLoadMdBtn}</span>
                </app-button>
                <app-button
                  size="sm"
                  variant="ghost"
                  title="${b.editorExportMdTitle}"
                  @click="${() => this.exportEditorDraftMarkdown()}"
                >
                  <span slot="start">${iconDownload(13)}</span>
                  <span>${b.editorExportMdBtn}</span>
                </app-button>
              </div>
            </div>

          ${this.editorMode !== 'preview' ? this.renderMarkdownToolbar(b) : ''}

          ${this.editorMode === 'split'
            ? html`
                <div class="md-split-grid">
                  <app-code-editor
                    id="blog-md-editor"
                    class="md-code-editor"
                    language="markdown"
                    .theme="${this.editorTheme}"
                    word-wrap="${this.mdWordWrap}"
                    line-numbers="${this.mdLineNumbers}"
                    .folding="${false}"
                    .value="${this.formContent}"
                    @change="${(e: CustomEvent) => (this.formContent = e.detail.value)}"
                  ></app-code-editor>

                  <div class="md-preview-pane">
                    ${this.formContent.trim()
                      ? html`<app-markdown .content="${this.formContent}"></app-markdown>`
                      : html`<div class="md-preview-empty">${b.previewEmpty}</div>`}
                  </div>
                </div>
              `
            : this.editorMode === 'write'
            ? html`
                <app-code-editor
                  id="blog-md-editor"
                  class="md-code-editor"
                  language="markdown"
                  .theme="${this.editorTheme}"
                  word-wrap="${this.mdWordWrap}"
                  line-numbers="${this.mdLineNumbers}"
                  .folding="${false}"
                  .value="${this.formContent}"
                  @change="${(e: CustomEvent) => (this.formContent = e.detail.value)}"
                ></app-code-editor>
              `
            : html`
                <div class="md-preview-pane is-full-preview">
                  ${this.formContent.trim()
                    ? html`<app-markdown .content="${this.formContent}"></app-markdown>`
                    : html`<div class="md-preview-empty">${b.previewEmpty}</div>`}
                </div>
              `}
            `}
          ${this.formError ? html`<div class="form-error">${this.formError}</div>` : ''}
        </div>

        <div slot="footer" class="modal-footer-right">
          <app-button variant="ghost" @click="${() => (this.modalOpen = false)}">
            ${t.common.cancel}
          </app-button>
          <app-button variant="secondary" @click="${() => this.savePost('draft')}">
            ${b.saveDraftBtn}
          </app-button>
          <app-button variant="primary" @click="${() => this.savePost()}">
            ${this.editingPostId ? t.common.save : b.publishNowBtn}
          </app-button>
        </div>
      </app-modal>
    `;
  }

  private renderMarkdownToolbar(b: ReturnType<typeof getTranslation>['viewTexts']['blog']) {
    const tt = b.toolbarTitles;
    return html`
      <app-toolbar class="editor-toolbar" size="sm">
        <app-toolbar-button
          aria-label="${tt.h2}"
          @click="${() => this.applyToolbarSnippet('\n## ', '\n', b.toolbarH2)}"
        >${b.toolbarH2}</app-toolbar-button>
        <app-toolbar-button
          aria-label="${tt.h3}"
          @click="${() => this.applyToolbarSnippet('\n### ', '\n', b.toolbarH3)}"
        >${b.toolbarH3}</app-toolbar-button>
        <app-toolbar-button
          aria-label="${tt.h4}"
          @click="${() => this.applyToolbarSnippet('\n#### ', '\n', b.toolbarH4)}"
        >${b.toolbarH4}</app-toolbar-button>
        <app-toolbar-separator></app-toolbar-separator>
        <app-toolbar-button
          aria-label="${tt.bold}"
          @click="${() => this.applyToolbarSnippet('**', '**', b.toolbarBold)}"
        >${b.toolbarBold}</app-toolbar-button>
        <app-toolbar-button
          aria-label="${tt.italic}"
          @click="${() => this.applyToolbarSnippet('*', '*', b.toolbarItalic)}"
        ><em>${b.toolbarItalic}</em></app-toolbar-button>
        <app-toolbar-button
          aria-label="${tt.code}"
          @click="${() => this.applyToolbarSnippet('`', '`', 'code')}"
        >
          <span slot="start">${iconCode(13)}</span>
          <span>${b.toolbarCode}</span>
        </app-toolbar-button>
        <app-toolbar-button
          aria-label="${tt.codeBlock}"
          @click="${() => this.applyToolbarSnippet('\n```ts\n', '\n```\n', 'const value = 42;')}"
        >
          <span>${b.toolbarCodeBlock}</span>
        </app-toolbar-button>
        <app-toolbar-separator></app-toolbar-separator>
        <app-toolbar-button
          aria-label="${tt.quote}"
          @click="${() => this.applyToolbarSnippet('\n> ', '\n', b.toolbarQuote)}"
        >
          <span>${b.toolbarQuote}</span>
        </app-toolbar-button>
        <app-toolbar-button
          aria-label="${tt.list}"
          @click="${() => this.applyToolbarSnippet('\n- ', '\n', b.toolbarList)}"
        >
          <span slot="start">${iconList(13)}</span>
          <span>${b.toolbarList}</span>
        </app-toolbar-button>
        <app-toolbar-button
          aria-label="${tt.checklist}"
          @click="${() => this.applyToolbarSnippet('\n- [ ] ', '\n', b.toolbarChecklist)}"
        >
          <span>${b.toolbarChecklist}</span>
        </app-toolbar-button>
        <app-toolbar-separator></app-toolbar-separator>
        <app-toolbar-button
          aria-label="${tt.link}"
          @click="${() => this.applyToolbarSnippet('[', '](https://example.com)', b.toolbarLink)}"
        >
          <span slot="start">${iconLink(13)}</span>
        </app-toolbar-button>
        <app-toolbar-button
          aria-label="${tt.image}"
          @click="${() => this.openImageModal()}"
        >
          <span slot="start">${iconImage(13)}</span>
        </app-toolbar-button>
        <app-toolbar-button
          aria-label="${tt.table}"
          @click="${() =>
            this.applyToolbarSnippet(
              '\n| Col 1 | Col 2 |\n| :--- | ---: |\n| A | 100 |\n',
              '',
              ''
            )}"
        >
          <span slot="start">${iconColumns(13)}</span>
          <span>${b.toolbarTable}</span>
        </app-toolbar-button>
        <app-toolbar-button
          aria-label="${tt.hr}"
          @click="${() => this.applyToolbarSnippet('\n---\n', '', '')}"
        >
          <span>${b.toolbarHr}</span>
        </app-toolbar-button>
        <app-toolbar-separator></app-toolbar-separator>
        <!-- find in the markdown text: Monaco's built-in find widget, opened
             through the component API (Ctrl+F works in the focused editor too) -->
        <app-toolbar-button
          aria-label="${tt.search}"
          @click="${() => this.openEditorFind()}"
        >
          <span slot="start">${iconSearch(13)}</span>
        </app-toolbar-button>
        <app-toolbar-separator></app-toolbar-separator>
        <!-- editor view settings: checkable menu items toggle the code editor hooks -->
        <app-toolbar-button
          aria-label="${tt.settings}"
          @select="${(e: CustomEvent<MenuItemSelectDetail>) => this.handleEditorSettingsSelect(e)}"
        >
          <span slot="start">${iconSettings(13)}</span>
          <span>${b.toolbarSettings}</span>
          <app-menu-item
            value="line-numbers"
            checkable
            .checked="${this.mdLineNumbers === 'on'}"
            label="${b.settingsLineNumbers}"
          ></app-menu-item>
          <app-menu-item
            value="word-wrap"
            checkable
            .checked="${this.mdWordWrap === 'on'}"
            label="${b.settingsWordWrap}"
          ></app-menu-item>
        </app-toolbar-button>
      </app-toolbar>
    `;
  }

  private handleEditorSettingsSelect(e: CustomEvent<MenuItemSelectDetail>) {
    // checkable menu items toggle themselves and the toolbar button syncs the
    // state back to the light-DOM source item, so the select detail carries the
    // new checked value. Values are stable codes (§1), never labels.
    const value = e.detail.value;
    if (value === 'line-numbers') {
      this.mdLineNumbers = e.detail.checked ? 'on' : 'off';
    } else if (value === 'word-wrap') {
      this.mdWordWrap = e.detail.checked ? 'on' : 'off';
    }
  }

  private zoomStep(delta: number) {
    // Zoom In / Out move by ZOOM_STEP percent, clamped at the preset bounds;
    // the dropdown menu items stay the fixed preset set
    const min = ZOOM_SCALES[0];
    const max = ZOOM_SCALES[ZOOM_SCALES.length - 1];
    this.readerScale = Math.max(min, Math.min(max, this.readerScale + delta * ZOOM_STEP));
  }

  private handleZoomSelect(e: CustomEvent<MenuItemSelectDetail>) {
    // the menu items carry the percent as a stable code (§1); re-render recomputes
    // every checked state from readerScale, so the list behaves as a radio group
    const pct = Number(e.detail.value);
    if (ZOOM_SCALES.includes(pct)) this.readerScale = pct;
  }

  private openEditorFind() {
    // find in the markdown text: the component API opens Monaco's built-in find
    // widget; in preview mode there is no editor instance, so this is a no-op
    this.findMdEditor()?.openFind();
  }

  private openImageModal() {
    this.imageUrl = '';
    this.imageAlt = '';
    this.imageFileName = '';
    this.imageFileSize = 0;
    this.imageDataUrl = '';
    this.imageError = '';
    this.imageModalOpen = true;
  }

  private async handleImageFile(file: File) {
    const b = getTranslation(this.currentLang).viewTexts.blog;
    if (file.size > MAX_INLINE_IMAGE_BYTES) {
      // the dropzone keeps no preview beyond the cap: the article text is one
      // localStorage value, a larger base64 blob risks the quota for every post
      this.imageError = b.imageTooLargeNote;
      this.imageDataUrl = '';
      this.imageFileName = '';
      this.imageFileSize = 0;
      return;
    }
    const payload = await readBrowserFile(file);
    if (!payload.dataUrl) {
      this.imageError = b.imageTooLargeNote;
      return;
    }
    this.imageDataUrl = payload.dataUrl;
    this.imageFileName = file.name;
    this.imageFileSize = file.size;
    // the file name is the caption default until the user types their own alt
    if (!this.imageAlt) this.imageAlt = file.name;
    this.imageError = '';
  }

  private insertImage() {
    const t = getTranslation(this.currentLang);
    const b = t.viewTexts.blog;
    const src = this.imageDataUrl || this.imageUrl.trim();
    if (!src) {
      this.imageError = t.common.required;
      return;
    }
    // Monaco selection becomes the alt text (same wrap-selection semantics as the
    // other toolbar buttons: selected caption, else placeholder)
    this.applyToolbarSnippet('![', `](${src})`, b.imageAltPlaceholder);
    this.imageModalOpen = false;
  }

  private renderImageModal(t: ReturnType<typeof getTranslation>) {
    const b = t.viewTexts.blog;
    return html`
      <app-modal
        ?open="${this.imageModalOpen}"
        size="md"
        caption="${b.imageModalTitle}"
        @close="${() => (this.imageModalOpen = false)}"
      >
        <div class="modal-form">
          <app-input
            label="${b.imageUrlLabel}"
            placeholder="${b.imageUrlPlaceholder}"
            .value="${this.imageUrl}"
            @input="${(e: CustomEvent) => (this.imageUrl = eventValue(e))}"
          ></app-input>

          <app-input
            label="${b.imageAltLabel}"
            placeholder="${b.imageAltPlaceholder}"
            .value="${this.imageAlt}"
            @input="${(e: CustomEvent) => (this.imageAlt = eventValue(e))}"
          ></app-input>

          <!-- a picked file is embedded as base64 (no backend), the URL field stays
               for external references; the dropzone is the canonical file control -->
          <app-file-dropzone
            accept="image/png,image/jpeg,image/svg+xml,image/webp"
            caption="${b.imageFileLabel}"
            hint="${b.imageFileHint}"
            .selectedFileName="${this.imageFileName}"
            .selectedFileSize="${this.imageFileSize}"
            @file-selected="${(e: CustomEvent<{ file: File }>) => {
              void this.handleImageFile(e.detail.file);
            }}"
            @file-cleared="${() => {
              this.imageDataUrl = '';
              this.imageFileName = '';
              this.imageFileSize = 0;
            }}"
          ></app-file-dropzone>

          ${this.imageError ? html`<div class="form-error">${this.imageError}</div>` : ''}
        </div>

        <div slot="footer" class="modal-footer-right">
          <app-button variant="ghost" @click="${() => (this.imageModalOpen = false)}">
            ${t.common.cancel}
          </app-button>
          <app-button variant="primary" @click="${() => this.insertImage()}">
            ${b.imageInsertBtn}
          </app-button>
        </div>
      </app-modal>
    `;
  }

  private renderImportModal(t: ReturnType<typeof getTranslation>) {
    const b = t.viewTexts.blog;
    const parsed = this.importParsed;
    const catLabels = t.blog.categories;
    const canManageRbac = store.can('system:rbac:manage');
    const effectiveAuthorId = parsed
      ? canManageRbac
        ? parsed.authorId
        : this.currentUserId()
      : this.currentUserId();
    const authorUser = store.users.find((u) => u.id === effectiveAuthorId);
    const matchedProj = parsed?.projectId
      ? store.projects.find((p) => p.id === parsed.projectId)
      : undefined;
    const words = parsed ? this.countWords(parsed.content) : 0;
    const readMin = parsed ? store.estimateReadingTimeMin(parsed.content) : 0;

    return html`
      <app-modal
        ?open="${this.importModalOpen}"
        size="md"
        caption="${b.importModalTitle}"
        @close="${() => (this.importModalOpen = false)}"
      >
        <div class="modal-form">
          <app-file-dropzone
            accept=".md,.markdown,text/markdown,text/plain"
            caption="${b.importDropzoneTitle}"
            hint="${b.importDropzoneHint}"
            .selectedFileName="${this.importFileName}"
            .selectedFileSize="${this.importFileSize}"
            @file-selected="${(e: CustomEvent<{ file: File }>) => {
              void this.handleImportMdFile(e.detail.file);
            }}"
            @file-cleared="${() => {
              this.importFileName = '';
              this.importFileSize = 0;
              this.importParsed = null;
              this.importError = '';
            }}"
          ></app-file-dropzone>

          ${parsed
            ? html`
                <div class="import-preview-card">
                  <div class="import-preview-head">
                    <span class="import-preview-title">${b.importMetaPreviewTitle}</span>
                    <app-badge
                      variant="${parsed.hasFrontmatter ? 'success' : 'neutral'}"
                      appearance="soft"
                      size="sm"
                    >
                      ${parsed.hasFrontmatter ? b.importFormatFrontmatter : b.importFormatPlain}
                    </app-badge>
                  </div>

                  <div class="import-meta-grid">
                    <div class="import-meta-item is-full">
                      <span class="import-meta-label">${b.importMetaTitleLabel}</span>
                      <span class="import-meta-value">${parsed.title}</span>
                    </div>

                    ${parsed.subtitle
                      ? html`
                          <div class="import-meta-item is-full">
                            <span class="import-meta-label">${b.importMetaSubtitleLabel}</span>
                            <span class="import-meta-value">${parsed.subtitle}</span>
                          </div>
                        `
                      : ''}

                    <div class="import-meta-item">
                      <span class="import-meta-label">${b.importMetaCategoryLabel}</span>
                      <span class="import-meta-value">${catLabels[parsed.category] || parsed.category}</span>
                    </div>

                    <div class="import-meta-item">
                      <span class="import-meta-label">${b.importMetaStatusLabel}</span>
                      <div>
                        <app-status-chip domain="blog" status="${parsed.status}" size="sm"></app-status-chip>
                      </div>
                    </div>

                    <div class="import-meta-item">
                      <span class="import-meta-label">${b.importMetaAuthorLabel}</span>
                      <span class="import-meta-value">${authorUser?.name || effectiveAuthorId}</span>
                    </div>

                    <div class="import-meta-item">
                      <span class="import-meta-label">${b.importMetaProjectLabel}</span>
                      <span class="import-meta-value">
                        ${matchedProj ? `[${matchedProj.key}] ${matchedProj.name}` : b.optionNoProject}
                      </span>
                    </div>

                    ${parsed.tags.length > 0
                      ? html`
                          <div class="import-meta-item is-full">
                            <span class="import-meta-label">${b.importMetaTagsLabel}</span>
                            <div class="import-meta-tags">
                              ${parsed.tags.map((tag) => html`<span class="import-tag-chip">#${tag}</span>`)}
                            </div>
                          </div>
                        `
                      : ''}
                  </div>

                  <span class="studio-stats">${b.wordsAndTimeStats(words, readMin)}</span>
                </div>
              `
            : ''}

          ${this.importError ? html`<div class="form-error">${this.importError}</div>` : ''}
        </div>

        <div slot="footer" class="modal-footer-right">
          <app-button variant="ghost" @click="${() => (this.importModalOpen = false)}">
            ${t.common.cancel}
          </app-button>
          <app-button
            variant="secondary"
            ?disabled="${!parsed}"
            @click="${() => this.applyImportToEditor()}"
          >
            ${b.importOpenInEditorBtn}
          </app-button>
          <app-button
            variant="primary"
            ?disabled="${!parsed}"
            @click="${() => this.commitImportImmediately()}"
          >
            ${b.importCreateNowBtn}
          </app-button>
        </div>
      </app-modal>
    `;
  }

  private renderDeleteDialogs(t: ReturnType<typeof getTranslation>) {
    const dlgPost = t.viewTexts.confirmDialogs.blogDelete;
    const dlgComment = t.viewTexts.confirmDialogs.blogCommentDelete;
    const dlgReply = t.viewTexts.confirmDialogs.blogCommentDeleteReply;
    // Deleting a top-level comment removes the whole dialogue, so the root dialog names its size;
    // deleting a reply removes only that message (the root is preserved).
    const deletingIsReply = Boolean(this.deletingComment?.comment.replyToId);
    const deletingDialogueSize = this.deletingComment
      ? (() => {
          const comments = this.posts.find((p) => p.id === this.deletingComment!.postId)?.comments || [];
          const byId = new Map(comments.map((x) => [x.id, x]));
          const chainRoot = (c: BlogComment): string => {
            let cur = c;
            while (cur.replyToId && byId.has(cur.replyToId)) {
              cur = byId.get(cur.replyToId)!;
            }
            return cur.id;
          };
          const rootId = chainRoot(this.deletingComment!.comment);
          return comments.filter((c) => chainRoot(c) === rootId).length;
        })()
      : 0;

    return html`
      <app-confirm-dialog
        .open="${Boolean(this.deletingPost)}"
        variant="danger"
        caption="${dlgPost.title}"
        .actionLabel="${t.viewTexts.confirmSectionLabels.action}"
        .resultLabel="${t.viewTexts.confirmSectionLabels.result}"
        action="${this.deletingPost ? dlgPost.action(this.deletingPost.title) : ''}"
        result="${dlgPost.result}"
        .confirmLabel="${t.common.delete}"
        .cancelLabel="${t.common.cancel}"
        @confirm="${() => {
          if (this.deletingPost) store.deleteBlogPost(this.deletingPost.id);
          this.deletingPost = null;
        }}"
        @cancel="${() => (this.deletingPost = null)}"
      ></app-confirm-dialog>

      <app-confirm-dialog
        .open="${Boolean(this.deletingComment)}"
        variant="danger"
        caption="${deletingIsReply ? dlgReply.title : dlgComment.title}"
        .actionLabel="${t.viewTexts.confirmSectionLabels.action}"
        .resultLabel="${t.viewTexts.confirmSectionLabels.result}"
        action="${deletingIsReply ? dlgReply.action : dlgComment.action(deletingDialogueSize)}"
        result="${deletingIsReply ? dlgReply.result : dlgComment.result(deletingDialogueSize)}"
        .confirmLabel="${t.common.delete}"
        .cancelLabel="${t.common.cancel}"
        @confirm="${() => {
          if (this.deletingComment) {
            store.deleteBlogComment(
              this.deletingComment.postId,
              this.deletingComment.comment.id
            );
          }
          this.deletingComment = null;
        }}"
        @cancel="${() => (this.deletingComment = null)}"
      ></app-confirm-dialog>
    `;
  }
}
