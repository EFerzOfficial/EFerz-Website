import { EFerzBlogPost, EFerzBlogSection } from '../data/eferzSiteData';
import { MorphShape } from '../data/morphShapes';

export interface WordPressRawPost {
  id: number;
  date: string;
  slug: string;
  link: string;
  title: {
    rendered: string;
  };
  content: {
    rendered: string;
  };
  excerpt: {
    rendered: string;
  };
  yoast_head_json?: {
    twitter_misc?: {
      'Est. reading time'?: string;
    };
    og_image?: Array<{
      url: string;
    }>;
  };
  _embedded?: {
    author?: Array<{
      name?: string;
    }>;
    'wp:featuredmedia'?: Array<{
      source_url?: string;
    }>;
    'wp:term'?: Array<
      Array<{
        name?: string;
        taxonomy?: string;
      }>
    >;
  };
}

// Helper to strip HTML tags and decode ALL HTML entities (including &#038;, &#8217;, &hellip;)
export function stripHtml(html: string): string {
  if (!html) return '';
  const noTags = html.replace(/<[^>]*>/g, ' ');
  if (typeof DOMParser !== 'undefined') {
    try {
      const parsed = new DOMParser().parseFromString(noTags, 'text/html');
      const text = parsed.body?.textContent || '';
      if (text) return text.replace(/\s+/g, ' ').trim();
    } catch {
      // fall back to regex decoder
    }
  }
  return noTags
    .replace(/&#0*38;|&amp;/g, '&')
    .replace(/&#8217;|&#0*39;/g, "'")
    .replace(/&#8216;/g, "'")
    .replace(/&#8220;|&#8221;|&quot;/g, '"')
    .replace(/&#8211;/g, '–')
    .replace(/&#8212;/g, '—')
    .replace(/&hellip;/g, '…')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Helper to parse WordPress HTML content into readable sections, inline images, and FAQ entries
export function parseHtmlIntoSections(html: string): EFerzBlogSection[] {
  if (!html) return [];

  const sections: EFerzBlogSection[] = [];
  const doc = new DOMParser().parseFromString(html, 'text/html');

  // Capture leading intro paragraphs before the first heading if substantial
  const bodyChildren = Array.from(doc.body.children);
  const introParas: string[] = [];
  for (const el of bodyChildren) {
    if (['H2', 'H3', 'H4'].includes(el.tagName)) break;
    if (el.tagName === 'P') {
      const t = el.textContent?.replace(/\s+/g, ' ').trim();
      if (t && t.length > 20) introParas.push(t);
    }
  }
  if (introParas.length > 0) {
    sections.push({
      heading: 'Overview',
      paragraphs: introParas,
    });
  }

  const headings = doc.querySelectorAll('h2, h3, h4');
  let insideFaq = false;

  if (headings.length > 0) {
    headings.forEach((h) => {
      const headingText = h.textContent?.replace(/\s+/g, ' ').trim() || '';
      if (!headingText) return;

      const lowerHeading = headingText.toLowerCase();
      if (
        h.tagName === 'H2' &&
        (lowerHeading.includes('frequently asked') || lowerHeading === 'faq' || lowerHeading === 'faqs')
      ) {
        insideFaq = true;
      } else if (h.tagName === 'H2') {
        insideFaq = false;
      }

      const paragraphs: string[] = [];
      const bullets: string[] = [];
      let image: { src: string; alt: string } | undefined;

      let next = h.nextElementSibling;
      while (next && !['H2', 'H3', 'H4'].includes(next.tagName)) {
        if (next.tagName === 'P') {
          const pText = next.textContent?.replace(/\s+/g, ' ').trim();
          if (pText) paragraphs.push(pText);
        } else if (next.tagName === 'UL' || next.tagName === 'OL') {
          next.querySelectorAll('li').forEach((li) => {
            const liText = li.textContent?.replace(/\s+/g, ' ').trim();
            if (liText) bullets.push(liText);
          });
        } else if (next.tagName === 'FIGURE' || next.tagName === 'IMG') {
          const imgEl = next.tagName === 'IMG' ? next : next.querySelector('img');
          const src = imgEl?.getAttribute('src') || '';
          if (src) {
            image = {
              src,
              alt: imgEl?.getAttribute('alt') || headingText,
            };
          }
        }
        next = next.nextElementSibling;
      }

      if (paragraphs.length > 0 || bullets.length > 0 || image) {
        sections.push({
          heading: headingText,
          paragraphs,
          bullets: bullets.length > 0 ? bullets : undefined,
          image,
          isFaq: insideFaq && h.tagName === 'H3',
        });
      }
    });
  }

  if (sections.length === 0) {
    const allP = doc.querySelectorAll('p');
    const paras: string[] = [];
    allP.forEach((p) => {
      const text = p.textContent?.replace(/\s+/g, ' ').trim();
      if (text && text.length > 15) paras.push(text);
    });

    if (paras.length > 0) {
      sections.push({
        heading: 'Strategic Architecture & Execution',
        paragraphs: paras,
      });
    }
  }

  return sections;
}

export async function fetchLiveWordPressPosts(): Promise<EFerzBlogPost[]> {
  try {
    // Primary URL: relative /wp-json/ if on same domain or window.__EFERZ_THEME_URI__, else https://eferz.com/
    const baseUrl =
      typeof window !== 'undefined' && window.location.hostname.includes('eferz.com')
        ? ''
        : 'https://eferz.com';

    const url = `${baseUrl}/wp-json/wp/v2/posts?_embed&per_page=20`;
    const res = await fetch(url);
    if (!res.ok) {
      console.warn('Failed to fetch WordPress posts:', res.status);
      return [];
    }

    const rawPosts: WordPressRawPost[] = await res.json();
    if (!Array.isArray(rawPosts)) return [];

    return rawPosts.map((p, idx) => {
      const rawTitle = p.title?.rendered || 'EFerz Strategic Intelligence';
      const cleanTitle = stripHtml(rawTitle);

      const rawExcerpt = p.excerpt?.rendered || '';
      const cleanExcerpt =
        stripHtml(rawExcerpt) ||
        'Comprehensive technical analysis and execution playbook by EFerz Digital Agency.';

      // Category
      let category = 'Engineering & AI';
      try {
        const terms = p._embedded?.['wp:term'];
        if (terms && terms[0] && terms[0][0] && terms[0][0].name) {
          category = terms[0][0].name;
        }
      } catch {
        // default
      }

      // Featured Image
      let heroImage = '/cinematic/shot1_space_ultra.jpg';
      const media = p._embedded?.['wp:featuredmedia']?.[0]?.source_url;
      const yoastImage = p.yoast_head_json?.og_image?.[0]?.url;
      if (media) {
        heroImage = media;
      } else if (yoastImage) {
        heroImage = yoastImage;
      }

      // Reading Time
      const estTime = p.yoast_head_json?.twitter_misc?.['Est. reading time'] || '5 minutes';
      const readTime = `${estTime.replace(/minutes?/i, 'min')} read`;

      // Formatted Date
      let date = 'Recently Published';
      try {
        const d = new Date(p.date);
        date = d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
      } catch {
        // default
      }

      // Author
      let author = 'KayKay & EFerz Architects';
      try {
        const auth = p._embedded?.author?.[0]?.name;
        if (auth) author = auth;
      } catch {
        // default
      }

      // Assign particle shape and accent color based on category
      const catLower = category.toLowerCase();
      let particleShape: MorphShape = 'book_insights';
      let accentColor = '#d02128';

      if (catLower.includes('cyber') || catLower.includes('security')) {
        particleShape = 'shield';
        accentColor = '#d02128';
      } else if (catLower.includes('seo') || catLower.includes('marketing') || catLower.includes('growth')) {
        particleShape = 'compass';
        accentColor = '#38bdf8';
      } else if (catLower.includes('ai') || catLower.includes('intelligence') || catLower.includes('agent')) {
        particleShape = 'brain';
        accentColor = '#a855f7';
      } else if (catLower.includes('commerce') || catLower.includes('amazon') || catLower.includes('fba') || catLower.includes('shopify')) {
        particleShape = 'cart';
        accentColor = '#10b981';
      } else {
        particleShape = 'anniversary';
        accentColor = '#f59e0b';
      }

      // Parse full HTML into sections
      const sections = parseHtmlIntoSections(p.content?.rendered || '');

      return {
        id: `wp-${p.id}`,
        slug: p.slug,
        url: p.link,
        title: cleanTitle,
        category,
        readTime,
        date,
        author,
        authorRole: 'Engineering & Growth Division',
        excerpt: cleanExcerpt,
        heroImage,
        accentColor,
        particleShape,
        tags: [category.toUpperCase(), 'EFERZ-SEO', 'PLAYBOOK'],
        sections:
          sections.length > 0
            ? sections
            : [
                {
                  heading: '1. Executive Briefing',
                  paragraphs: [cleanExcerpt],
                },
              ],
      };
    });
  } catch (err) {
    console.error('Error fetching WordPress blog posts:', err);
    return [];
  }
}
