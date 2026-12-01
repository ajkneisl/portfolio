import {
    experiences,
    experienceSlug,
    projects,
    projectSlug
} from '../timeline/timeline.api'
import type { Experience, Project } from '../timeline/timeline.types'

/**
 * Titles, descriptions and canonical URLs for every page. Used in two places:
 *   - in the browser, by useDocumentMeta, as people move between pages;
 *   - at build time, by vite-plugin-seo, which writes a copy of index.html per route with these
 *     tags already in <head> (for crawlers and link previews that don't run JavaScript) and a sitemap.
 *
 * Keep this file free of import.meta.glob and other Vite-only features: the build plugin imports it.
 */

/** The canonical origin. knei.sl serves the same site, so every page points here instead. */
export const SITE_URL = 'https://ajkneisl.dev'
export const SITE_NAME = 'AJ Kneisl'

export type PageMeta = {
    title: string
    description: string
    /** Root-relative path, e.g. "/projects/burrow". */
    path: string
    /** Keep the page out of search results (e.g. "not found" pages). */
    noindex?: boolean
}

export const absoluteUrl = (path: string): string => `${SITE_URL}${path}`

export const homeMeta: PageMeta = {
    title: SITE_NAME,
    description: 'Computer Science student at the University of Minnesota. Incoming Software Engineer Intern at Bracco.',
    path: '/'
}

export const projectsMeta: PageMeta = {
    title: 'AJ Kneisl Projects',
    description: 'Beacc, Burrow, and other apps, websites and hackathon projects.',
    path: '/projects'
}

export const experienceMeta: PageMeta = {
    title: 'AJ Kneisl Experience',
    description: 'Bracco Medical Technologies, RBC Wealth Management and the University of Minnesota.',
    path: '/experience'
}

export const projectPageMeta = (project: Project): PageMeta => ({
    title: `${project.title}, AJ Kneisl`,
    description: project.subtitle,
    path: `/projects/${projectSlug(project)}`
})

export const experiencePageMeta = (exp: Experience): PageMeta => ({
    title: `${exp.title} at ${exp.company}`,
    description: `${exp.title} at ${exp.company}.`,
    path: `/experience/${experienceSlug(exp)}`
})

export const notFoundMeta = (path: string): PageMeta => ({
    title: 'Page not found',
    description: homeMeta.description,
    path,
    noindex: true
})

/**
 * Every page that exists. Project and role pages exist only when they have a write-up,
 * so the caller says which slugs do.
 */
export const siteRoutes = (
    projectSlugsWithContent: Iterable<string>,
    experienceSlugsWithContent: Iterable<string>
): PageMeta[] => {
    const written = new Set(projectSlugsWithContent)
    const writtenRoles = new Set(experienceSlugsWithContent)
    return [
        homeMeta,
        projectsMeta,
        experienceMeta,
        ...projects.filter((p) => written.has(projectSlug(p))).map(projectPageMeta),
        ...experiences.filter((e) => writtenRoles.has(experienceSlug(e))).map(experiencePageMeta)
    ]
}

const escapeHtml = (text: string) =>
    text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** The page-specific tags, as [selector attribute, key, value] for <meta> tags. */
const metaTags = (meta: PageMeta): Array<[attr: 'name' | 'property', key: string, value: string]> => [
    ['name', 'description', meta.description],
    ['property', 'og:title', meta.title],
    ['property', 'og:description', meta.description],
    ['property', 'og:url', absoluteUrl(meta.path)],
    ['name', 'twitter:title', meta.title],
    ['name', 'twitter:description', meta.description]
]

/**
 * Writes a page's tags into an HTML document string: replaces the title and each tag already in
 * <head>, adds any that are missing, and adds or removes robots noindex.
 */
export const applyMetaToHtml = (html: string, meta: PageMeta): string => {
    const additions: string[] = []
    const upsert = (pattern: RegExp, tag: string) => {
        if (pattern.test(html)) html = html.replace(pattern, tag)
        else additions.push(tag)
    }

    upsert(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(meta.title)}</title>`)
    upsert(/<link rel="canonical"[^>]*>/, `<link rel="canonical" href="${escapeHtml(absoluteUrl(meta.path))}" />`)
    metaTags(meta).forEach(([attr, key, value]) =>
        upsert(new RegExp(`<meta ${attr}="${key}"[^>]*>`), `<meta ${attr}="${key}" content="${escapeHtml(value)}" />`)
    )

    html = html.replace(/\s*<meta name="robots"[^>]*>/, '')
    if (meta.noindex) additions.push('<meta name="robots" content="noindex" />')

    return additions.length ? html.replace('</head>', `    ${additions.join('\n    ')}\n</head>`) : html
}

/** Writes a page's tags into the live document, creating any that are missing. */
export const applyMetaToDocument = (doc: Document, meta: PageMeta): void => {
    doc.title = meta.title

    const upsert = (selector: string, create: () => HTMLElement, set: (el: HTMLElement) => void) => {
        let el = doc.head.querySelector<HTMLElement>(selector)
        if (!el) {
            el = create()
            doc.head.appendChild(el)
        }
        set(el)
    }

    upsert(
        'link[rel="canonical"]',
        () => Object.assign(doc.createElement('link'), { rel: 'canonical' }),
        (el) => el.setAttribute('href', absoluteUrl(meta.path))
    )
    metaTags(meta).forEach(([attr, key, value]) =>
        upsert(
            `meta[${attr}="${key}"]`,
            () => {
                const el = doc.createElement('meta')
                el.setAttribute(attr, key)
                return el
            },
            (el) => el.setAttribute('content', value)
        )
    )

    const robots = doc.head.querySelector('meta[name="robots"]')
    if (meta.noindex && !robots) {
        const el = doc.createElement('meta')
        el.setAttribute('name', 'robots')
        el.setAttribute('content', 'noindex')
        doc.head.appendChild(el)
    } else if (!meta.noindex) {
        robots?.remove()
    }
}

/** A sitemap listing each route by its canonical URL. */
export const sitemapXml = (routes: PageMeta[]): string =>
    [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        ...routes.filter((r) => !r.noindex).map((r) => `  <url><loc>${escapeHtml(absoluteUrl(r.path))}</loc></url>`),
        '</urlset>',
        ''
    ].join('\n')
