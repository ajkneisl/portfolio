import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import {
    absoluteUrl,
    applyMetaToDocument,
    applyMetaToHtml,
    experienceMeta,
    homeMeta,
    notFoundMeta,
    projectPageMeta,
    projectsMeta,
    siteRoutes,
    sitemapXml,
    SITE_URL
} from "./pageMeta"
import { experiences, experienceSlug, projects, projectSlug } from "../timeline/timeline.api"

const INDEX_HTML = readFileSync(path.join(process.cwd(), "index.html"), "utf-8")

describe("page meta", () => {
    it("keeps every description short enough to show in full in search results", () => {
        const all = [homeMeta, projectsMeta, experienceMeta, ...siteRoutes(projects.map(projectSlug), experiences.map(experienceSlug))]
        all.forEach((meta) => {
            expect(meta.title.trim()).not.toBe("")
            expect(meta.description.trim()).not.toBe("")
            expect(meta.description.length).toBeLessThanOrEqual(160)
        })
    })

    it("lists only pages that exist", () => {
        const [written] = projects
        const routes = siteRoutes([projectSlug(written), "does-not-exist"], [])

        expect(routes.map((r) => r.path)).toEqual(["/", "/projects", "/experience", `/projects/${projectSlug(written)}`])
    })

    it("uses unique titles and paths", () => {
        const routes = siteRoutes(projects.map(projectSlug), experiences.map(experienceSlug))

        expect(new Set(routes.map((r) => r.title)).size).toBe(routes.length)
        expect(new Set(routes.map((r) => r.path)).size).toBe(routes.length)
    })

    it("builds canonical URLs on the main domain", () => {
        expect(absoluteUrl("/")).toBe(`${SITE_URL}/`)
        expect(absoluteUrl("/projects")).toBe("https://ajkneisl.dev/projects")
    })
})

describe("applyMetaToHtml", () => {
    const meta = projectPageMeta(projects.find((p) => p.subtitle.includes("'")) ?? projects[0])

    it("replaces the tags already in index.html, without duplicating them", () => {
        const html = applyMetaToHtml(INDEX_HTML, meta)

        expect(html.match(/<title>/g)).toHaveLength(1)
        expect(html.match(/rel="canonical"/g)).toHaveLength(1)
        expect(html.match(/name="description"/g)).toHaveLength(1)
        expect(html.match(/property="og:title"/g)).toHaveLength(1)
        expect(html).toContain(`<link rel="canonical" href="${absoluteUrl(meta.path)}" />`)
        expect(html).toContain(`<meta property="og:url" content="${absoluteUrl(meta.path)}" />`)
        expect(html).not.toContain('name="robots"')
    })

    it("escapes text so it can't break out of an attribute", () => {
        const html = applyMetaToHtml(INDEX_HTML, { ...homeMeta, description: 'Say "hi" <b>&</b>' })

        expect(html).toContain('<meta name="description" content="Say &quot;hi&quot; &lt;b&gt;&amp;&lt;/b&gt;" />')
    })

    it("adds missing tags and noindex for pages that shouldn't be listed", () => {
        const html = applyMetaToHtml("<html><head><title>x</title></head></html>", notFoundMeta("/nope"))

        expect(html).toContain('<meta name="robots" content="noindex" />')
        expect(html).toContain('<meta name="description"')
        expect(html.indexOf("noindex")).toBeLessThan(html.indexOf("</head>"))
    })
})

describe("applyMetaToDocument", () => {
    it("sets the title and tags, and toggles noindex", () => {
        applyMetaToDocument(document, notFoundMeta("/nope"))
        expect(document.title).toBe(notFoundMeta("/nope").title)
        expect(document.head.querySelector('meta[name="robots"]')).not.toBeNull()

        applyMetaToDocument(document, projectsMeta)
        expect(document.title).toBe(projectsMeta.title)
        expect(document.head.querySelector('meta[name="description"]')).toHaveAttribute("content", projectsMeta.description)
        expect(document.head.querySelector('link[rel="canonical"]')).toHaveAttribute("href", "https://ajkneisl.dev/projects")
        expect(document.head.querySelector('meta[name="robots"]')).toBeNull()
        expect(document.head.querySelectorAll('meta[property="og:title"]')).toHaveLength(1)
    })
})

describe("sitemapXml", () => {
    it("lists each indexable route by its canonical URL", () => {
        const xml = sitemapXml([homeMeta, projectsMeta, notFoundMeta("/nope")])

        expect(xml).toContain("<loc>https://ajkneisl.dev/</loc>")
        expect(xml).toContain("<loc>https://ajkneisl.dev/projects</loc>")
        expect(xml).not.toContain("/nope")
    })
})
